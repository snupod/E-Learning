# Infrastruktur API (mandiri)

Build & jalankan **hanya backend** LMS. MongoDB, Elasticsearch, dan MinIO
**tidak disertakan** — disediakan eksternal, dihubungkan via environment.

## Pakai

```sh
./build.sh   # docker build → image lms-api:latest (context root repo)
./up.sh      # docker compose up -d (port 3000)
```

Env produksi dibaca dari `apps/api/infra/.env.production` (buat sendiri, jangan
dikommit). Variabel minimum: `MONGO_URI`, `ES_NODE`, `S3_ENDPOINT`, `S3_BUCKET`,
`S3_ACCESS_KEY`, `S3_SECRET_KEY`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`,
`MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`, `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`.

Health check: `GET /api/health`.
