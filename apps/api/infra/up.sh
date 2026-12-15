#!/usr/bin/env bash
# Jalankan API (compose up). Env produksi dibaca dari apps/api/infra/.env.production
# (buat sendiri — tidak dikommit; berisi MONGO_URI, ES_NODE, S3_*, JWT_*, MIDTRANS_*, SMTP_*).
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
docker compose -f "$DIR/docker-compose.yml" up -d
docker compose -f "$DIR/docker-compose.yml" ps
