#!/usr/bin/env bash
# Build image Frontend LMS. Context build = root repo (monorepo).
# VITE_GOOGLE_CLIENT_ID / VITE_FARO_URL bisa dilewatkan sebagai env saat build.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
docker build -t lms-web:latest -f "$ROOT/apps/web/infra/Dockerfile" "$ROOT"
echo "Selesai: image lms-web:latest"
