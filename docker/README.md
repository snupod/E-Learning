# Stack LMS (docker/)

Seluruh ekosistem dalam container: **data services + aplikasi**
(LMS API, Web LMS, HelpDesk, AI Medivista). Satu perintah, tanpa
`npm run dev`.

## Pakai

```bash
cd docker
docker compose up -d --build   # data + aplikasi (±3,8 GB RAM)
docker compose ps              # cek: semua healthy
```

Aplikasi dibangun dari Dockerfile infra masing-masing repo:
`../apps/api/infra`, `../apps/web/infra`, `../../Help desk`,
`../../AI-Model`.

## Service & port

| Service | Kontainer | Port host | Keterangan |
|---|---|---|---|
| API LMS (NestJS) | `lms-api` | 3000 | health: `/api/health` |
| Web LMS (nginx) | `lms-web` | **8080** | proxy `/api` → `lms-api:3000` |
| HelpDesk (Next.js) | `helpdesk` | 3001 | Mongo db `helpdesk`, skema disinkron otomatis saat start |
| AI Medivista (nginx) | `ai-web` | 5174 | proxy `/api` → `lms-api:3000` |
| MongoDB | `mongodb` | 27017 | replSet `rs1`, di-init `mongo-init` (one-shot, wajar Exited 0) |
| Elasticsearch | `elasticsearch` | 9200 | pencarian katalog; API punya fallback Mongo |
| MinIO | `minio` | 9000 · 9001 console | `lmsadmin` / `LmsDevAdmin2026!` (override `.env` compose) |
| Redis | `redis` | 6379 | cache + throttle API |
| Mailpit (dev) | `mailpit` | 1025 SMTP · 8025 UI | penampung email dev — Gmail production di `.env` **tidak** dipakai |

Bucket MinIO `lms-media` & `lms-backups` dibuat otomatis saat start.
Lampiran tiket HelpDesk tersimpan di volume `docker_helpdesk_uploads`
(aman saat kontainer recreate).

> **Keamanan port:** SEMUA port di atas ter-bind ke `127.0.0.1` — hanya
> bisa diakses dari mesin itu sendiri. Satu-satunya pintu ke jaringan
> luar adalah **Caddy di port 80/443** (lihat bagian Domain & TLS).

## 🔒 Domain & TLS (Caddy)

Caddy adalah reverse proxy satu-satunya yang terpapar publik:

| Mode | Cara | Hasil |
|---|---|---|
| **Dev (bawaan)** | tanpa env apa pun | `https://lms.localhost` · `https://bantuan.localhost` · `https://ai.localhost` · `https://mail.localhost` — sertifikat internal Caddy (browser minta pengecualian sekali). Dev juga tetap bisa lewat `localhost:8080/3001/5174` |
| **Produksi** | isi `.env` di folder ini (contoh di `.env.example`): `LMS_DOMAIN=lms.perusahaan.id` dst. + `ACME_EMAIL` | sertifikat **Let's Encrypt otomatis** diterbitkan & diperbarui, HTTP otomatis → HTTPS |

Prasyarat produksi: DNS A record 4 domain → IP VPS, lalu `docker compose up -d`.
Ganti juga `LMS_CORS_ORIGIN` + build args `VITE_*` ke domain produksi
(sebelum build image web/AI). Port mentah (3000/3001/5174/9200/…) **tidak
perlu dibuka di firewall VPS** — cukup 80 & 443.

## Koneksi antar container vs dari host

- **Antar container** memakai nama service: `lms-api → mongodb:27017`,
  `elasticsearch:9200`, `minio:9000`, `redis:6379` — diatur di blok
  `environment` compose (menimpa nilai `.env`).
- **Dari HOST** (mis. dev `npm run`): replset member terdaftar sebagai
  `mongodb:27017`, jadi host perlu alias sekali saja:

  ```bash
  sudo sh -c 'echo "127.0.0.1 mongodb" >> /etc/hosts'
  # lalu .env host memakai: mongodb://mongodb:27017/lms?replicaSet=rs1
  ```

## Variabel build & env

- `VITE_*` (web & AI) dievaluasi **saat build** — atur lewat file `.env`
  berdampingan compose atau build args (default sudah cocok untuk lokal:
  widget HelpDesk `http://localhost:3001`, SSO balik ke `http://localhost:8080`).
- `lms-api` membaca secret (JWT, Midtrans, SMTP) dari `../apps/api/.env`;
  koneksi infra ditimpa compose. `TRUST_PROXY=true` karena di-balik nginx.
- CORS API default mengizinkan `:8080`, `:3001`, `:5174` (override:
  `LMS_CORS_ORIGIN`).

## Catatan

- **Email dev** tertampung di Mailpit (UI [http://localhost:8025](http://localhost:8025));
  health API `mailpit: ✓`. Hapus override `SMTP_*` di blok `lms-api` bila
  ingin kirim email nyata saat dev (tidak disarankan).
- **Index Elasticsearch** dibuat **otomatis** saat API boot (auto-reindex
  tiap `ES_SYNC_INTERVAL_MS`, alias zero-downtime). `POST /api/admin/search/reindex`
  hanya untuk perbaikan paksa. Jika ES mati, pencarian otomatis memakai
  fallback MongoDB (tetap berfungsi).
- **Binary MinIO** di `bin/` (±140 MB) tidak ikut git — image resmi MinIO
  sudah dihapus dari Docker Hub dan quay.io butuh auth. Salin dari
  `../../medivista-stack/compose/bin`.
- Data di volume `docker_mongodb_data`, `docker_minio_data`,
  `docker_es_data`, `docker_helpdesk_uploads` — aman terhadap
  `docker compose down`.
- Total RAM ±3,9 GB (data ±2,6 GB + api 640m + helpdesk 384m + 2 nginx 128m
  + mailpit 64m).
- Yang memang **tidak ada di stack ini**: mesin RAG & SFU Live Medivista
  (profil di `../../medivista-stack` — AI Tools tetap jalan dengan jawaban
  template bila RAG tidak ada), serta `VITE_GOOGLE_CLIENT_ID`/Faro yang
  kosong kecuali diisi di `.env` compose sebelum build.
- Mailpit (SMTP dev :1025) tidak ada di stack — health API menampilkan
  `mailpit: ok:false`; tidak fatal, email hanya tercatat di log server.
