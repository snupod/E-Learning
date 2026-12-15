#!/usr/bin/env bash
# Build image API LMS. Context build = root repo (monorepo), bukan folder ini.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
docker build -t lms-api:latest -f "$ROOT/apps/api/infra/Dockerfile" "$ROOT"
echo "Selesai: image lms-api:latest"
