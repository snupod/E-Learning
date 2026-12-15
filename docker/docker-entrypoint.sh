#!/bin/sh
# Entrypoint MinIO dev LMS: server + init bucket bawaan.
#   lms-media   → media kursus (upload/playback presigned, apps/api media)
#   lms-backups → snapshot backup (scripts/backup-mongo.mjs & ES snapshots)
set -e

minio server /data --console-address ":9001" &
PID=$!

# Tunggu server siap lalu daftarkan alias dan buat bucket bila belum ada.
i=0
while [ "$i" -lt 30 ]; do
  if mc alias set local "http://127.0.0.1:9000" "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" >/dev/null 2>&1; then
    break
  fi
  i=$((i + 1))
  sleep 1
done

mc mb --ignore-existing local/lms-media local/lms-backups || true
echo "[minio] bucket bawaan siap: lms-media, lms-backups"

wait "$PID"
