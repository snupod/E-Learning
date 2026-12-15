# Build khusus Frontend LMS (context = root repo, lihat build.sh).
# Hasil build diserve nginx:alpine — SPA fallback + proxy /api ke API origin.
# API, MongoDB, Elasticsearch, MinIO TIDAK ada di sini (backend mandiri di apps/api/infra).

FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/package.json
RUN npm ci --ignore-scripts
ARG VITE_GOOGLE_CLIENT_ID
ARG VITE_FARO_URL
ARG VITE_HELPDESK_URL
ARG VITE_LANDING_URL
COPY apps/web ./apps/web
RUN npm run build --workspace apps/web

FROM nginx:1.27-alpine
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
# Path relatif terhadap context build (root repo, lihat build.sh)
COPY apps/web/infra/nginx.conf.template /etc/nginx/templates/default.conf.template
# API_UPSTREAM = alamat backend yang di-proxy untuk path /api (mis. http://api-host:3000)
ENV API_UPSTREAM=http://host.docker.internal:3000
EXPOSE 80
