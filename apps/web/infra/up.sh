#!/usr/bin/env bash
# Jalankan Frontend (compose up) di port 8080.
# Arahkan API_UPSTREAM ke backend, mis.: API_UPSTREAM=http://10.0.0.5:3000 ./up.sh
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
docker compose -f "$DIR/docker-compose.yml" up -d
docker compose -f "$DIR/docker-compose.yml" ps
