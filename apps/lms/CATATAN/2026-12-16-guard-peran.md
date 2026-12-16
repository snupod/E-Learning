# Guard peran mentor/admin seragam — 2026-12-16

Status: selesai dan terverifikasi (test penuh, clippy, fmt hijau — lihat Verifikasi).
Menindaklanjuti sisa di `2026-12-16-integrasi-batch1.md` butir "Guard peran halus
belum ditegakkan" dan temuan Pelaku di `2026-12-16-web-katalog.md`.

## Keputusan desain

- **Satu middleware berparameter** mengikuti pola docs `middleware.md`
  ("Middleware parameters"): `require_role(PeranMinimum::Mentor)` menerima
  mentor+admin, `require_role(PeranMinimum::Admin)` hanya admin. Bukan dua
  fungsi terpisah — parameter enum `PeranMinimum` di `src/http/middleware/peran.rs`
  adalah cara idiomatis framework (padanan `ensure_role(Role::Admin)` di docs).
- **Berkas bernama `peran.rs`, bukan `require_role.rs`**: nama modul
  `require_role` bertabrakan namespace dengan fungsi middleware hasil macro
  saat re-export di `mod.rs` (error E0255). Fungsi publik tetap `require_role`.
- **`Authenticate` selalu mendahului**: tuple `(Authenticate, require_role(...))`
  untuk grup khusus, atau grup `require_role` bersarang di dalam grup
  `Authenticate` yang ada. Tamu tidak pernah mencapai guard peran: API JSON
  → 401, web → redirect halaman masuk (dibuktikan test).
- **`src/app.rs` tidak diubah**: middleware yang ditempel per rute/grup tidak
  butuh registrasi grup global (docs "Assigning middleware to routes"); ia
  bukan middleware grup `web`/`api` global.
- Middleware = garis pertama; cek handler/actions/policy lama tetap sebagai
  garis kedua dan tidak satu pun dilonggarkan atau dihapus.

## Hasil audit (sebelum perubahan)

Semua rute mentor/admin semula hanya `Authenticate`. Cek peran yang ada
tidak seragam: sebagian di handler, sebagian di actions, sebagian tidak ada.

### API (grup api, awalan `/api`; identitas di grup web tanpa awalan `/api`)

| Endpoint | Guard kini | Cek peran kini | Minimum baru |
|---|---|---|---|
| `GET\|POST /users`, `GET /users/export`, `PATCH /users/{id}` | Authenticate | handler `pastikan_admin` (semua); PATCH juga `UserPolicy::manage` | Admin |
| `GET /api/admin/pages`, `PATCH /api/admin/pages/{slug}` | Authenticate | tidak ada (PATCH hanya mencatat `actor_role` audit) | Admin |
| `GET /api/admin/audit-logs` | Authenticate | tidak ada (`_aktor` diabaikan) | Admin |
| `GET\|POST /api/mentor/courses`, `GET\|PATCH\|DELETE /api/mentor/courses/{course}`, certificate-template, completeness, messages, submit/unpublish/archive/unarchive/duplicate | Authenticate | actions `pastikan_milik`/`ambil_milik` (pemilik \|\| `pelaku.admin`); Pelaku **dipaksa `admin=false`** di handler | Mentor\|Admin |
| sections/subsections/lectures/quiz mentor (`/api/mentor/courses/...`) | Authenticate | actions kepemilikan kurikulum (`pelaku.admin` hasil paksa di atas) | Mentor\|Admin |
| `GET\|POST /api/mentor/coupons`, `PATCH\|DELETE /api/mentor/coupons/{coupon}` | Authenticate | actions ubah/hapus kupon cek pemilik \|\| `pelaku.admin` (paksa false) | Mentor\|Admin |
| `POST\|PATCH\|DELETE /api/admin/categories[/{category}]`, `GET /api/admin/courses`, `GET\|POST /api/admin/articles...`, `PATCH\|DELETE /api/admin/articles/{article}` | Authenticate | **tidak ada** (handler tanpa pelaku) | Admin |
| `POST /api/admin/courses/{course}/approve\|reject\|featured` | Authenticate | **tidak ada** (`_user` diabaikan) | Admin |
| `GET\|POST /api/admin/coupons`, `PATCH\|DELETE /api/admin/coupons/{coupon}` | Authenticate | hanya `pelaku_admin` **paksa `admin=true`** | Admin |
| `GET /api/enrollments/mentor/participants` | Authenticate (grup campur siswa) | actions tersaring course milik pelaku; tanpa deny peran eksplisit | Mentor\|Admin |
| `GET\|POST /api/mentor/courses/{course}/assignments`, `PATCH\|DELETE /api/mentor/assignments/{assignment}`, submissions + grade | Authenticate campur | actions `pastikan_manager` (pemilik \|\| admin) | Mentor\|Admin |
| `GET .../quiz-grading`, `GET .../quiz-stats`, `POST .../quiz-grading/{attempt}/grade` | Authenticate campur | actions `pastikan_manager`/`pastikan_pembaca` | Mentor\|Admin |
| `POST /api/admin/enrollments/grant`, `GET /api/certificates/admin/all` | Authenticate campur | actions cek `pelaku.admin` (sudah diturunkan dari peran) | Admin |
| `GET /api/discussions/mentor/unanswered`, `.../unanswered-count` | Authenticate campur | actions deny eksplisit "Khusus mentor atau admin" | Mentor\|Admin |
| `GET /api/reviews/mentor` | Authenticate campur | actions deny eksplisit + saring course milik | Mentor\|Admin |
| `POST /api/reviews/{review}/reply` | Authenticate campur | actions `balas_ulasan`: admin \|\| pemilik course | Mentor\|Admin |
| `POST /api/mentor/courses/{course}/announcements` | Authenticate campur | actions `pastikan_pemilik_pengumuman`: admin \|\| pemilik | Mentor\|Admin |
| `GET /api/mentor/courses/{course}/announcements` | Authenticate campur | actions `daftar_pengumuman` mengizinkan **peserta terdaftar juga** (identik jalur siswa) → **tidak diguard mentor** (keputusan, di bawah) | Terautentikasi (tetap) |
| `GET /api/payments/mentor/earnings.csv` | Authenticate campur | handler cek `pelaku.mentor` | Mentor\|Admin |
| `GET /api/admin/payments` | Authenticate campur | actions `pastikan_admin` | Admin |
| `POST\|GET /api/admin/payouts`, `GET /api/admin/payouts/export`, `POST /api/admin/payouts/{id}/pay`, `.../reject` | Authenticate campur | actions `pastikan_admin` (kelimanya) | Admin |
| `GET\|PUT /api/ai/billing/pricing` | Authenticate (grup billing) | actions `ambil_harga`/`ubah_harga` cek peran == admin (keduanya) | Admin |
| `POST /api/admin/search/reindex` | Authenticate | handler cek `Role::Admin` | Admin |

### Halaman web (Inertia, `routes_halaman`)

| Endpoint | Guard kini | Cek peran kini | Minimum baru |
|---|---|---|---|
| `GET /admin/pengguna`, `GET /admin/pengguna/export`, `POST /admin/pengguna`, `PATCH /admin/pengguna/{id}` | Authenticate | handler `pastikan_admin` (keempatnya) | Admin |
| `GET /admin/audit-logs` | Authenticate | handler cek `Role::Admin` (abort 403) | Admin |
| Mentor katalog: `GET /mentor`, `/mentor/kursus`, builder `/mentor/courses/{courseId}` + semua mutasi (courses/sections/subsections/lectures/quiz/certificate-template/messages/transisi) + kupon (`/mentor/kupon...`) | Authenticate | handler `mentor_saja` di semua handler mentor; `pelaku_peran` sudah diturunkan dari peran | Mentor\|Admin |
| Admin katalog: `/admin/kursus...`, `/admin/kategori...`, `/admin/artikel...` | Authenticate | handler `admin_saja` | Admin |
| `GET /mentor/peserta` | Authenticate (grup campur siswa) | tidak ada di handler (actions tersaring; galat pun dirender halaman kosong 200) | Mentor\|Admin |
| `GET /mentor/tanya-jawab`, `POST .../{thread}/balasan`, `GET /mentor/ulasan`, `POST /mentor/ulasan/{id}/balas` | Authenticate | tidak ada di handler; actions deny/tersaring per mentor | Mentor\|Admin |
| `GET /mentor/pendapatan` | Authenticate campur | handler cek `pelaku.mentor` | Mentor\|Admin |
| `GET /admin/pembayaran`, `GET\|POST /admin/payout`, `POST /admin/payout/{id}/pay`, `.../reject` | Authenticate campur | actions `pastikan_admin` | Admin |

Policies: `UserPolicy::manage` dipakai handler identitas (PATCH pengguna).
`CoursePolicy`/`ArticlePolicy`/`CouponPolicy` ada di model katalog tetapi
**tidak terpanggil handler mana pun** (grep `authorize` di handlers katalog
nihil) — kepemilikan ditegakkan actions. Semua dibiarkan apa adanya.

Tidak berubah (bukan rute mentor/admin): media (presign/playback/complete
untuk semua terautentikasi), sesi+billing AI pengguna, semua rute siswa
belajar/sosial/pembayaran (enroll, progres, forum peserta, ulasan saya,
notifikasi, invoice pemilik), profil identitas, rute publik. Halaman web
AI dan pencarian tidak punya rute mentor/admin.

## Perbaikan Pelaku (butir 4)

- `src/modules/katalog/handlers/mod.rs`: `pelaku()` kini `admin: user.role == Role::Admin`;
  `pelaku_admin()` = `pelaku(user)` (meniru pola belajar). Sebelumnya
  `pelaku` memaksa `false` dan `pelaku_admin` memaksa `true` — siswa/mentor
  yang lolos Authenticate mengantongi hak admin di kupon admin, dan admin
  asli kehilangan flag admin di jalur mentor.
- Audit pola sama di modul lain (grep `admin: true/false`, `Pelaku {`):
  - belajar `handlers/mod.rs` `pelaku_admin` sudah `pelaku(user)` turunan peran — OK.
  - sosial & pembayaran `pelaku()` sudah turunan peran — OK.
  - katalog `handlers/halaman.rs` `pelaku_peran` sudah turunan peran — OK.
  - pembayaran `actions.rs:575` membangun `PelakuBelajar { admin: false, mentor: false }`
    untuk **pemenuhan settlement oleh sistem atas nama pembeli** (`payment.user_id` from
    record pembayaran, bukan sesi) — bukan pemaksaan akses handler; false memang
    benar untuk aktor sistem itu. Tidak diubah.

## Keputusan batas

1. **`GET /api/mentor/courses/{course}/announcements` tidak diguard mentor.**
   Handler `index_mentor` identik `index_student` dan actions-nya secara sah
   mengizinkan peserta terdaftar course. Guard mentor akan mengubah semantik
   sah itu tanpa keuntungan keamanan (data sama dengan jalur siswa). Jalur
   POST pengumuman mentor tetap diguard (actions hanya pemilik/admin).
2. **`POST /api/reviews/{review}/reply` diguard mentor\|admin** mengikuti
   actions `balas_ulasan` (admin || pemilik course); kepemilikan tetap lapis
   kedua di actions.
3. **GET pricing AI ikut `admin_only`** — actions `ambil_harga` sejak semula
   admin-only ("baca juga admin per paritas lama"), jadi memasang guard hanya
   pada PUT akan menyisakan pola tak seragam yang justru hendak dihapus.
4. **`tests/smoke_grup.rs` diubah satu assert** (di luar daftar berkas BOLEH
   tugas ini, deviasi sadar): `GET /api/mentor/courses` kini `assert_forbidden`
   untuk siswa — smoke itu membuktikan cookie dikenali; 403 peran (bukan 401
   sesi) tetap membuktikan hal yang sama. Tanpa perubahan ini suite tidak hijau.
5. `TUGAS.md` tidak diperbarui (di luar batas BOLEH tugas ini); integrator
   menandai prosesnya.

## Perubahan per berkas

- `src/http/middleware/peran.rs` (baru): `PeranMinimum::{Mentor,Admin}` + `#[middleware] require_role(Auth<User>, request, next, peran)` → abort 403 bila peran di bawah minimum.
- `src/http/middleware/mod.rs`: deklarasi + re-export `PeranMinimum`, `require_role`.
- `src/modules/identitas/routes.rs`: grup admin bersarang `require_role(Admin)` untuk `/users` admin.
- `src/modules/identitas/handlers/halaman.rs`: grup bersarang admin untuk `/admin/pengguna*`.
- `src/modules/pengaturan/routes.rs`: grup `/admin` → tuple `(Authenticate, require_role(Admin))`.
- `src/modules/pengaturan/handlers/halaman.rs`: grup audit web → tuple admin.
- `src/modules/katalog/routes.rs`: grup mentor → tuple Mentor, grup admin → tuple Admin.
- `src/modules/katalog/handlers/halaman.rs`: grup mentor/admin → tuple Mentor/Admin.
- `src/modules/katalog/handlers/mod.rs`: Pelaku diturunkan dari `user.role` (di atas).
- `src/modules/belajar/routes.rs`: peserta per-rute Mentor; blok tugas+grading grup bersarang Mentor; grant+sertifikat admin grup bersarang Admin.
- `src/modules/belajar/handlers/halaman.rs`: `/mentor/peserta` per-rute Mentor.
- `src/modules/sosial/routes.rs`: per-rute Mentor pada unanswered×2, reviews/mentor, reply ulasan, POST pengumuman mentor.
- `src/modules/sosial/handlers/halaman.rs`: seluruh grup mentor → tuple Mentor.
- `src/modules/pembayaran/routes.rs`: earnings.csv per-rute Mentor; admin payments per-rute Admin; blok payouts grup bersarang Admin.
- `src/modules/pembayaran/handlers/halaman.rs`: pendapatan per-rute Mentor; grup admin bersarang untuk pembayaran/payout web.
- `src/modules/ai/routes.rs`: GET+PUT pricing per-rute Admin.
- `src/modules/pencarian/routes.rs`: grup reindex → tuple Admin.
- `tests/guard_peran.rs` (baru): 5 feature test matriks peran + Pelaku (di bawah).
- `tests/smoke_grup.rs`: satu assert (deviasi butir 4 di atas).
- `CATATAN/2026-12-16-guard-peran.md`: catatan ini.

Tidak disentuh: `src/app.rs`, `domain/`, `actions/` (selain Pelaku handler),
`models/` & semua policy, migrasi, modul media, halaman ai/pencarian.

## Hasil test matriks peran (`tests/guard_peran.rs`, login cookie nyata)

| Peran | Endpoint admin representatif | Endpoint mentor representatif | Tamu |
|---|---|---|---|
| siswa | 403: `GET /admin/pengguna`, `GET /users`, `GET /api/admin/courses`, `GET /api/admin/pages`, `GET /api/admin/payments`, `GET /api/ai/billing/pricing`, `POST /api/admin/search/reindex`, `POST /api/admin/coupons` | 403: `GET /mentor/peserta`, `GET /api/mentor/courses` | — |
| mentor | 403: `/admin/pengguna`, `/users`, `/api/admin/courses`, `/api/ai/billing/pricing`, `POST /api/admin/coupons` | 200 (lolos guard): `/api/mentor/courses`, `/mentor/peserta`, `/api/payments/mentor/earnings.csv`, `/api/discussions/mentor/unanswered-count`, `/api/enrollments/mentor/participants` | — |
| admin | 200: `/admin/pengguna`, `/users`, `/api/admin/courses`, `/api/admin/pages`, `/api/admin/payments`, `/api/ai/billing/pricing`, `/admin/audit-logs`; `POST /api/admin/coupons` 200 + baris DB | 200: `/api/mentor/courses` | — |
| tamu | `GET /api/admin/courses` (JSON) → 401 | `GET /api/mentor/courses` (JSON) → 401; `GET /admin/pengguna` (web) → redirect login | — |

Test Pelaku `pelaku_kupon_turun_dari_peran_asli_bukan_paksa`: pemilik mentor
PATCH kuponnya 200; mentor lain PATCH → 403 (actions, lapis kedua); **admin
lewat rute mentor PATCH kupon mentor lain → 200** dan nilai tersimpan 40 —
hanya mungkin bila `pelaku.admin` diturunkan dari peran asli (sebelumnya
handler jalur mentor memaksa false → 403).

## Verifikasi (di `apps/lms`)

- `cargo test --test guard_peran`: 5 passed.
- `cargo test` (penuh): **386 passed, 0 failed, 8 ignored** (exit 0). Percobaan
  pertama gagal link `link.exe` 1104 sesaat; ulangan langsung hijau penuh —
  artefak linker concurrent, bukan kegagalan test/kode.
- `cargo clippy --all-targets -- -D warnings`: hijau (exit 0).
- `cargo fmt --check`: hijau (exit 0).

## Sisa

- **Kepemilikan per-record tetap lapis kedua** di actions/handler sesuai
  rancangan: `pastikan_milik`/`pastikan_manager`/`pastikan_pembaca`
  (katalog/belajar), `balas_ulasan` & pengumuman (sosial), hapus ulasan
  penulis-saja, invoice pemilik/admin, akses forum peserta, `UserPolicy`.
  Guard peran hanya menegakkan peran minimum per rute.
- `CoursePolicy` dkk. masih tidak terpanggil handler — menyambungkannya ke
  handler adalah pekerjaan terpisah di luar batas tugas ini (dan bukan
  pelonggaran: actions sudah menegakkan kepemilikan yang sama).
- Rute terautentikasi non-mentor/admin (media presign untuk semua siswa,
  `sync-order`/`dev-settle` pembayaran, checkout AI) tetap hanya
  `Authenticate` sesuai daftar tugas; audit lanjutan di luar cakupan ini
  bila dikehendaki.
- `POST /api/admin/search/reindex` sebagai admin tidak dites panggilan
  suksesnya di sini (menghindari dependensi indeks ES hidup); guard-nya
  terbukti dari penolakan 403 siswa dan pola tuple yang sama dengan grup
  admin lain yang dites 200.
