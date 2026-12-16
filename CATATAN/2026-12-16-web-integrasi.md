# Web integrasi final (2026-12-16)

Integrasi empat gelombang halaman (fondasi, katalog+pencarian, belajar+sosial,
identitas+pengaturan, pembayaran+ai): registrasi `web.rs` final bersih,
penyederhanaan test assembly, sanitasi DOMPurify, dan sambungan slot ulasan
CourseDetail lewat kontrak kernel. `apps/web`/`apps/api` hanya dibaca.

## 1. `src/routes/web.rs` final

Isi `routes()` ditulis ulang bersih:

- `route.redirect("/", "/courses")` (pola redirect framework, docs
  `routing.md#redirect-routes`) menggantikan rute Welcome scaffold.
  Halaman `Welcome` tetap ada, tak terpakai.
- Handler verifikasi email framework (`/verify-email/{id}/{hash}`) dipertahankan.
- `identitas::routes(route)` dipertahankan (rute JSON sesi `/auth/*`,
  `/users/*` di grup web, dipakai login sesi + test).
- `routes_halaman` dari **kedelapan modul, tepat satu kali**, sebelum fallback 404:
  identitas, pengaturan, katalog, pencarian, belajar, sosial, pembayaran, ai.

Cek duplikat: semua path `routes_halaman` dibandingkan (grep) — `/courses`
hanya dari pencarian, `/admin/pengguna` hanya identitas, `/mentor/*` tersebar
katalog/belajar/sosial/pembayaran tanpa path sama. Bukti mesin:
`laravel route:list` = **277 rute, 0 duplikat method+URI** (termasuk
`ANY / redirect 302 → /courses`).

## 2. Test assembly disederhanakan

- `tests/katalog_web.rs`: closure `with_routing` kustom + `app_katalog_web()`
  dihapus; ketiga test memakai `#[laravel::test]` bawaan (registrasi nyata).
  Test detail diperkuat: satu `Review` sosial dibuat, assert `ulasan` count 1
  + `rating`/`review`/`authorName` (bukti kontrak ulasan, butir 4).
- `tests/pembayaran_web.rs`: `aplikasi_halaman()` (assembly manual +
  `with_env("SESSION_DRIVER","memory")` + pendaftaran identitas sementara)
  dihapus; test menerima `app: Application` dari harness.
- `tests/belajar_web.rs` dan `tests/identitas_web.rs`: sudah tanpa assembly
  manual (hanya mengasumsikan registrasi nyata) — tak diubah.
- `tests/welcome.rs` (scaffold): assert `200` diganti `assert_redirect_to("/courses")`
  — konsekuensi langsung butir 1; tanpa ini `cargo test` penuh merah.
  File ini di luar daftar awal tugas, perubahan minimal dan wajib agar
  verifikasi penuh (butir 5 tugas) hijau.

Hasil: `katalog_web` 3, `pembayaran_web` 2, `belajar_web` 2,
`identitas_web` 3 — **10 passed** tanpa assembly manual.

## 3. Sanitasi HTML (DOMPurify)

Dependensi baru satu-satunya: `dompurify ^3.5.1` (`package.json` + lock;
tipe bawaan paket, tanpa `@types` tambahan). Konfigurasi allowlist yang sama
di tiap situs: tag teks/struktur umum (a, b, blockquote, br, code, div, em,
h1–h6, hr, i, img, li, ol, p, pre, s, small, span, strong, sub, sup, tabel,
u, ul), atribut `href/src/alt/title/colspan/rowspan`, `ALLOW_DATA_ATTR: false`.

Situs yang disanitasi (semua `dangerouslySetInnerHTML` di `pages/`):

| File | Konten |
|---|---|
| `Public/SitePage.tsx` | Menggantikan sanitasi DOMParser lokal agen identitas |
| `Public/BlogPost.tsx` | `article.content` (sebelumnya apa adanya) |
| `Belajar/Learn.tsx` | `tugas.instructions` + `lecture.body` (artikel materi) |
| `Admin/ArtikelEditor.tsx` | Pratinjau live `form.data.content` |

Tampilan lain tidak diubah. `grep dangerouslySetInnerHTML` sesudahnya: kelima
situs semuanya lewat `DOMPurify.sanitize` (SitePage via helper lokalnya).

## 4. Slot ulasan CourseDetail — DISAMBUNGKAN

Sosial sudah mengekspos action publik siap-tampil:
`sosial::actions::daftar_ulasan_kursus(course_id, page, limit)` mengembalikan
item + `author_name` (nama penilai diambil di dalam sosial dari model
identitas — modul lebih dasar, sah arah dependensinya). Karena syarat itu
terpenuhi, kontrak dibuat mengikuti pola `PengirimNotifikasi`:

- `src/kernel/kontrak/penyedia_ulasan.rs` (baru): trait murni
  `PenyediaUlasan::daftar_ulasan_kursus(course_id) -> Vec<UlasanTampil>`
  (rating, review, mentor_reply, author_name, created_at `jiff::Timestamp`).
- `src/adaptor/penyedia_ulasan.rs` (baru): `UlasanSosial` menerjemahkan
  action sosial (halaman 1, limit 20) ke DTO kontrak.
- `src/app.rs`: singleton `#[singleton(as = dyn PenyediaUlasan)]` (satu-satunya
  perubahan app.rs, khusus butir ini).
- `src/kernel/kontrak/mod.rs` + `src/adaptor/mod.rs`: deklarasi modul baru.
- `katalog/handlers/halaman.rs` (perubahan slot minimal, satu-satunya sentuh
  handler modul): DTO `UlasanHalaman` + helper `ulasan_kursus()` yang
  me-`resolve` kontrak (best-effort — kegagalan kontrak = daftar kosong,
  halaman tetap tampil) dan prop `ulasan` kini terisi dari helper itu
  (sebelumnya `Vec::new()`).
- `Public/CourseDetail.tsx`: tipe `ulasan: UlasanKursus[]` dan render daftar
  (penilai, rating, teks, balasan mentor) menggantikan hitungan kosong saja.

Batas modul tetap hijau (`batas_modul` termasuk dalam `cargo test` penuh):
katalog hanya mengimpor kontrak kernel; sosial hanya disentuh adaptor.

## 5. Verifikasi penuh

Di `apps/lms`:

- `cargo test` (semua): **343 passed, 0 failed, 6 ignored** (28 suite).
- `cargo clippy --all-targets -- -D warnings`: hijau (exit 0).
- `cargo fmt --check`: bersih.
- `laravel route:list`: 277 rute, 0 duplikat.
- `npm run types:check`: hijau.
- `npm run build`: hijau — build pertama pipeline web utuh
  (semua chunk halaman + `purify.es` ter-bundle).
- `npm run check` (vp): merah hanya oleh 13 berkas bergeser format
  pra-ada di luar gelombang ini (antara lain `Admin/Pembayaran.tsx`,
  `Ai/Tagihan.tsx`, `Auth/KodeForm.tsx`); berkas yang disentuh sesi ini
  sudah bersih sesudah `vp check --fix` terarah pada 5 berkas sanitasi/
  ulasan. Perbaikan format 8 berkas lain = pekerjaan rumah terpisah,
  tidak disentuh agar diff tetap sempit.

## 6. Smoke manual

Server nyata dijalankan sesaat (`laravel serve --port 8123`, port 8000
dipakai default `.env`; dipilih 8123 agar tak bentrok), lalu dimatikan
(port bebas terkonfirmasi).

- `SESSION_DRIVER=database` (bawaan `.env`): semua rute **500** — SQL sesi
  `... as excluded on duplicate key update ...` ditolak MariaDB lokal
  (sintaks upsert MySQL 8; blocker lingkungan/DB yang sudah dikenal,
  bukan kode web).
- Dengan `SESSION_DRIVER=memory` lewat env proses (tanpa mengubah berkas):
  - `GET /` → **302**, `location: /courses`.
  - `GET /login` → **200**, `data-page` ada.
  - `GET /courses` → **200**, `data-page` ada.
- Identitas komponen (`Auth/Login`, `Public/Catalog`) dibuktikan feature
  test `assert_inertia` pada aplikasi nyata (butir 2) — string komponen di
  HTML smoke ter-escape JSON sehingga tak ditegaskan dari curl.

## Keputusan + deviasi dari daftar berkas awal

- Deviasi perlu dicatat: katalog handler slot ulasan + `CourseDetail.tsx`
  disentuh (butir 4 tak mungkin tersambung tanpa sisi pemakai), dan
  `tests/welcome.rs` diubah (konsekuensi redirect `/`). Keduanya minimal
  dan terverifikasi; tidak ada logika actions/domain yang dirombak.
- Kontrak ulasan best-effort: bila singleton belum terdaftar (mis. assembly
  test lama) halaman detail tetap render dengan ulasan kosong — sama
  perilaku seperti semula, bukan error.

## Sisa pekerjaan web (tidak dikerjakan sesi ini)

1. Guard peran halus per-rute (mentor/admin di handler halaman sebagian
   masih cek manual/`pelaku`; policy per-aksi menyusul).
2. Feature test HTTP penuh semua rute halaman (sekarang per-gelombang
   smoke; matrix per peran/batas belum lengkap).
3. Scaffold `src/models/user.rs` framework (model identitas kini di modul).
4. Halaman verifikasi sertifikat publik `GET /verifikasi` versi belajar
   (`Verifikasi.tsx` lama) — kontrak `verifikasi_kode` belajar sudah siap;
   tabrakan nama dengan `/verifikasi` identitas perlu keputusan rute.
5. Halaman turunan belum terport: `/bootcamp` adalah stub statis katalog,
   landing publik selain redirect, editor artikel tanpa link/underline,
   `DashboardSidebar`/`NotificationCenter` belum diport.
6. Blocker DB sesi MariaDB (butir 6): driver sesi database memakai sintaks
   tak dikenal MariaDB lokal — perlu perbaikan framework/driver atau
   putusan sesi memory di produksi dev lokal.
7. `npm run check` format 8 berkas pra-ada (butir 5).
8. Google sign-in masih stub 503 (warisan gelombang identitas).
