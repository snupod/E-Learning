# Migrasi LMS → Laravel for Rust

## Keputusan (16 Des 2026)

| Hal | Keputusan |
|---|---|
| Scope | Full LMS (API + Web → monolith Inertia, pola seperti proyek Landing) |
| DB | MariaDB (container `Mariadb`, root/root) — MongoDB di-retire setelah konversi data |
| Strategi | Big bang — rewrite sekaligus, switch total saat selesai |
| Aplikasi baru | `apps/lms` (Laravel for Rust 0.3, feature `database-mysql`) |
| Infra tetap | Elasticsearch (search), MinIO (media), Redis (cache/throttle), SMTP Mailpit/Gmail |

Catatan: Laravel for Rust 0.3 tidak punya driver Mongo — ini alasan utama pindah ke MariaDB.
Table bawaan framework (session, cache, queue) ikut di MariaDB.

## Peta Modul (NestJS → Laravel for Rust)

| NestJS module | Target Laravel for Rust |
|---|---|
| auth | `src/http/handlers/` (sessions, registrations, password_resets, email_verifications) + `src/actions/auth/` |
| users | `src/models/user.rs` + handlers `users.rs` |
| categories | `src/models/category.rs` + `handlers/categories.rs` |
| courses (+sections, subsections, lectures, quiz, completeness, duplicate, submit) | `src/models/course.rs`, `section.rs`, `sub_section.rs`, `lecture.rs`, `quiz.rs` + `handlers/courses/`, `handlers/course_submissions/`, `handlers/lecture_quizzes/` |
| enrollments (+progress, grant) | `src/models/enrollment.rs` + `handlers/enrollments.rs` |
| learning (progress, quiz attempt) | `src/actions/learning/` |
| assignments (+submissions, grading) | `src/models/assignment.rs` + `handlers/assignment_submissions/` |
| discussions | `src/models/discussion.rs` + handlers |
| ratings/reviews | `src/models/review.rs` + handlers |
| notes | `src/models/note.rs` + handlers |
| announcements | `src/models/announcement.rs` + handlers |
| coupons | `src/models/coupon.rs` + handlers |
| payments (Midtrans, webhook, dev-settle) | `src/services/midtrans.rs`, `src/actions/billing/`, `handlers/payment_webhooks.rs` |
| invoices (PDF) | `src/actions/invoices/` + pdfkit → `src/services/invoice_pdf.rs` |
| payouts | `src/models/payout.rs` + handlers |
| certificates | `src/models/certificate.rs` + handlers |
| search (ES + fallback) | `src/services/search.rs` (elasticsearch crate; fallback SQL LIKE) |
| media (S3 presign, playback, thumbnail) | `src/services/storage.rs` (feature `s3`, endpoint MinIO) |
| notifications | `src/models/notification.rs` + `src/notifications/` |
| ai-billing, ai-workspace | `src/models/ai_*.rs` + handlers (relay ke AI_*_BASE_URL) |
| articles, pages, contact, audit, health | model + handlers masing-masing |
| telemetry (OTel) | feature `opentelemetry` di `src/app.rs` |

## Model utama (MariaDB)

users, categories, courses, sections, sub_sections, lectures, quizzes,
quiz_attempts, enrollments, lecture_progress, assignments, assignment_submissions,
discussions, discussion_replies, reviews, notes, announcements, articles, pages,
coupons, payments, invoices, payouts, certificates, notifications, audit_logs,
contact_messages, ai_sessions, ai_messages, ai_orders + table framework.

Semua tabel LMS milik schema `lms`; HelpDesk nanti schema terpisah.

## Web (Inertia)

- React 19 komponen LMS dipakai ulang sebagai Inertia pages (`resources/js/Pages/...`).
- Axios + JWT refresh diganti: Inertia Router + auth session (cookie) framework.
- Guard role (siswa/mentor/admin) → middleware + policy.
- Landing tetap proyek terpisah (5175) — tidak dijalankan saat dev LMS.

## Fase big bang

1. Scaffold `apps/lms` — selesai saat scaffold selesai
2. Konfigurasi MariaDB + migrasi skema semua tabel
3. Model + policy + factory
4. Auth (register/OTP email/login/session/role) — parity dengan NestJS auth
5. Modul inti: courses→learning→enrollments→payments
6. Modul sisanya (sesuai peta atas)
7. Port web ke Inertia page per page
8. Script konversi data Mongo → MariaDB (satu script per collection, dry-run dulu)
9. Switch: lms-api/lms-web versi Node dimatikan, `apps/lms` jadi satu-satunya

## Yang sengaja tidak ikut migrasi

- HelpDesk (Next.js) — proyek terpisah, ditangani belakangan
- Landing — sudah Laravel for Rust
- JWT access/refresh token — diganti session auth framework
