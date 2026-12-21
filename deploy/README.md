# Deploy demo

Demo berjalan di server `root@109.123.235.168` (SSH port 20143) dengan pola
yang sama seperti aplikasi `medical` di server itu:

- Rilis per commit di `/opt/lms/releases/<sha>`, symlink `/opt/lms/current`
  ditukar atomik saat deploy.
- `.env` dan `storage/` dibagi lewat `/opt/lms/shared/` (symlink di tiap rilis).
- Layanan systemd `lms` (web) dan `lms-queue` (queue worker), user `lms`.
- Port HTTP aplikasi **8123** (`SERVER_PORT` di `.env` server). Domain/TLS
  menyusul bila DNS tersedia (pola nginx medical: HTTP 301 → HTTPS + proxy).

Alur: push ke `main` → workflow **CI** (test + lint) → bila hijau, workflow
**Deploy** membangun binary Linux + aset frontend, mengunggah rilis baru,
menjalankan `lms migrate`, menukar `current`, lalu me-restart layanan.
Deploy manual: tab Actions → Deploy → Run workflow.

## Rahasia GitHub yang wajib diisi

Di Settings → Secrets and variables → Actions, tambahkan:

| Nama              | Isi                                                        |
| ----------------- | ---------------------------------------------------------- |
| `DEPLOY_SSH_KEY`  | isi kunci privat deploy (mis. `~/.ssh/lms_deploy` di mesin dev) |

Kunci publik pasangannya sudah terdaftar di `authorized_keys` server.

## Sekali saja: bootstrap server

Sudah dilakukan; dicatat di sini untuk reproduksi:

```bash
useradd --system --home-dir /opt/lms --shell /usr/sbin/nologin lms
mkdir -p /opt/lms/{releases,shared}
# /opt/lms/shared/.env berisi konfigurasi demo (jangan di-commit):
#   APP_KEY yang dibuat di server, DATABASE_URL/REDIS/ES ke layanan lokal
#   server (port standar 3306/6379/9200), SERVER_PORT=8123, DEMO_MODE=true.
mkdir -p /opt/lms/shared/storage/{app,framework/{cache,sessions,views},logs}
chown -R lms:lms /opt/lms
install -m 644 deploy/lms.service deploy/lms-queue.service /etc/systemd/system/
systemctl daemon-reload && systemctl enable lms lms-queue
```

## Data demo

- Baseline untuk reset saat logout diambil dari isi database saat itu:
  `./lms demo:snapshot` (di `/opt/lms/current`). Jalankan ulang setiap kali
  data default demo berubah.
- `DEMO_MODE=true` di `.env` server: setiap logout memulihkan data ke
  baseline secara sinkron.
- Tanpa baseline, reset dilewati (logout tetap jalan).
