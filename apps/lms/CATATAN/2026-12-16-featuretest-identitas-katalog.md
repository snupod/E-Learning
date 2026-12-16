# Catatan — HTTP feature test identitas + katalog (16 Des 2026)

Status: Selesai untuk lingkup tugas ini (test baru hijau; tidak ada perubahan
kode modul). Tanpa menyentuh rute bersama, migrasi, dependensi, atau test lama.

## Berkas baru

- `tests/identitas_http.rs` — 9 test HTTP JSON modul identitas.
- `tests/katalog_http.rs` — 6 test HTTP JSON modul katalog.
- Catatan ini.

Pola mengikuti `tests/smoke_grup.rs` / `smoke_batch3.rs` / `tests/*_web.rs`:
login sesi nyata lewat `POST /auth/login`, cookie dibawa dengan
`with_cookies_from` ke grup web maupun grup `/api`; data per test dibuat
segar (factory/model `create!`, id dibaca dari respons/DB, tidak diasumsikan).
Sebelum menulis test dilakukan probe sekali pakai (sudah dihapus) untuk
memastikan bentuk respons nyata: login JSON 200, `GET /auth/me` tanpa sesi
302 di web / 401 dengan `Accept: application/json`, paginator katalog
`{data,total,...}`, 404 slug, 422 validasi JSON.

## Skenario identitas (9)

1. `sukses_identitas_daftar_otp_langsung_lalu_masuk` — `POST /auth/register/send-otp`
   (email difake `mail::fake`, kode 6 digit diambil dari badan email palsu)
   → `POST /auth/register` dengan `otp` → akun terverifikasi + sesi →
   `GET /auth/me` dengan cookie respons daftar → `POST /auth/logout` →
   login ulang kredensial sungguhan; `queue::fake` terikat dan
   `assert_nothing_pushed`.
2. `sukses_identitas_daftar_tanpa_otp_verifikasi_email_challenge` —
   register tanpa OTP mengembalikan `requiresEmailVerification` +
   `challengeId`, belum ada baris `users`; kode salah → 401 dan challenge
   tidak hangus; kode benar via `POST /auth/email/verify` → akun jadi + sesi.
3. `gagal_identitas_daftar_otp_salah_tidak_membuat_akun` — OTP salah →
   422, tidak ada akun.
4. `gagal_identitas_masuk_sandi_salah_401` — login sandi salah → 401
   "Email atau password salah" + `assert_guest`.
5. `gagal_identitas_me_dan_profil_tanpa_sesi_401` — `GET /auth/me` dan
   `PATCH /users/me` tanpa sesi sebagai JSON → 401.
6. `gagal_identitas_daftar_validasi_422` — email/sandi invalid → 422
   dengan error field `email`, `password`.
7. `sukses_identitas_ubah_profil_patch_me` — `PATCH /users/me` (name, bio)
   dengan cookie login → respons + DB + `GET /auth/me` berubah.
8. `sukses_identitas_admin_buat_dan_ubah_user` — admin (factory role
   `Role::Admin`) `POST /users` membuat mentor, lalu `PATCH /users/{id}`
   mengubah peran ke student + `is_active=false`.
9. `gagal_identitas_admin_oleh_nonadmin_403` — student `POST /users` → 403,
   tidak ada akun tercipta.

## Skenario katalog (6)

1. `sukses_katalog_publik_list_filter_search_dan_detail_slug` —
   `GET /api/courses?q=...` (total 1 cocok, 0 tak cocok) dan
   `GET /api/courses/{slug}` published.
2. `alur_katalog_mentor_buat_kurikulum_kuis_submit_admin_approve_tampil_publik`
   — mentor (cookie login nyata): buat kursus (thumbnail terisi) → section →
   lecture video (`video_key`) → lecture quiz → pasang kuis MCQ lengkap →
   `GET .../completeness` `ready=true` → submit `pending_review` →
   publik masih 404 → admin approve → DB `published` → publik tampil
   beserta kurikulum.
3. `sukses_katalog_mentor_buat_kupon_dan_validasi_pakai` — mentor buat
   kupon persen via `POST /api/mentor/coupons` (kode dinormalisasi
   `HEMAT10`, cakupan kursus sendiri); validasi pakai lewat
   `actions::validasi_kupon_untuk_beli` (potongan 10% dari 100.000 =
   10.000) karena tidak ada endpoint HTTP validasi kupon di modul katalog
   (dipakai checkout pembayaran); kupon untuk kursus mentor lain ditolak;
   `tandai_kupon_terpakai` menaikkan `used_count=1`.
4. `sukses_katalog_admin_kategori_crud` — admin `POST/PATCH/DELETE
   /api/admin/categories` (+ slug ikut berubah), tampil/hilang di
   `GET /api/categories`.
5. `sukses_katalog_artikel_draft_tak_tampil_lalu_publish_tampil` — artikel
   draft: detail publik 404 dan list kosong; setelah `PATCH status=published`
   tampil di detail dan list publik.
6. `gagal_katalog_tanpa_sesi_validasi_dan_slug_404` — `GET /api/mentor/courses`
   dan `POST /api/admin/categories` tanpa sesi → 401; slug tak ada → 404;
   buat kursus invalid (judul pendek, kategori tak ada, summary/description
   kosong) → 422 field terkait.

## Bug ditemukan

- **Tidak ada bug kode modul yang ditemukan/perlu diperbaiki.** Seluruh alur
  di atas hijau apa adanya.
- Satu assertion awal test nonadmin mengharapkan teks pesan handler
  "Hanya admin..." pada badan 403; respons nyata `403 {"message":"Forbidden"}`
  (guard peran yang baru dipasang agen paralel mencegat sebelum handler,
  status tetap benar). Assertion disesuaikan ke status 403 saja — ini
  penyesuaian test, bukan perbaikan modul.
- Observasi transient agen paralel selama pengerjaan (bukan file tugas ini,
  sudah pulih sendiri dan run berikutnya hijau): duplikasi `require_role` di
  `src/http/middleware/mod.rs`, lalu `mod uji_driver` tanpa berkas di
  `src/console/mod.rs`.

## Verifikasi

- `cargo test --test identitas_http --test katalog_http` — **15 passed**
  (9 identitas + 6 katalog), 0 failed.
- `cargo clippy --test identitas_http --test katalog_http -- -D warnings` —
  bersih (setelah transient agen paralel di atas pulih).
- `rustfmt --edition 2024 --check` pada kedua berkas test baru — bersih.
- `cargo test` penuh — **hijau seluruh suite** (termasuk kedua berkas baru;
  ignored: `performa_*`, MinIO lokal, dan ES lokal sesuai penanda existing).

## Belum ter-cover

- Identitas: lupa/atur ulang sandi (`password/forgot|reset`), kirim ulang
  kode challenge (jeda 60 dtk), ganti sandi sesi (`PATCH /auth/password`),
  SSO terbit/tukar, Google (masih stub 503 di actions), daftar/export
  pengguna admin (`GET /users`, `/users/export`), login akun nonaktif (403),
  konflik email terdaftar (409), batas throttle.
- Katalog: ubah/hapus kursus mentor, unpublish/archive/unarchive/duplicate,
  reject/featured admin, CRUD subsection dan lecture update/delete,
  pratinjau lecture publik, template sertifikat, pesan kursus,
  list/ubah/hapus kupon via HTTP, duplikat kupon/kategori (409),
  hapus artikel, saringan list publik lain (kategori/gratis/featured/
  difficulty/sort), kepemilikan silang mentor pada endpoint kursus (403/404
  selain cakupan kupon).
