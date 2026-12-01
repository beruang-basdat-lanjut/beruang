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
| `airflow` | Airflow 3 mode standalone, DAG di `airflow/dags` |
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

Frontend (Node 22):

```bash
cd frontend
npm ci
npm run dev      # http://localhost:5173, /api di-proxy ke localhost:8000
npm test
npm run lint
```

## Status

Masih kerangka. Pipeline ETL, loader consumer, dan fitur aplikasi belum dibuat (lihat AGENTS.md §7).
