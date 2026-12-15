# Build khusus API LMS (context = root repo, lihat build.sh).
# Data service (MongoDB, Elasticsearch, MinIO) TIDAK dijalankan di sini —
# sambungkan via env: MONGO_URI, ES_NODE, S3_ENDPOINT, S3_ACCESS_KEY, S3_SECRET_KEY.

FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
RUN npm ci --ignore-scripts
COPY apps/api ./apps/api
RUN npm run build --workspace apps/api

FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
RUN npm ci --omit=dev --ignore-scripts

FROM node:24-bookworm-slim
ENV NODE_ENV=production \
    NODE_OPTIONS=--max-old-space-size=512
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./package.json
COPY apps/api/package.json ./apps/api/package.json
COPY --from=build /app/apps/api/dist ./apps/api/dist
USER node
EXPOSE 3000
CMD ["node", "apps/api/dist/main.js"]
