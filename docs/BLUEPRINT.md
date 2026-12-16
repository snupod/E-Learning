# 🏗️ Blueprint & Struktur Aplikasi LMS (MediVista) — Referensi Detail

> Dokumen referensi teknis lengkap: arsitektur, katalog **171 endpoint**, model data **~35 koleksi**, rute frontend, variabel env, pola kode, operasional.
> Pendamping: [alur-fitur-lms.mmd](alur-fitur-lms.mmd) (alur bisnis), [../infra/README.md](../infra/README.md) (deploy/backup), [../OPTIMASI-LMS.md](../OPTIMASI-LMS.md) (audit optimasi).
> Katalog endpoint & model diekstrak otomatis dari kode — sumber kebenaran tetap file `*.controller.ts` / `*.schema.ts`.

**Daftar isi**: [1 Ringkasan](#1-ringkasan-sistem) · [2 Arsitektur](#2-arsitektur--alur) · [3 Struktur direktori](#3-struktur-direktori) · [4 Endpoint API](#4-katalog-endpoint-api) · [5 Model data](#5-model-data) · [6 Rute frontend](#6-rute-frontend) · [7 Variabel env](#7-variabel-lingkungan) · [8 Pola kode](#8-pola--konvensi-kode) · [9 Operasional](#9-operasional) · [10 Pemicu skala](#10-pemicu-skala)

---

## 1. Ringkasan sistem

Monorepo npm workspaces, dua aplikasi:

| Aplikasi | Teknologi | Port dev |
|---|---|---|
| `apps/api` | Node + NestJS + Mongoose, Zod, OpenTelemetry | 3000 |
| `apps/web` | React + Vite + TanStack Query, Faro RUM | 5173 |

Layanan pendukung:

| Layanan | Untuk apa | Port | Catatan |
|---|---|---|---|
| MongoDB | database utama (35 koleksi) | 27017 | pool 15 koneksi, TTL OTP/sesi |
| Elasticsearch | pencarian kursus, alias `lms-courses` | 9200 | fallback Mongo + circuit breaker |
| Redis | cache katalog/kategori + throttle bersama (Lua) | 6379 | prefix `lms:` |
| MinIO | media S3 + bucket backup `lms-backups` | 9000 | presigned upload/playback |
| Mailpit | SMTP dev + inbox inspeksi | 1025 / 8025 | produksi: SMTP asli |
| Grafana Cloud | trace/metric/log OTel + RUM Faro | — | dashboard & alert sebagai artefak repo |

## 2. Arsitektur & alur

```
Browser (SPA, chunk lazy per halaman)
  │  fetch /api/* (axios + intersepsi 401→refresh) · media via presigned MinIO
  ▼
Caddy (produksi: TLS/HSTS/CSP/gzip) ──► static web
  │ proxy /api
  ▼
NestJS API  ·  global: JwtAuthGuard → RolesGuard; throttle per-controller (Redis)
  │  input: ZBody/ZQuery/ZParam (Zod)  ·  output: presenter DTO eksplisit
  ▼
  ├─ MongoDB   dokumen domain · idempotensi webhook · antrean lease
  ├─ ES        index kursus (analyzer ID, sinonim, facet) · fallback Mongo 30s
  ├─ MinIO     upload presigned · thumbnail WebP 320/640/960 saat upload
  ├─ SMTP      email via renderMail (wrapper responsif) · lampiran invoice PDF
  └─ Telemetri OTel (sampling 15% prod) + Faro → Grafana Cloud; event bisnis
     (enrollBerhasil, kuisSelesai, pembayaranSukses)
```

### Alur autentikasi

| Alur | Rincian |
|---|---|
| Login email | `POST /auth/login` → access JWT 15 menit (`sub`,`email`,`role`) + cookie `lms_rt` HttpOnly (refresh 24 jam, hash disimpan di `refreshsessions`) |
| Refresh | `POST /auth/refresh` → putar access token; sesi kedaluwarsa → 401 |
| Daftar OTP | `POST /auth/register/send-otp` → OTP 6 digit (Mailpit) → `POST /auth/register` (challenge token) → email terverifikasi |
| Lupa sandi | `POST /auth/password/forgot` → OTP → `verify` → `reset` (hapus semua sesi) |
| Google | `GET /auth/google` (URL consent) / `POST /auth/google` (credential) — akun Google murni tidak dibuat saat login, hanya saat daftar |
| SSO lintas aplikasi | `POST /auth/sso/token` (app AI Tools) → `POST /auth/sso/exchange` (token sekali-pakai) |

### Alur pembayaran → akses kursus

```
POST /payments/create (kursus berbayar) → Snap token Midtrans
  → webhook (signature SHA-512) / rekonsiliasi per menit / sync on-demand
  → status settlement → lease fulfillment → enroll('purchased') + EarningsLedger
    (gross − platform fee%) → invoice terbit → email invoice (antrean, retry)
Kursus gratis: POST /enrollments langsung.
Kupon: divalidasi (cakupan kursus mentor, kuota, kedaluwarsa) → diskon dicatat di transaksi.
```

### Alur sertifikat (antrean)

```
POST /certificates/issue (cek progres 100%) → simpan dokumen status 'processing'
  → request langsung selesai (tidak menunggu render)
worker (lease 5 menit, retry ≤5×, pindai macet tiap 60s saat boot):
  render PDF (template kursus bila ada, fallback desain bawaan) → upload MinIO
  → status 'ready' → downloadUrl presigned muncul di tab Sertifikat (auto-refetch UI)
```

## 3. Struktur direktori

```
LMS/
├─ apps/api/
│  ├─ src/
│  │  ├─ main.ts              # bootstrap: helmet, cookie, CORS, port 3000
│  │  ├─ app.module.ts        # ConfigModule (env), Mongoose (pool 15), guards global
│  │  ├─ config/              # configuration.ts (env terstruktur) + env.utils.ts
│  │  ├─ common/
│  │  │  ├─ decorators/       # CurrentUser, Public, Roles, ZParam(ZBody/ZQuery)
│  │  │  ├─ guards/           # JwtAuthGuard, RolesGuard, FriendlyThrottlerGuard
│  │  │  ├─ mail/             # MailerService (nodemailer) + renderMail
│  │  │  ├─ payments/         # midtrans.utils (status map, signature SHA-512)
│  │  │  ├─ redis/            # RedisService + RedisThrottleStorage (Lua atomik)
│  │  │  └─ utils/            # grade-quiz, slug, escape-regexp, duration, read-document
│  │  ├─ modules/             # 25 modul domain — pola per modul:
│  │  │                       #   *.controller.ts · *.service.ts · *.schema.ts
│  │  │                       #   *.schemas.ts (Zod in/out) · admin/mentor controller
│  │  ├─ shared/              # UserRole, EnrollmentSource, generateCertificateCode
│  │  └─ telemetry/           # otel.ts (SDK lifecycle), http-metrics, business-metrics
│  ├─ test/                   # Playwright API (alur emas per modul) + unit/*.test.mjs
│  └─ scripts/reindex.mjs     # reindex ES dari CLI
├─ apps/web/
│  ├─ src/
│  │  ├─ main.tsx / App.tsx   # lazy route per halaman, widget HelpDesk via index.html
│  │  ├─ pages/               # 18 halaman (tabel §6)
│  │  ├─ components/          # ui/, animations/, Header, Footer, AccountDialog,
│  │  │                       # CourseCardTile, DataTable, RichEditor, dsb.
│  │  ├─ lib/                 # api.ts, auth-store, catalog-query, types, sanitize,
│  │  │                       # media, video-watch, toast, theme, sso, constants
│  │  └─ telemetry/           # Faro RUM (frontend = Faro saja, tanpa OTel JS)
│  └─ e2e/                    # publik/ siswa/ mentor/ admin/ auth/ + support/fixtures
├─ infra/                     # Dockerfile, compose.local.yml, compose.production.yml,
│  └─ observability/          # Caddyfile · dashboard Grafana JSON · alerts.yml
├─ scripts/                   # operasional (§9)
└─ docs/                      # dokumentasi fitur, keputusan, blueprint ini
```

## 4. Katalog endpoint API

Prefiks global `/api`. Akses kosong = semua user terautentikasi (beberapa publik); `Public` = tanpa token. **Auth (20)**, **Users (6)**, **Categories (4)**, **Courses (36)**, **Curriculum di dalam courses**, **Learning (3)**, **Enrollments (7)**, **Assignments (9)**, **Discussions (7)**, **Ratings/Reviews (6)**, **Notes (3)**, **Notifications (5)**, **Announcements (3)**, **Certificates (4)**, **Search (2)**, **Media (4)**, **Payments (8)**, **Invoices (1)**, **Payouts (5)**, **Coupons (8)**, **Articles (8)**, **Pages (3)**, **Contact (1)**, **Audit (1)**, **Health (1)**, **AI billing (8)**, **AI workspace (7)**.

### auth — `/auth`
| Method | Path | Akses |
|---|---|---|
| POST | `/auth/login` | Public (throttle 5/menit) |
| POST | `/auth/refresh` · `/auth/logout` | cookie refresh |
| GET | `/auth/me` | token |
| PATCH | `/auth/password` | token |
| POST | `/auth/register/send-otp` · `/auth/register` · `/auth/email/verify` · `/auth/email/resend` | Public |
| POST | `/auth/password/forgot` · `/auth/password/reset` · `/auth/password/reset/verify` | Public |
| GET + POST | `/auth/google` | Public |
| POST | `/auth/sso/token` · `/auth/sso/exchange` | token / Public |

### users — `/users`
| Method | Path | Akses |
|---|---|---|
| GET · PATCH | `/users/me` | token |
| GET · POST | `/users` | admin |
| PATCH | `/users/:id` | admin |
| GET | `/users/export` | admin (CSV) |

### categories — `/categories`
GET `/categories` (cache Redis 120s) · admin: POST `/admin/categories`, PATCH/DELETE `/admin/categories/:id`

### courses & kurikulum — `/courses`
| Grup | Endpoint |
|---|---|
| Publik | GET `/courses` (katalog, filter/sort), GET `/courses/:slug`, GET `/courses/:slug/lectures/:lectureId/preview`, GET `/courses/:courseId/announcements` |
| Mentor — kursus | POST/GET `/mentor/courses`, GET `dashboard-stats`, GET/PATCH/DELETE `:id`, POST `:id/submit` (→review), `:id/unpublish` · `:id/archive` · `:id/unarchive` · `:id/duplicate`, GET `:id/completeness`, GET/PATCH `:id/messages`, PUT/DELETE `:id/certificate-template` |
| Mentor — kurikulum | POST `:id/sections`, PATCH/DELETE `sections/:sectionId`, POST `sections/:sectionId/subsections`, PATCH/DELETE `subsections/:subSectionId`, POST `sections/:sectionId/lectures`, PATCH/DELETE `lectures/:lectureId`, POST/GET `lectures/:lectureId/quiz` |
| Mentor — analitik | GET `:id/progress` (+`/export` CSV), GET `:id/quiz-grading`, GET `:id/quiz-stats`, POST `:id/quiz-grading/:attemptId/grade` |
| Admin | GET `/admin/courses`, POST `:id/approve` · `:id/reject` · `:id/featured` |

### learning — `/learning`
GET `/:courseId` (course+curriculum publik untuk peserta) · GET `/:courseId/lectures/:lectureId` (presigned video/materi, meta kuis) · POST `/:courseId/lectures/:lectureId/quiz-attempt`

### enrollments — `/enrollments`
POST `/enrollments` · GET `/me` · GET `/:courseId` · POST `/:courseId/progress` · POST `/:courseId/lectures/:lectureId/position` (anti-skip video) · GET `/:courseId/progress` · GET `/mentor/participants` [mentor,admin] · POST `/admin/enrollments/grant` [admin]

### assignments
Siswa: GET `/assignments/course/:courseId`, POST `/assignments/:id/submit`, GET `/me/grades` · Mentor: GET/POST `/mentor/courses/:courseId/assignments`, PATCH/DELETE `/mentor/assignments/:id`, GET `/mentor/assignments/:id/submissions`, POST `.../submissions/:submissionId/grade`

### discussions — `/discussions`
GET `/mentor/unanswered` (+`-count`) [mentor,admin] · GET/POST `/course/:courseId` · POST `/thread/:threadId/replies` · DELETE `/thread/:threadId` · DELETE `/thread/:threadId/replies/:replyId`

### ratings — `/reviews`
POST `/reviews` · GET `/course/:courseId` · GET `/mine` · GET `/mentor` [mentor,admin] · DELETE `/:id` · POST `/:id/reply` [mentor,admin]

### notes — `/notes`
GET `/notes` (semua catatan) · PUT `/notes` (upsert) · GET `/notes/course/:courseId`

### notifications — `/notifications`
GET `/notifications` · GET `/unread-count` · PATCH `/:id/read` · POST `/read-all` · DELETE `/:id`

### announcements
POST/GET `/mentor/courses/:courseId/announcements` [mentor,admin]

### certificates — `/certificates`
POST `/certificates/issue` · GET `/certificates/me` · GET `/certificates/verify?code=` (publik) · GET `/certificates/admin/all` [admin]

### search
GET `/search/courses?q&categoryId&freeOnly&difficulty&sort&page` (ES, fallback Mongo) · POST `/admin/search/reindex` [admin]

### media — `/media`
POST `/media/presign-upload` (kind: video/thumbnail/avatar/material/attachment/image) · GET `/media/playback?key` (otorisasi per konten) · POST `/media/complete-thumbnail` · GET `/media/raw/:prefix/:file`

### payments — `/payments`
POST `/payments/create` · GET `/payments/me` · GET `/payments/mentor/earnings.csv` [mentor,admin] (streaming) · POST `/payments/sync-order` · POST `/payments/sync-course` · POST `/payments/webhook` (Public, signature) · POST `/payments/dev-settle` (mock saja) · GET `/admin/payments` [admin]

### invoices
GET `/invoices/:orderId/pdf` — **streaming** `StreamableFile`

### payouts — `/admin/payouts` [admin]
POST `/admin/payouts` (catat transfer manual, status `paid`) · GET `/admin/payouts` (+filter status) · GET `/admin/payouts/export` (CSV) · POST `/:id/pay` · POST `/:id/reject`

### coupons
Admin: POST/GET `/admin/coupons`, PATCH/DELETE `/admin/coupons/:id` · Mentor: GET/POST `/mentor/coupons`, PATCH/DELETE `/mentor/coupons/:id` (cakupan hanya kursus miliknya)

### articles
GET `/articles` · GET `/articles/:slug` · admin: GET `/admin/articles` (+`by-slug/:slug`), GET/POST `/admin/articles` (id/slug), PATCH/DELETE `/admin/articles/:id`

### pages
GET `/pages/:slug` (fallback konten bawaan) · GET `/admin/pages` · PATCH `/admin/pages/:slug`

### Lain-lain
POST `/contact` (Public, throttle) · GET `/admin/audit-logs` [admin] · GET `/health` (Public — mongo/es/minio/mailpit) · invoices PDF

### AI — `/ai`
Billing: GET `/ai/billing/usage` · GET `/ai/billing/products` · GET/PUT `/ai/billing/pricing` [admin] · GET `/ai/billing/orders/me` · POST `/ai/billing/checkout` · POST `/ai/billing/webhook` (signature) · POST `/ai/billing/dev-settle` · Workspace: POST `/ai/guest/message` · GET/POST `/ai/sessions` · GET/PATCH/DELETE `/ai/sessions/:id` · DELETE `/ai/sessions` · POST `/ai/sessions/:id/messages`

## 5. Model data

Konvensi: `timestamps: true` (createdAt/updatedAt) di hampir semua koleksi. Relasi antar koleksi memakai **string ObjectId** (bukan ref Mongo) — join manual lewat service.

### Inti platform

| Koleksi | Field kunci | Index unik/utama |
|---|---|---|
| `users` (User) | name, email, passwordHash (`select:false`), emailVerifiedAt, googleSubject (`select:false`), passwordSet, role student/mentor/admin, bio, avatarUrl, isActive | email **unique**, googleSubject **sparse unique**, role+isActive, text(name,email) |
| `refreshsessions` | userId, tokenHash, expiresAt, userAgent | TTL expiresAt |
| `courses` | title, slug, summary, description, mentorId, categoryId, price, currency, difficulty, language, status, learnings[], requirements[], featured, studentsCount, ratingAvg, ratingCount, thumbnailKey, promoVideoKey, statusBeforeArchived, rejectionNote, certificateTemplate{imageKey,namePos,codePos,fontSize}, welcomeMessage, congratsMessage | slug **unique**, mentorId+status, categoryId+status, status+createdAt, status+studentsCount |
| `sections` / `subsections` | courseId, title, order / + sectionId | courseId+order, sectionId+order |
| `lectures` | courseId, sectionId, subSectionId, title, type video/article/quiz/file/discussion, contentBody, videoKey, materialKey, materialName, materialDownloadable, durationSec, isPreview, order, quiz{passScore,maxAttempts,showAnswers,questions[]} | courseId+sectionId, subSectionId+order |
| `enrollments` | userId, courseId, source free/purchased/manual, progressPercent, lastLectureId, completedAt | userId+courseId **unique**, courseId, courseId+completed |
| `lectureprogresses` | enrollmentId, lectureId, completed, positionSec, videoStartedAt, videoFinished, lastWatchedAt | enrollmentId+lectureId+createdAt |
| `quizattempts` | enrollmentId, lectureId, userId, answers[], essayAnswers[], score, passed, status auto/pending, feedback, gradedBy, gradedAt | (query by userId+lectureId) |

### Transaksi & uang

| Koleksi | Field kunci | Index |
|---|---|---|
| `transactions` | userId, courseId, mentorId, orderId, grossAmount, couponCode, discountAmount, status pending/settlement/expire/failure, snapToken, redirectUrl, paymentType, webhookPayload, settledAt, fulfillmentPending + fulfillmentLease(Until), lastSyncedAt | orderId **unique**, userId+createdAt, status+createdAt, mentorId+createdAt |
| `earningsledgers` | transactionId, mentorId, gross, platformFeePercent, net, settledAt | (anti-dobel via $setOnInsert transactionId) |
| `invoices` | orderId, number (`INV-<hash>`), userId, buyerName/Email, itemTitle, amount, discountAmount, paymentType, paidAt, mock, emailedAt + emailRetryAt/emailLease (antrean email) | orderId, number |
| `payoutrequests` | mentorId, amount, status pending/paid/rejected, bankInfo, adminNote, processedBy, processedAt | mentorId+createdAt, status+createdAt |
| `coupons` | code, mentorId, courseIds[], discountType percent/fixed, discountValue, maxUses, usedCount, isActive, validUntil | code **unique**, mentorId |

### Konten & interaksi

| Koleksi | Field kunci | Index |
|---|---|---|
| `certificates` | code, userId, courseId, mentorId, pdfKey, issuedAt, **status processing/ready**, meta (snapshot render + template), leaseUntil, attempts | code **unique**, userId+courseId **unique** |
| `ratings` | courseId, userId, rating 1-5, review, mentorReply, repliedAt | userId+courseId **unique**, courseId+createdAt |
| `discussionthreads` | courseId, userId, body, lectureId, replies[{userId,body,parentReplyId,createdAt}] | courseId+createdAt, lectureId |
| `assignments` + `assignmentsubmissions` | (tugas) courseId, mentorId, order, title, instructions, type essay/mcq, maxScore, passScore, maxAttempts, showAnswers, questions[] · (submit) assignmentId, studentId, courseId, text, fileKey/fileName, answers[], score, attemptsUsed, passed, correctCount, totalQuestions, feedback, status, gradedBy/gradedAt | courseId+createdAt, courseId+studentId |
| `notes` | userId, courseId, lectureId, body | userId+courseId+lectureId **unique** |
| `notifications` | userId, type, title, body, ref{kind,id,courseId}, readAt | userId+createdAt, userId+readAt+createdAt |
| `announcements` | courseId, authorId, title, body | courseId+createdAt |
| `articles` | title, slug, excerpt, content, status draft/published, coverUrl, publishedAt, authorId | slug **unique**, status+publishedAt+createdAt |
| `sitepages` | slug, title, content | slug **unique** |
| `contactmessages` | name, email, topic, message, organization, handled | — |
| `auditlogs` | action, actorId, actorRole, targetType, targetId, meta | createdAt, targetType+targetId+createdAt, actorId+createdAt |
| `authotps` | email, codeHash, purpose, expiresAt, attempts | email+purpose, TTL expiresAt |
| `emailchallenges` | tokenHash, email, codeHash, attempts, sendCount, codeExpiresAt, resendAvailableAt, expiresAt, name, passwordHash, googleSubject, userId | tokenHash |
| `ssotokens` | tokenHash, userId, appId, expiresAt, usedAt, userAgent | TTL |

### AI (billing & asisten)

| Koleksi | Field kunci |
|---|---|
| `aiorders` | userId, productId, orderId (**unique**), grossAmount, status, fulfillmentPending + lease, productLabel/Kind/Amount, snapToken, webhookPayload, settledAt |
| `aicreditledgers` | userId, delta, reason, orderId, note |
| `aipricingsettings` | key='default', currency, inputPer1M/outputPer1M/cachePer1M, topupProducts, minTopupAmount, subscriptionPlans, taxPercent |
| `aisubscriptions` | userId, plan, status, startedAt, expiresAt, appliedOrderIds |
| `aiusagedailies` | userId, date (**unique** pasangan), userMessages, tokensUsed, input/output/cacheTokens, costUsed |
| `aisessions` | userId, tool, title, messages[] (list lean tanpa messages penuh) |

### ER ringkas (inti)

```mermaid
erDiagram
  USER ||--o{ COURSE : "mentor miliki"
  USER ||--o{ ENROLLMENT : "siswa ikut"
  CATEGORY ||--o{ COURSE : ""
  COURSE ||--o{ SECTION : ""
  SECTION ||--o{ SUBSECTION : ""
  SECTION ||--o{ LECTURE : ""
  SUBSECTION ||--o{ LECTURE : ""
  COURSE ||--o{ ENROLLMENT : ""
  ENROLLMENT ||--o{ LECTUREPROGRESS : ""
  ENROLLMENT ||--o{ QUIZATTEMPT : ""
  COURSE ||--o{ TRANSACTION : ""
  USER ||--o{ TRANSACTION : ""
  TRANSACTION ||--o{ EARNINGSLEDGER : ""
  TRANSACTION ||--|| INVOICE : ""
  COURSE ||--o{ CERTIFICATE : ""
  USER ||--o{ CERTIFICATE : ""
  COURSE ||--o{ RATING : ""
  COURSE ||--o{ ASSIGNMENT : ""
  ASSIGNMENT ||--o{ ASSIGNMENTSUBMISSION : ""
  COURSE ||--o{ DISCUSSIONTHREAD : ""
  COUPON }o--o{ COURSE : "courseIds"
```

## 6. Rute frontend

| Rute | Halaman | Akses |
|---|---|---|
| `/` | Landing (featured, FAQ dari HelpDesk) | publik |
| `/courses`, `/courses/:slug` | Catalog, CourseDetail (+pratinjau materi) | publik |
| `/artikel`, `/artikel/:slug` | Blog, BlogPost | publik |
| `/bootcamp`, `/web-rme`, `/tentang-kami`, `/privasi`, `/ketentuan`, `/hubungi-kami` | halaman publik | publik |
| `/verifikasi` | Verify (cek kode sertifikat) | publik |
| `/login`, `/register` | Auth (tab login/daftar/OTP/lupa) | guest |
| `/belajar`, `/belajar/:courseId` | Belajar (tab kursus/transaksi/sertifikat), Learn | student |
| `/mentor` | Mentor (dashboard: kursus, peserta, tanya-jawab, ulasan, pendapatan) | mentor |
| `/mentor/kursus`, `/mentor/courses/:courseId` | daftar + editor kursus | mentor |
| `/mentor/peserta`, `/mentor/tanya-jawab`, `/mentor/ulasan`, `/mentor/kupon` | panel mentor | mentor |
| `/admin/*` (+ `/admin/artikel/baru`, `/admin/artikel/:id`) | Admin (dashboard, konten, pengguna, review, keuangan, sistem) | admin |
| `/payment/finish` | PaymentFinish (sinkronisasi on-demand) | token |
| `/profil` | → redirect `/belajar` | — |

Guard rute via state auth (`auth-store` + intersepsi 401→refresh→redirect `/login?next=`).

## 7. Variabel lingkungan

| Grup | Variabel (default dev) |
|---|---|
| Core | `NODE_ENV`, `API_PORT=3000`, `MONGO_URI=mongodb://127.0.0.1:27017`, `MONGO_DB=lms`, `APP_URL`, `CORS_ORIGIN` |
| Auth/keamanan | `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_TTL=15m`, `GOOGLE_CLIENT_ID/SECRET`, `THROTTLE_AUTH_LIMIT=30`, `THROTTLE_LOGIN_LIMIT=5`, `THROTTLE_CONTACT_LIMIT` (per menit) |
| Payments | `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`, `MIDTRANS_IS_SANDBOX`, `PAYMENTS_MOCK`, `PAYMENTS_APP_URL`, `PAYMENTS_EXPIRY_HOURS=24`, `PLATFORM_FEE_PERCENT=10` |
| Media/MinIO | `S3_ENDPOINT=:9000`, `S3_PUBLIC_ENDPOINT`, `S3_REGION`, `S3_BUCKET=lms-media`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_FORCE_PATH_STYLE`, `UPLOAD_URL_TTL_SEC`, `PLAYBACK_URL_TTL_SEC` |
| Pencarian | `ES_NODE=:9200`, `ES_INDEX_COURSES=lms-courses`, `ES_SYNC_INTERVAL_MS` |
| Topologi cluster | `ES_SHARDS=1`, `ES_REPLICAS=0` (node tunggal; multi-node: nyalakan node ke-2 + `ES_REPLICAS=1`), `ES_REFRESH_INTERVAL=1s` — index baru mengikuti env saat reindex, tanpa ubah kode. Mongo serupa: `MONGO_URI` (tambah node replica set = ubah URI saja) |
| Redis | `REDIS_URL=:6379`, `REDIS_PREFIX=lms` |
| Email | `SMTP_HOST=:1025`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER/PASS`, `MAIL_FROM`, `MAILPIT_URL=:8025`, `CONTACT_EMAIL_TO` |
| AI | `AI_APP_URL`, `AI_FREE_DAILY_MESSAGES`, `AI_MAX_MESSAGES_PER_SESSION`, `AI_PRO_MONTHLY_PRICE`, `AI_PRO_YEARLY_PRICE`, `AI_TOKEN_PACKS_JSON` |
| Uji | `THROTTLE_*` dinaikkan otomatis oleh `scripts/start-test-api.mjs` (1000) |

## 8. Pola & konvensi kode

- **Validasi**: semua input Zod via `ZBody/ZQuery/ZParam`; output lewat presenter `toXxxDto` — dokumen Mongo mentah tidak pernah dikirim.
- **Lean read**: `.lean()` + `.select()`/negasi pada jalur baca; tipe `ReadDocument<T>`; `.save()` butuh dokumen hydrated; lean tidak punya virtual `id` → `String(doc._id)`.
- **Anti N+1**: nama/judul lintas koleksi memakai batch `findByIds`, bukan per-baris.
- **Antrean & idempotensi**: pekerjaan latar (email invoice, render sertifikat, fulfillment) pakai lease Mongo (`leaseUntil` + retry + pindai macet saat boot) — aman multi-instance.
- **Timeout keluar**: ES 5s (`maxRetries` dibatasi), Midtrans `AbortSignal.timeout(5000)`, SMTP 15/30s.
- **Cache & throttle**: Redis TTL 1-5 menit untuk katalog/kategori; throttle Lua atomik (gagal Redis → fallback memori di dev, 503 di produksi).
- **Bahasa**: pesan error & email user-facing berbahasa Indonesia.
- **Keamanan**: helmet, sanitasi HTML artikel (sanitize-html whitelist), mask email publik, audit log aksi admin.

## 9. Operasional

- **Test**: unit `node --test test/unit` (9) · API Playwright `npm -w apps/api run test` (68, alur emas, DB/index terpisah) · UI Playwright `npm -w apps/web run e2e` (55; `PLAYWRIGHT_HEADLESS=true` untuk CI). Launcher API uji `scripts/start-test-api.mjs` menaikkan throttle agar tidak 429.
- **Backup**: `scripts/backup-mongo.mjs` + `setup-es-snapshots.mjs` → MinIO bucket `lms-backups` (prefix `mongo/`, `elasticsearch/`); jadwal Windows: harian 02:00 (`backup-daily.ps1`, `register-backup-task.ps1`), restore drill Minggu 03:00 (`restore-es-drill.mjs`).
- **Deploy**: `infra/Dockerfile` (heap 512 MB) + `compose.production.yml` + `Caddyfile` (TLS/HSTS/CSP). Panduan: `infra/README.md`.
- **Observability**: OTel backend (sampling 15% prod) + Faro frontend → Grafana Cloud; dashboard `lms-api`/`lms-web` + 3 alert (error 5xx>2%, p95>1s, disk<10%) sebagai artefak repo; impor: `GRAFANA_URL=… GRAFANA_TOKEN=… node scripts/import-grafana.mjs`.
- **Maintenance**: `lms-maintenance.mjs` (bersih-bersih), `load-smoke.mjs` (uji beban ringan), `verify-catalog-ui.mjs`, `seed-optimization-tests.mjs`.

## 10. Pemicu skala

| Pemicu | Item yang dibuka kembali |
|---|---|
| kursus terbit > ~50 | ES Tier 4: autocomplete, kursus serupa, index artikel/diskusi |
| mentor puluhan+ | payout otomatis (provider disbursement; struktur `payoutrequests` siap) |
| keluhan koneksi siswa nyata | PWA/offline lembar belajar |
| jutaan dokumen / uptime ketat | multi-node ES + shard tuning |
| kuota Grafana Cloud terbatas | migrasi self-hosted (ganti `OTEL_EXPORTER_OTLP_ENDPOINT` + `VITE_FARO_URL`) |
