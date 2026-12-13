# Beruang

Simulasi dan analisis portofolio ala Portfolio Visualizer untuk aset yang bisa dibeli investor Indonesia (saham IDX30, kripto, emas, perak), berbasis data harga penutupan harian (EOD).

Project Basis Data Lanjut, Fasilkom UI, Gasal 2026/2027. Panduan arsitektur dan keputusan desain ada di [AGENTS.md](AGENTS.md).

## Menjalankan

Prasyarat: Docker dengan Docker Compose v2, RAM minimal ~4 GB untuk Docker.

```bash
docker compose up -d --build
```

`.env` tidak wajib karena compose punya nilai default untuk pengembangan. Untuk mengubah password atau port, salin dulu `cp .env.example .env`. **Wajib** ganti semua password sebelum deploy publik.

| Layanan | URL | Keterangan |
|---|---|---|
| Web app | http://localhost:3000 | React, `/api` di-proxy ke backend |
| Backend API | http://localhost:8000/docs | FastAPI (Swagger) |
| Airflow | http://localhost:8080 | login `admin` / `AIRFLOW_ADMIN_PASSWORD` (default `change-me-airflow`) |
| MinIO console | http://localhost:9001 | login `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD` |
| MongoDB | `mongodb://localhost:27017` | user `MONGO_ROOT_USER` |

Semua port admin hanya terbuka di `127.0.0.1`. Di server publik, set `WEB_BIND=0.0.0.0` agar hanya web app yang bisa diakses dari luar.

Cek kesehatan: `curl http://localhost:3000/api/health/ready` harus menghasilkan `{"status":"ok","mongo":"ok"}`.

Hentikan: `docker compose down`. Untuk menghapus seluruh data juga: `docker compose down -v`.

## Layanan

| Service | Isi |
|---|---|
| `mongo` | MongoDB 8. Skema dan indeks dibuat otomatis oleh `mongo/init/01-schema.js` |
| `minio` | Data lake, bucket `beruang` (zona `raw/` dan `clean/`) |
| `kafka`, `kafka-init` | Kafka (KRaft, single node) + pembuatan topic `prices.eod` |
| `consumer` | Konsumer Kafka → MongoDB (`streaming/consumer`) |
| `airflow` | Airflow 3 (standalone, LocalExecutor), DAG di `airflow/dags` |
| `airflow-db` | Postgres khusus metadata Airflow (status DAG/task), bukan data proyek |

## Data

Alur: Yahoo Finance → MinIO `raw/` → transform & validasi → MinIO `clean/` (Parquet) → Kafka `prices.eod` → consumer → MongoDB.

- **Pemuatan awal otomatis.** Pada start pertama dengan database kosong, DAG `bootstrap` memicu `backfill` dari `sample-data/` (offline, data 2015 s.d. 30 Nov 2026). Progresnya bisa dipantau di Airflow UI.
- **Harian.** DAG `eod_pipeline` berjalan pukul 18:00 WIB dari Yahoo, dan otomatis mengejar hari yang terlewat.
- **Histori dari Yahoo.** Trigger DAG `backfill` di Airflow UI dengan parameter `source=yahoo` (opsional `start`/`end`).
- **Perbarui snapshot offline:** `docker compose run --rm --no-deps --entrypoint python airflow /opt/beruang/scripts/build_sample_data.py --end YYYY-MM-DD`
- Daftar aset ada di `etl/seed/instruments.csv`.
| `backend` | FastAPI (`backend/`) |
| `frontend` | React + Vite, disajikan nginx (`frontend/`) |

## Pengembangan

Backend (Python 3.12):

```bash
cd backend
pip install -r requirements-dev.txt
pytest
ruff check .. && ruff format --check ..
mypy app
```

ETL & streaming (Python 3.12, dari root repo):

```bash
pip install -r etl/requirements-dev.txt
pytest
```

Frontend (Node 22):

```bash
cd frontend
npm ci
npm run dev      # http://localhost:5173, /api di-proxy ke localhost:8000
npm test
npm run lint
```

## Status

| Halaman | Isi |
|---|---|
| **Pasar hari ini** (`/`) | IHSG dengan filter periode, breadth saham, top gainers/losers (klik → detail instrumen), ringkasan kelas aset, perubahan per sektor (klik sektor → daftar saham), kripto & komoditas |
| **Simulator** (`/simulator`) | Backtest hingga 3 portofolio vs IHSG (dihitung di backend, `POST /api/backtest`): metrik (CAGR, volatilitas, max drawdown, Sharpe, Sortino, korelasi), grafik pertumbuhan (klik → rincian per aset di tanggal itu), return tahunan (klik → tabel bulanan), drawdown, alokasi (kelas aset → instrumen → data harian). Parameter tersimpan di URL sehingga bisa dibagikan |
| **Eksplorasi instrumen** (`/instrumen`) | Tabel aset dengan return 1/3/5 tahun, filter kelas/sektor/pencarian, grafik harga + volume, drill-down ke data harian (`/instrumen/{symbol}`) |
| **Analisis aset** (`/analisis`) | Matriks korelasi return bulanan (klik sel → grafik pasangan), rolling return & volatilitas 1/3/5 tahun, filter kelas/sektor/periode |
| **Pipeline** (`/pipeline`) | Run terakhir, isi koleksi MongoDB, kesegaran data, lag consumer Kafka, riwayat run (klik → detail & issue validasi) |

API (Swagger di http://localhost:8000/docs): `/api/instruments`, `/api/market/summary`, `/api/market/series/{symbol}?period=1Y`, `/api/pipeline/status`, `/api/pipeline/runs`, `/api/pipeline/runs/{run_id}`, `POST /api/backtest`.
