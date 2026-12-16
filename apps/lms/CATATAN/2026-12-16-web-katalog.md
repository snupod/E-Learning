# Web katalog + pencarian (Inertia) — 2026-12-16

Handler halaman Inertia gelombang katalog/pencarian + port halaman lama.
Backend di `handlers/halaman.rs` tiap modul (+1 baris `pub mod halaman;`),
**belum didaftarkan** ke `src/routes/*.rs` (tugas integrator). Sumber lama
`apps/web` hanya dibaca.

## File dibuat

Backend:
- `src/modules/pencarian/handlers/halaman.rs` — `GET /courses` saja.
  Alasan: katalog (urutan DAFTAR 3) dilarang mengimpor pencarian (9);
  pencarian adalah pemilik `cari_kursus`, jadi daftar kursus publik
  miliknya. Kategori untuk saringan diambil lewat actions publik katalog.
- `src/modules/katalog/handlers/halaman.rs` — semua halaman katalog lain
  (publik detail/artikel/bootcamp, mentor, admin) + form POST/PATCH/
  PUT/DELETE yang memanggil actions katalog lalu redirect.
- `tests/katalog_web.rs` — 3 feature test (lihat Verifikasi).

Frontend (komponen Inertia, resolver `Public/...` dst.):
- `resources/js/pages/Public/Catalog.tsx` (dari pencarian), `CourseDetail.tsx`,
  `Blog.tsx`, `BlogPost.tsx`, `Bootcamp.tsx`
- `resources/js/pages/Mentor/Dashboard.tsx`, `Kursus.tsx`, `KursusBuilder.tsx`,
  `Kupon.tsx`
- `resources/js/pages/Admin/KursusModerasi.tsx`, `Kategori.tsx`, `Artikel.tsx`,
  `ArtikelEditor.tsx` (editor tiptap lokal di berkas ini)
- `resources/js/components/ui/textarea.tsx`, `select.tsx` — port native dari
  `apps/web/src/components/ui/inputs.tsx` (Select Radix lama tidak dipakai;
  tanpa dependensi baru).
- `package.json`/`package-lock.json`: hanya `@tiptap/react`,
  `@tiptap/starter-kit`, `@tiptap/extension-image` (npm menulis `^3.35.2`
  dari permintaan `^3.35.0`; masih baris ^3.35 seperti apps/web).

## Rute halaman (GET, Inertia) + form

Pencarian `routes_halaman`:
- `GET /courses` → `Public/Catalog`
  props: `courses` (items `KartuHasil`), `total`, `page`, `limit`, `source`,
  `facets {categories, free}`, `filters`, `categories`.

Katalog `routes_halaman` publik:
- `GET /courses/{slug}` → `Public/CourseDetail`
  props: `course`, `curriculum`, `ulasan` (kosong — lihat Keputusan), `slug`.
- `GET /artikel` → `Public/Blog` (`articles`, `total`)
- `GET /artikel/{slug}` → `Public/BlogPost` (`article`)
- `GET /bootcamp` → `Public/Bootcamp` (statis)

Katalog mentor (grup `Authenticate`, handler cek peran Mentor|Admin):
- `GET /mentor` → `Mentor/Dashboard` (`stats`, `courses`)
- `GET /mentor/kursus` → `Mentor/Kursus` (`courses`, `total`, `categories`, `filters`)
- `GET /mentor/courses/{courseId}` → `Mentor/KursusBuilder`
  (`course` + template sertifikat, `curriculum`, `quizzes`, `completeness`,
  `messages`, `categories`)
- `GET /mentor/kupon` → `Mentor/Kupon` (`coupons`, `total`, `courses`)

Katalog admin (grup `Authenticate`, handler cek peran Admin):
- `GET /admin/kursus` → `Admin/KursusModerasi` (`courses`, `total`, `filters`)
- `GET /admin/kategori` → `Admin/Kategori` (`categories`)
- `GET /admin/artikel` → `Admin/Artikel`
- `GET /admin/artikel/baru` → `Admin/ArtikelEditor` (`article: null`)
- `GET /admin/artikel/{id}` → `Admin/ArtikelEditor` (`article`)

Form (semua redirect + flash sesi `success`; galat actions → redirect
kembali dengan flash `error` terbaca — pola pesan banner AppLayout;
validasi `Valid<T>` oleh framework):
- Mentor kursus: `POST /mentor/courses`, `PATCH|DELETE /mentor/courses/{courseId}`,
  `POST .../submit|unpublish|archive|unarchive|duplicate`,
  `PUT|DELETE .../certificate-template`, `PATCH .../messages`
- Mentor kurikulum: `POST /mentor/courses/{courseId}/sections`,
  `PATCH|DELETE /mentor/courses/sections/{sectionId}`,
  `POST /mentor/courses/sections/{sectionId}/subsections`,
  `PATCH|DELETE /mentor/courses/subsections/{subsectionId}`,
  `POST /mentor/courses/sections/{sectionId}/lectures`,
  `PATCH|DELETE /mentor/courses/lectures/{lectureId}`,
  `POST /mentor/courses/lectures/{lectureId}/quiz`
- Mentor kupon: `POST /mentor/kupon`, `PATCH|DELETE /mentor/kupon/{couponId}`
- Admin kursus: `POST /admin/kursus/{courseId}/approve|reject|featured`
- Admin kategori: `POST /admin/kategori`, `PATCH|DELETE /admin/kategori/{categoryId}`
- Admin artikel: `POST /admin/artikel`, `PATCH|DELETE /admin/artikel/{id}`
  (store redirect ke editor artikel baru)

Form frontend memakai kunci snake_case struct input Rust yang ada
(`category_id`, `discount_type`, `valid_until` RFC3339, `type` untuk
lecture/quiz) lewat `useForm`/`router` Inertia — tanpa axios/zustand/
react-query. Guard peran UI hanya membaca `auth.user.role` shared props;
penegakan tetap server.

## Keputusan

- **Slot ulasan**: `GET /courses/{slug}` mengirim `ulasan: []`. Katalog
  tidak boleh mengimpor sosial (modul lebih lanjut, DAFTAR). Integrator/
  gelombang sosial wajib menyambungnya (lihat Kebutuhan).
- **Nama komponen** mengikuti direktori tugas: `Public/*`, `Mentor/*`,
  `Admin/*` (bukan nama lama Blog/BlogPost/MentorCourseEdit).
- **Redirect galat**: actions katalog mengembalikan `Result<_, Galat>`
  (bukan `HasilProses` kernel modul lain); galat diterjemahkan handler
  menjadi `Redirect::back().with("error", pesan)` agar banner shared
  `flash.error` menampilkannya, bukan halaman error 422.
- **Pelaku peran**: `Pelaku.admin` diisi dari `user.role == Admin` di
  handler halaman (pola `pelaku_admin` lama), bukan selalu false —
  peran kini ada di model identitas. Handler API lama tidak diubah.
- **Detail kursus**: enroll/beli, progres, galeri media, dan modal
  pratinjau lecture tidak diport (milik belajar/pembayaran/media/API).
  CTA: tamu → `/login`, pengguna masuk → `/belajar/{id}`.
  `mentorName` selalu `"Mentor"` (fallback katalog, kontrak nama belum ada).
- **Dashboard mentor**: `completionRate` + `unansweredQuestions` = `null`
  (belajar/sosial); ekspor CSV pendapatan tidak diport di sini.
- **Editor artikel**: RichEditor dipadatkan di `ArtikelEditor.tsx`;
  tanpa link/underline (dependensi tidak diizinkan), gambar lewat URL
  (presign unggah milik media), sampul lewat URL teks.
- **Konten artikel HTML** dirender apa adanya di `BlogPost`/pratinjau
  editor. Sanitasi HTML belum diputuskan (lihat catatan katalog) —
  risiko XSS untuk konten admin; perlu keputusan integrator.
- **Sidebar dashboard** lama tidak diport (di luar wilayah); halaman
  mentor/admin memakai bilah tautan lokal dalam AppLayout default.

## Verifikasi (di `apps/lms`)

- `cargo check --all-targets` — hijau (exit 0).
- `cargo clippy --all-targets -- -D warnings` — hijau (exit 0).
- `cargo test --test katalog` — 36 passed, 5 ignored.
- `cargo test --test katalog_web` — 3 passed:
  `GET /courses` render props `Public/Catalog` (total 1, item cocok),
  `GET /courses/{slug}` render `Public/CourseDetail` (`ulasan` count 0),
  `POST /mentor/kupon` (mentor) redirect `/mentor/kupon` + baris kupon.
  Test memaksa fallback SQL via pemutus cache (`pencarian:pemutus` terbuka)
  karena ES lokal hidup tetapi indeksnya kosong.
- `cargo test --test batas_modul` — 12 passed.
- `npm run types:check` — hijau.
- `vp check --fix` pada 15 berkas frontend saya — bersih.
- `npm run build` TIDAK dijalankan (tugas integrator).

## Kebutuhan integrator

1. **Registrasi rute** di grup `web` (`src/routes/web.rs`), urutan aman:
   `pencarian::handlers::halaman::routes_halaman` + katalog
   `routes_halaman`. Di dalam katalog, `/admin/artikel/baru` sudah
   sebelum `/admin/artikel/{id}`; jangan ada pendaftaran ganda
   `/courses` (hanya pencarian).
2. **Test `katalog_web`**: saat ini memasang rute sendiri lewat
   `with_routing` kustom (termasuk `identitas::handlers::halaman`)
   karena rute katalog/pencarian belum terdaftar di web.rs. Setelah
   butir 1 beres, **hapus closure `with_routing` kustom** di
   `tests/katalog_web.rs` (pakai app default) — jika tidak, rute
   terdaftar dua kali dan validasi rute gagal.
3. **Slot ulasan sosial**: sambungkan `ulasan` di detail kursus dari
   modul sosial di lapisan registrasi/handler integrator (katalog
   sendiri dilarang mengimpornya); frontend `CourseDetail` sudah
   menampilkan hitungan/daftar kosong secara kondisional seadanya —
   bentuk item ulasan perlu disepakati saat disambung.
4. Lanjutan lama katalog yang masih terbuka dan terlihat di halaman:
   nama mentor asli (kontrak identitas), `thumbnailUrl` presign (media),
   pratinjau lecture (API/media), alur enroll/beli (belajar/pembayaran),
   sanitasi HTML artikel, rute pratinjau artikel draft untuk admin
   (tautan "Pratinjau" di daftar artikel saat ini menuju halaman publik
   dan akan 404 untuk draft).
5. `npm run build` + smoke manual semua rute di atas setelah registrasi.

## Terblokir

Tidak ada blocker terbuka dari sisi gelombang ini. Catatan: selama
pekerjaan, berkas agen paralel sempat membuat `cargo check`/tsc merah
sesaat; verifikasi akhir di atas dijalankan setelah hijau kembali.
