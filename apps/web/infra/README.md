# Infrastruktur Frontend (mandiri)

Build & jalankan **hanya frontend** LMS: build Vite + nginx statis dengan
SPA fallback dan proxy `/api` ke backend mandiri (`apps/api/infra`).

## Pakai

```sh
./build.sh   # docker build → image lms-web:latest (context root repo)
API_UPSTREAM=http://<host-api>:3000 ./up.sh   # compose up -d, port 8080
```

- `API_UPSTREAM` = alamat API untuk proxy path `/api` (default `http://host.docker.internal:3000`)
- Build arg opsional: `VITE_GOOGLE_CLIENT_ID`, `VITE_FARO_URL`

Data service (MongoDB, Elasticsearch, MinIO) tidak ada di stack ini — semuanya
di sisi API.
