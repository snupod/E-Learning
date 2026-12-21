# Deploy demo

Demo berjalan di server `root@109.123.235.168` (SSH port 20143) dengan pola
yang sama seperti aplikasi `medical` di server itu:

- Rilis per commit di `/opt/lms/releases/<sha>`, symlink `/opt/lms/current`
  ditukar atomik saat deploy.
- `.env` dan `storage/` dibagi lewat `/opt/lms/shared/` (symlink di tiap rilis).
- Layanan systemd `lms` (web) dan `lms-queue` (queue worker), user `lms`.
- Port HTTP aplikasi **8123** (`SERVER_PORT` di `.env` server), di belakang
  nginx `https://lms.snupod.web.id`.

Alur: push ke `main` → workflow **CI** (fmt, clippy, test, frontend) → bila
hijau, workflow **Deploy Demo** membangun binary Linux + aset frontend,
mengirim paket rilis, lalu di server: pulihkan baseline lama (bila ada),
`migrate`, `db:seed`, `demo:akun`, `demo:persiapan --force`, dan restart
layanan. Deploy manual: tab Actions → Deploy Demo → Run workflow.

Bila secret kunci belum diisi, tahap deploy dilewati dengan pemberitahuan
(CI tetap jalan).

## Rahasia GitHub yang wajib diisi

Di Settings → Secrets and variables → Actions:

| Nama            | Isi                                                        |
| --------------- | ---------------------------------------------------------- |
| `DEPLOY_SSH_KEY` | isi kunci privat deploy (`~/.ssh/lms_deploy` di mesin dev) |

Kunci publik pasangannya terdaftar di `authorized_keys` server.

## Mode demo

Sama dengan aplikasi medical (lihat `src/demo/mod.rs`):

- `DEMO_MODE=true` menyalakan pemulihan otomatis setelah `POST /logout`.
- `DEMO_DATABASE=lms` adalah satu-satunya database yang boleh direset; bila
  nama database aktif tidak cocok, pemulihan dibatalkan.
- Baseline disimpan sebagai tabel `demo_baseline_<tabel>` di database yang sama.
- Perintah: `demo:persiapan` (buat baseline, `--force` untuk ulang),
  `demo:reset` (pulihkan sekarang), `demo:akun` (akun admin demo:
  `demo@lms.test` / `demo-lms`).

## Sekali saja: bootstrap server

Sudah dilakukan; dicatat di sini untuk reproduksi:

```bash
useradd --system --home-dir /opt/lms --shell /usr/sbin/nologin lms
mkdir -p /opt/lms/{releases,shared}
# /opt/lms/shared/.env berisi konfigurasi demo (jangan di-commit):
#   APP_KEY yang dibuat di server, DATABASE_URL/REDIS/ES ke layanan lokal
#   server (port standar 3306/6379/9200), SERVER_PORT=8123,
#   DEMO_MODE=true, DEMO_DATABASE=lms.
mkdir -p /opt/lms/shared/storage/{app,framework/{cache,sessions,views},logs}
chown -R lms:lms /opt/lms
install -m 644 deploy/lms.service deploy/lms-queue.service /etc/systemd/system/
systemctl daemon-reload && systemctl enable lms lms-queue
```
