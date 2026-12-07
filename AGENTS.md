# AGENTS.md — Beruang

> Panduan untuk AI coding agent (dan developer) yang bekerja di repositori ini.
> Status: **v0.3**. Semua keputusan terbuka Q1–Q12 sudah dijawab pemilik proyek (lihat §13). Hal yang tidak tercakup di dokumen ini: **tanyakan dulu**, jangan memutuskan sendiri.

---

## 1. Ringkasan proyek

**Beruang** (Investment Planning — *Portfolio Simulation*) adalah website simulasi dan analisis portofolio ala [Portfolio Visualizer](https://www.portfoliovisualizer.com/), khusus untuk aset yang dapat dibeli investor Indonesia.

Pertanyaan yang dijawab untuk pengguna:
- "Kalau aku beli emas 5 tahun lalu, sekarang jadi berapa?"
- "Lebih baik investasi di emas, kripto, atau saham?"

Tiga pilar fitur:
1. **Simulasi portofolio**: pilih tanggal mulai, modal, dan alokasi lintas kelas aset.
2. **Analisis hasil dan risiko**: pertumbuhan, return tahunan, drawdown, Sharpe ratio, dan lain-lain.
3. **Pasar hari ini**: ringkasan pasar dari harga penutupan (EOD) terakhir, misalnya top gainers/losers saham.

Pengguna sasaran: investor ritel pemula, perencana keuangan, mahasiswa/pengajar keuangan.

### Konteks: tugas kuliah
Proyek ini adalah **Project Basis Data Lanjut, Fasilkom UI, Gasal 2026/2027** (kelompok, 35% nilai akhir, tenggat TBA). Syarat tugas yang memengaruhi kode:
- Ada **ETL/ELT** dan **pipeline data** yang melibatkan **database NoSQL/NewSQL** (bukan RDBMS), **big data**, dan **data streaming**.
- Ada aplikasi/dashboard dengan **filter**, **klik chart untuk melihat detail**, dan **drill-down**.
- **Source code harus bisa dijalankan** oleh penilai. Target: satu perintah `docker compose up` di mesin bersih.
- Deliverable lain (bukan kode, tapi kode harus mendukungnya): laporan PDF (termasuk rancangan database dan deskripsi tiap halaman), presentasi ≤ 20 menit, video demo semua fitur.

### Revisi terhadap rencana awal (WAJIB dipatuhi)
- **Tidak ada fitur perubahan harga intraday.** Seluruh data diperbarui **harian** dari **harga EOD**.
- Konsekuensinya halaman *Live Market*, koleksi `prices_intraday`, dan SSE/WebSocket untuk harga live **dihapus**.
- Streaming tetap ada lewat **Kafka sebagai jalur event EOD** (lihat §4).
- Universe aset berubah: **tidak ada reksa dana dan SBN** (lihat §2).
- "Pasar hari ini" berarti data hari bursa terakhir yang sudah *close*, bukan real-time. Selalu tampilkan tanggal datanya.

## 2. Universe aset

Semua data harga dari **Yahoo Finance** (library `yfinance`).

| Kelas | Aset | Simbol internal | Ticker Yahoo | Mata uang asli |
|---|---|---|---|---|
| Saham | Saham anggota IDX30 (daftar awal) | `BBCA.JK`, `BBRI.JK`, … | sama | IDR |
| Kripto | BTC, ETH, BNB, XRP, SOL | `BTC`, `ETH`, `BNB`, `XRP`, `SOL` | `BTC-USD`, … | USD |
| Komoditas | Emas, Perak | `GOLD`, `SILVER` | `GC=F`, `SI=F` (USD/troy oz) | USD |
| Benchmark | IHSG | `JKSE` | `^JKSE` | IDR |
| Kurs | USD/IDR | `USDIDR` | `IDR=X` | — |

- Benchmark hanya pembanding, **tidak bisa dipilih sebagai aset**.
- IDX30 **bukan benchmark**. IDX30 hanya dipakai untuk menentukan **daftar saham awal** universe. Daftarnya ada di file seed `etl/seed/instruments.csv`, dicatat juga di `index_constituents`. Karena daftar diambil dari anggota terkini, ada *survivorship bias*: sebutkan di laporan dan sebagai catatan di UI simulator.
- Satu-satunya benchmark adalah **IHSG**.
- Di luar cakupan: reksa dana, SBN/obligasi, saham non-IDX30, aset luar negeri lain, harga emas Antam.

Semua aset ada di koleksi master `instruments` (simbol, ticker sumber, nama, kelas aset, sektor, mata uang asli, sumber, tanggal data pertama, status aktif). **Jangan hardcode daftar aset** di frontend atau backend.

## 3. Tech stack

| Lapisan | Teknologi | Peran |
|---|---|---|
| Staging / data lake | **MinIO** | Zona `raw/` (apa adanya) dan `clean/` (Parquet) |
| Database | **MongoDB** (Time-Series Collections) | Data curated siap kueri |
| ETL | **Python: pandas + NumPy** (Dask opsional untuk backfill) | Cleaning, normalisasi, metrik |
| Orkestrasi | **Apache Airflow 3** (LocalExecutor; metadata di Postgres internal `airflow-db`, bukan data proyek) | DAG `bootstrap`, `eod_pipeline`, `backfill` |
| Streaming | **Apache Kafka** (atau Redpanda) | Jalur event harga EOD + mode replay (§4) |
| Backend | **FastAPI** (Python) | REST API |
| Frontend | **React** + **TypeScript** + **Vite** + **Apache ECharts** | UI, grafik, klik chart, drill-down |
| Kontainer | **Docker Compose** | Satu perintah untuk semua layanan |

Versi: **Python 3.12**, **Node.js 22 LTS**.

## 4. Arsitektur & alur data

```
                 ┌──────────────── BATCH (Airflow, harian 18:00 WIB) ────────────────┐
Yahoo Finance ──►│ Extract ─► MinIO raw/ ─► Transform ─► MinIO clean/ ─► Produce ───┐ │
                 └──────────────────────────────────────────────────────────────────┼─┘
                                                                                    ▼
                                                               Kafka topic `prices.eod`
                                                                                    │
                                                         Consumer (upsert idempoten)▼
                                                                                 MongoDB ─► FastAPI ─► React
```

### DAG harian `eod_pipeline`
1. **extract_yahoo**: unduh EOD terbaru (harga + kurs `IDR=X`), simpan ke `raw/yahoo/<YYYY-MM-DD>/`. Raw bersifat **immutable**.
2. **transform**: standarisasi skema, tipe data, zona waktu; konversi ke IDR (§5); selaraskan kalender; buang duplikat; validasi (harga > 0, tanpa duplikat, lonjakan tak wajar ditandai). Simpan Parquet ke `clean/`.
3. **produce**: kirim tiap baris harga harian sebagai event ke topic Kafka `prices.eod` (key = `symbol`, payload = dokumen `prices_daily`).
4. **consume/load** (layanan consumer yang berjalan terus, di `streaming/consumer/`): *upsert* ke MongoDB secara **idempoten** (menjalankan ulang tanggal yang sama tidak menggandakan data).
5. **derive**: hitung data turunan yang di-cache (mis. `market_summary`) setelah consumer selesai memproses batch tanggal itu.
6. **record**: tulis ringkasan run ke `pipeline_runs` (mulai, selesai, status, jumlah baris per sumber, jumlah event terkirim/terkonsumsi, error).

Jadwal: **18:00 WIB** setiap hari. Kripto juga di-snapshot di jam yang sama, termasuk akhir pekan.

### Mode replay (untuk demo streaming)
Skrip/DAG `replay` membaca histori dari `clean/` dan mengirimkannya ulang ke `prices.eod` dengan kecepatan yang bisa diatur (mis. N hari per detik). Gunanya memperlihatkan streaming dan lag consumer di Pipeline Monitor. Replay harus aman karena consumer idempoten.

### DAG `backfill`
Memuat histori sejak **1 Jan 2015** (atau sejak aset tersedia) sampai sekarang, diproses per chunk, lewat jalur yang sama (raw → clean → Kafka → MongoDB). Harus bisa dijalankan ulang dengan aman.

### Data cadangan offline
`sample-data/prices.csv.gz` adalah snapshot Yahoo (format raw yang sama, dibuat dengan `scripts/build_sample_data.py`) yang **tetap melewati pipeline ETL yang sama**, agar aplikasi bisa dijalankan dan didemokan tanpa internet atau saat Yahoo gagal/rate-limit. `eod_pipeline` otomatis jatuh ke sample bila Yahoo gagal (dicatat sebagai issue `source_fallback`).

### Pemuatan awal otomatis (DAG `bootstrap`)
Saat `docker compose up` pertama kali dan `prices_daily` masih kosong, DAG `bootstrap` (`@once`) memicu `backfill` dengan sumber `BOOTSTRAP_SOURCE` (default `sample`, jadi jalan offline). Setelah itu `eod_pipeline` mengejar ketertinggalan: jendelanya dimulai 3 hari sebelum tanggal terakhir yang sudah dimuat.

## 5. Aturan data (penting untuk perhitungan)

- **Granularitas**: harian. Tidak ada data di bawah harian.
- **Harga untuk backtest**: `adj_close` (total return, sudah memperhitungkan dividen & split). Simpan juga `close` mentah.
- **Mata uang**: semua perhitungan dalam **IDR** saja. Aset USD dikonversi dengan kurs USD/IDR EOD (`IDR=X`) tanggal yang sama, disimpan di `fx_daily`. Bila kurs tanggal itu tidak ada, pakai kurs hari kerja terakhir sebelumnya (tandai `is_filled: true`). Simpan juga harga asli USD.
- **Satuan komoditas**: emas & perak dalam IDR per troy ounce (dari harga global). Tampilkan satuannya di UI.
- **Kalender**: backtest memakai **kalender hari bursa IDX**. Data kripto akhir pekan tetap disimpan di `prices_daily`, tetapi tidak dipakai backtest. Sebutkan hal ini di laporan.
- **Data kosong**: jangan interpolasi. *Forward fill* hanya untuk penyelarasan kalender, dan dokumen hasil fill diberi `is_filled: true`.
- **Tanggal awal tiap aset** berbeda (mis. SOL baru ada sejak 2020). Bila periode backtest dimulai sebelum data salah satu aset tersedia, potong periode ke tanggal awal bersama dan **beri tahu pengguna** (perilaku Portfolio Visualizer).
- **Zona waktu**: tanggal disimpan sebagai tanggal kalender WIB (Asia/Jakarta). Di MongoDB, `timestamp` = tanggal kalender itu pukul 00:00 UTC (mewakili tanggal, bukan momen).
- **Validasi**: harga ≤ 0 dibuang; duplikat (symbol, tanggal) disimpan yang terakhir; lonjakan harian di atas ambang per kelas aset (saham 35%, kripto 50%, komoditas 20%, indeks 15%, kurs 10%) **ditandai** `is_outlier: true`, tidak dibuang. Semua temuan dicatat di `pipeline_runs.issues`.

## 6. Rancangan database (MongoDB)

| Koleksi | Jenis | Isi |
|---|---|---|
| `instruments` | Reguler | Master aset: `symbol` (unique), `source_ticker`, nama, `asset_class`, sektor, mata uang asli, sumber, `first_date`, `last_date`, `kind` (`asset`/`benchmark`/`fx`), `active` |
| `prices_daily` | Time-Series (`timeField: timestamp`, `metaField: metadata`, granularity `hours`) | `{timestamp, metadata: {symbol, asset_class, sector, source}, open, high, low, close, adj_close, volume, currency, close_native, adj_close_native, native_currency, is_filled, is_outlier}`. Harga dalam IDR; `*_native` = harga asli |
| `benchmarks_daily` | Time-Series | IHSG |
| `fx_daily` | Time-Series | Kurs USD/IDR: `{timestamp, metadata, rate, is_filled, is_outlier}` |
| `index_constituents` | Reguler | `{index: "IDX30", effective_from, effective_to, symbols: [...]}` (diisi manual) |
| `market_summary` | Reguler | Hasil turunan "Pasar hari ini" per tanggal |
| `simulations` | Reguler | Parameter + hasil simulasi; hash `params` untuk caching |
| `pipeline_runs` | Reguler | Audit ETL |

Catatan: granularity `hours` adalah opsi terkasar MongoDB untuk Time-Series (pilihannya `seconds`/`minutes`/`hours`), jadi itu pilihan yang tepat untuk data harian. Jelaskan alasannya di laporan.

Tidak ada koleksi `portfolios` dan tidak ada koleksi risk-free rate (lihat §8).

Indeks: `prices_daily` compound `metadata.symbol` + `timestamp`; `instruments` unique `symbol` + indeks `asset_class`, `sector`; `simulations` indeks `created_at` dan hash params.

Laporan akan membandingkan Time-Series Collection dengan koleksi biasa dan mengukur waktu kueri dengan/tanpa indeks, jadi **pertahankan skema ini konsisten** dan sediakan skrip benchmark kueri di `scripts/`.

## 7. Fitur (model Portfolio Visualizer)

Prioritas: **P0** = wajib MVP, **P1** = setelah MVP, **P2** = opsional.

### P0 — Backtest Portfolio (Simulator)
Input: modal awal; tanggal mulai–akhir; aset & bobot (total 100%); hingga 3 portofolio dibandingkan + benchmark IHSG; rebalancing (tidak ada / bulanan / kuartalan / tahunan); kontribusi berkala/DCA (opsional); risk-free rate (default 5%/tahun, bisa diubah).

Output:
- Kartu metrik: nilai akhir, total return, **CAGR**, **volatilitas**, **max drawdown**, **Sharpe**, **Sortino**, tahun terbaik/terburuk, korelasi dengan IHSG.
- Grafik **nilai portofolio vs IHSG** (linear/log).
- **Return tahunan** (bar) dan tabel return bulanan.
- Grafik **drawdown**.
- Donut **alokasi**.

Interaksi wajib (syarat tugas):
- Klik irisan donut → detail aset tersebut.
- Klik titik grafik nilai → rincian nilai per aset pada tanggal itu.
- Klik bar return tahunan → return bulanan tahun itu.
- Drill-down: portofolio → kelas aset → instrumen → data harian.

Berbagi: seluruh parameter simulasi di-*encode* ke **URL** (query string) sehingga hasil bisa dibagikan tanpa akun.

### P0 — Pasar hari ini (Beranda)
- "Data per penutupan DD MMM YYYY".
- IHSG, top gainers/losers saham dalam universe, ringkasan kripto dan komoditas.
- Filter periode grafik; klik sektor → daftar saham di sektor itu.

### P0 — Eksplorasi instrumen
- Tabel & grafik harga satu aset, filter kelas aset/sektor/periode, pencarian, drill-down ke data harian dan volume.

### P0 — Analisis aset
- **Matriks korelasi** aset (heatmap; klik sel → grafik return kedua aset).
- **Rolling return** (1/3/5 tahun) dan rolling volatility.
- Filter kelas aset/sektor/periode.

### P0 — Pipeline Monitor
- Riwayat run ETL, jumlah dokumen per koleksi, kesegaran data per sumber, **lag consumer Kafka**, status replay.

### P1 — Monte Carlo Simulation
- Proyeksi nilai portofolio ke depan dari return historis (bootstrap), persentil 10/50/90.

### P2 — Optimasi portofolio
- **Efficient frontier**, portofolio max-Sharpe & min-variance, dengan batas bobot.

Di luar cakupan: akun/login, simpan portofolio di server, intraday/live price, regresi faktor, tactical allocation, transaksi sungguhan.

## 8. Rumus & konvensi metrik

Semua metrik ada di `backend/app/analytics/` sebagai **fungsi murni** (tanpa I/O) dan **wajib** punya unit test dengan angka yang dihitung manual.

- Unit per aset: `unit = (modal × bobot) / harga_awal`; nilai harian = Σ(unit × harga hari itu). Jika tanggal mulai bukan hari bursa IDX, pakai hari bursa berikutnya.
- Return: `r_t = P_t / P_{t-1} - 1` dari `adj_close` (dalam IDR).
- CAGR: `(V_akhir / V_awal)^(1/tahun) - 1`, `tahun = hari_kalender / 365.25`.
- **Dengan kontribusi berkala**, semua metrik memakai *time-weighted return* (TWR): `r_t = (V_t - setoran_t) / V_{t-1} - 1`, sehingga setoran tidak dihitung sebagai pertumbuhan. Tanpa kontribusi, TWR identik dengan rumus CAGR di atas. Total setoran ditampilkan terpisah.
- **Basis metrik risiko: return bulanan** (sama seperti Portfolio Visualizer).
- Volatilitas: `std(return_bulanan) × √12`.
- Max drawdown: penurunan terbesar dari puncak sebelumnya ke titik terendah (dihitung dari nilai harian).
- Risk-free rate: **konstan**, input pengguna, default **5% per tahun**. Bulanan: `rf_m = (1 + rf)^(1/12) - 1`.
- Sharpe: `mean(r_m - rf_m) / std(r_m - rf_m) × √12`.
- Sortino: `mean(r_m - rf_m) / downside_dev × √12`, dengan `downside_dev = sqrt(mean(min(r_m - rf_m, 0)^2))`.
- Rebalancing dan kontribusi diterapkan di akhir periode bersangkutan.
- Biaya transaksi & pajak diabaikan di MVP; tampilkan disclaimer "bukan saran investasi, hasil masa lalu tidak menjamin hasil masa depan".

## 9. Struktur repositori

```
beruang/
├── AGENTS.md
├── README.md               # cara menjalankan (dipakai juga di laporan)
├── docker-compose.yml      # mongo, minio, airflow, kafka, consumer, backend, frontend
├── .env.example            # tanpa secret asli
├── airflow/dags/           # eod_pipeline, backfill, replay
├── etl/                    # extract/, transform/, load/, validate/ + tests/
├── streaming/              # producer/, consumer/
├── backend/                # FastAPI: app/api, app/analytics, app/db, app/schemas, tests/
├── frontend/               # React + TS + ECharts: src/pages, components, charts, api
├── sample-data/            # data cadangan offline
└── scripts/                # seed, benchmark kueri, util
```

## 10. Konvensi kode

Umum
- Kode, nama variabel, komentar: **bahasa Inggris**. Teks UI: **bahasa Indonesia**.
- Format angka & tanggal UI dengan locale `id-ID` (`Rp 1.234.567`, `01 Des 2026`).
- Tidak ada secret di repo. Semua konfigurasi lewat environment variable, didokumentasikan di `.env.example`.

Python (ETL, Airflow, backend)
- `ruff format` + `ruff check`; `mypy` (strict untuk `analytics/`); test dengan `pytest`.
- Task Airflow harus idempoten dan bisa dijalankan ulang per tanggal.

TypeScript (frontend)
- `eslint` + `prettier`, TypeScript `strict`.
- Semua grafik ECharts dibungkus di `src/charts/` agar tema, format angka, dan handler klik konsisten.

## 11. Cara kerja agent

- Jangan memutuskan sendiri hal yang tidak tercakup dokumen ini (arsitektur, sumber data, mata uang, cakupan fitur): **tanyakan dulu**.
- Kerjakan per fitur kecil; satu PR untuk satu perubahan yang koheren.
- Setiap perubahan `analytics/` disertai unit test.
- Jangan menambah dependensi besar tanpa alasan tertulis di deskripsi PR.
- Jangan menambahkan kembali fitur intraday/live price.
- Scraping situs pihak ketiga hanya bila diizinkan ketentuan situs tersebut; utamakan API/library.
- Setiap perubahan harus tetap lolos `docker compose up` dari awal di mesin bersih.
- **Siap hosting publik**: jangan hardcode `localhost`, port, atau URL. Semua lewat env var (mis. `VITE_API_BASE_URL`, `CORS_ORIGINS`). Layanan admin (Airflow UI, MinIO console, Kafka) jangan diekspos publik tanpa autentikasi. Batasi kebutuhan RAM total (target ≤ 8 GB).
- Perintah:
  - Semua layanan: `docker compose up -d --build` (tanpa `.env` pun jalan; cek `curl localhost:3000/api/health/ready`).
  - Backend (di `backend/`): `pytest`, `ruff check ..`, `ruff format --check ..`, `mypy app`.
  - Frontend (di `frontend/`): `npm test`, `npm run lint`, `npm run build`.
- Image MinIO resmi (`minio/minio`) sudah tidak dipublikasikan; compose memakai `bitnamilegacy/minio` yang di-pin. Jangan ganti ke tag `latest`.

## 12. Jadwal (dari rencana proyek)

| Minggu | Target |
|---|---|
| 1–2 (selesai) | Pencarian sumber data, perumusan tahap pembersihan data |
| 3–4 | Prototipe backend & frontend dengan data kecil dari sumber yang sudah didapat |
| 5–6 | Integrasi data flow dan deployment |

## 13. Keputusan (dijawab 1 Des 2026)

| # | Pertanyaan | Keputusan |
|---|---|---|
| Q1 | Streaming tanpa intraday? | Kafka sebagai jalur event EOD (`prices.eod`), consumer memuat ke MongoDB, plus mode replay untuk demo |
| Q2 | Sumber data? | Yahoo Finance untuk semua: saham, kripto, emas/perak global (`GC=F`, `SI=F`), kurs `IDR=X` |
| Q3 | Mata uang dasar? | IDR saja; aset USD dikonversi kurs harian |
| Q4 | Konstituen IDX30? | IDX30 hanya untuk daftar saham awal (bukan benchmark); daftar di `etl/seed/instruments.csv` |
| Q5 | Kalender & basis metrik? | Kalender hari bursa IDX; metrik risiko dari return bulanan; jadwal ETL 18:00 WIB |
| Q6 | Adjusted close? | Ya, `adj_close` |
| Q7 | Prioritas fitur? | Seperti §7, dengan **Analisis aset naik ke P0** |
| Q8 | Versi stack? | Python 3.12, Node 22 LTS, TypeScript + Vite |
| Q9 | Akun / simpan portofolio? | Tidak; portofolio dibagikan lewat URL |
| Q10 | Risk-free rate? | Konstan, input pengguna, default 5%/tahun |
| Q11 | Deployment? | Lokal via Docker Compose **dan** hosting publik; penyedia hosting **belum ditentukan** (siapkan agar jalan di VPS mana pun) |
| Q12 | Histori mulai? | 2015 (atau sejak aset tersedia) |

### Masih terbuka
- **H1**: penyedia hosting publik (VPS mana, domain, HTTPS).

### Selesai
- **H2** (1 Des 2026): tidak ada benchmark IDX30. IDX30 hanya menentukan saham awal; benchmark cukup IHSG.
