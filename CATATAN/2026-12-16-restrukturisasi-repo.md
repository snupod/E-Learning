# Catatan — Restrukturisasi repo menjadi aplikasi LMS saja (16 Des 2026)

## Keputusan pengguna
- Push ke GitHub = isi folder `apps/lms` saja; di luar itu sudah tidak terpakai setelah migrasi.
- Multi-branch dicabut (sebelumnya backend/docs/frontend dihapus, tinggal `main`).

## Yang dikerjakan
- Commit `d23c967`: hapus `apps/api`, `apps/web`, `docker` (aplikasi lama & stack compose lama) dari repo.
- Semua isi `apps/lms` dipindah ke root repo (git mv — riwayat file terjaga): src, database,
  resources, tests, scripts, infra, CATATAN, TUGAS.md, AGENTS.md, CLAUDE.md, Cargo.*, package.json, dst.
- Sisa folder lama (target/node_modules/.env) dibersihkan; `.env` disalin ke root.
- `AGENTS.md` root = AGENTS.md aplikasi + aturan versi/tag root lama (kini inline).
- `infra/` baru: docker-compose data services (mongodb+mongo-init, redis, elasticsearch, minio, mailpit)
  + Dockerfile.minio + docker-entrypoint.sh (dipulihkan dari git history commit `d23c967^`).
  `infra/bin/` gitignored — binary MinIO lokal 140 MB.
- `.gitignore` root = .gitignore aplikasi + `infra/bin/`.
- Versi: `0.2.0-alpha.1` (perubahan besar struktur repo pada masa alpha; field `version` baru di package.json).
- Frontend diverifikasi dari root: types:check + build hijau.

## Verifikasi
- cargo build server dari root (full recompile) — jalan di 8123 (cek ulang oleh kurator).
- npm ci/install + types:check + build hijau dari root.
- git: single-branch main, tag v0.2.0-alpha.1.

## Lanjutan
- CI workflow (.github/workflows/ci.yml) masih service postgres bawaan scaffold — sesuaikan ke
  MariaDB/redis bila ingin CI test penuh (test lokal memakai harness in-memory/ MariaDB? laporkan saat CI merah).
- `MIGRATION.md` dipertahankan sebagai dokumen sejarah migrasi (referensi path lama).
