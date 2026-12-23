# Lanjutan migrasi: lingkungan lokal + sisa perpindahan (2026-12-22)

Tujuan sesi: melanjutkan perpindahan dari repo lama `D:\Project\E-Learning-old`
ke monolith Laravel for Rust ini, memakai layanan lokal selama develop.

## Lingkungan

- Mesin ini tidak punya Docker di Windows, tetapi WSL `podman` menyala dengan
  container: `mariadb` (:3306), `redis` (:6379), `elasticsearch` 8.17
  (:9200, tanpa security), `mailpit` (:1025/:8025), `rustfs` (:9000-9001).
  Port di-relay ke Windows oleh `wslrelay`, jadi `127.0.0.1` tetap dipakai.
- Kredensial MariaDB lokal: `root` / `rootpassword`; database `lms` dan
  `lms_test` sudah ada.
- `.env` diarahkan ke layanan lokal (sebelumnya menunjuk server demo
  `109.123.235.168`): `DATABASE_URL`, `REDIS_URL` (+ DB 0 / cache DB 1),
  `ES_NODE`, `ES_USERNAME`/`ES_PASSWORD` dikosongkan. `.env.testing` memang
  sudah lokal sejak awal.
- Verifikasi cepat: Elasticsearch menjawab di :9200, Redis `PONG`,
  `cargo run -- migrate` melaporkan tidak ada migrasi tertunda.

## Status

- Baseline `cargo test` dijalankan dengan layanan lokal: semua suite `ok`
  (tidak ada FAILED di log).
- **Batch 1 selesai & terverifikasi:** rute indeks `/admin` (sebelumnya 404
  padahal login admin dan Header menautkannya) + halaman
  `resources/js/pages/Admin/Dashboard.tsx` + `ADMIN_NAV` disatukan untuk 8
  bagian (dashboard, kursus, kategori, artikel, pengguna, pembayaran, payout,
  audit). Verifikasi: `cargo test --test guard_peran` 5/5 hijau (admin 200
  `Admin/Dashboard`, siswa/mentor 403, tamu redirect), `cargo clippy
  --all-targets -- -D warnings` bersih, `npm run types:check` dan
  `npm run check` hijau.
- **Batch 2 selesai & terverifikasi (halaman admin yang hilang):**
  - `Admin/Halaman` (`GET /admin/halaman`, `PATCH /admin/halaman/{slug}`) —
    memakai actions pengaturan yang sudah ada; test baru
    `tests/pengaturan_web.rs` (2/2 hijau: admin daftar + simpan + halaman
    publik ikut berubah, siswa 403, tamu redirect).
  - `Admin/Kupon` (`GET/POST /admin/kupon`, `PATCH/DELETE /admin/kupon/{id}`)
    dengan pemilihan pemilik mentor dan cakupan kursus; test baru di
    `tests/katalog_web.rs` (4/4 hijau: daftar, buat, nonaktifkan, hapus).
  - `ADMIN_NAV` kini memuat halaman, kupon, serta semua bagian admin; kartu di
    dashboard diperbarui.
- Inventaris sisa migrasi (modul API, halaman web, item "lanjutan" di
  CATATAN) sudah dipetakan dari repo lama dan `TUGAS.md`.
- **Batch 3 (kecil):** rute publik `/tentang-kami` (slug sudah ada di domain
  pengaturan, rutenya belum) dan tautan footer "Cek Validasi Sertifikat"
  diperbaiki dari `/verifikasi` (verifikasi email) ke `/verifikasi-sertifikat`.
- **Batch 4:** `Admin/Sertifikat` (`GET /admin/sertifikat`) memakai ulang
  `daftar_semua_sertifikat` + DTO admin yang sudah ada; test di
  `tests/belajar_web.rs` (admin 200 dengan `daftar.total` dan pemilik,
  non-admin 403).
- **Batch 5:** halaman Learn kini menerima `positions` dan pemutar video
  melanjutkan posisi tersimpan serta menyimpan tiap ±10 detik / saat selesai ke
  `POST /api/enrollments/{course}/lectures/{lecture}/position` (endpoint yang
  sudah ada). Kecepatan putar dipaksa 1× seperti lama. Belum diport: YouTube
  (butuh YT API) dan penandaan selesai otomatis setelah video habis (tombol
  "Tandai Selesai" tetap manual).
- **Batch 6:** `NotificationCenter` diport ke `resources/js/components/`
  (bell + badge, daftar, baca satu/semua, hapus, SSE satu koneksi dibagi semua
  instance) dan dipasang di Header. Toast notifikasi belum diport; badge dan
  daftar tetap diperbarui dari stream.
- **Batch 7:** nama mentor asli menggantikan fallback `"Mentor"` di kartu
  kursus, beranda/detail katalog, dan dokumen indeks pencarian. API publik
  baru `identitas::actions::nama_pengguna(&[u64])` memuat nama sekali kueri
  batch (`User::id.is_in`), dipakai katalog dan pencarian. Test `welcome`
  diperbarui membandingkan nama mentor sebenarnya. Verifikasi Rust
  (`cargo fmt`/clippy/test pencarian) dijalankan setelah batch ini.
- **Batch 8:** sinkron pencarian reaktif. Event `KursusBerubah { course_id }`
  (`src/events/`) dikirim `dispatch_background` dari setiap mutasi kursus di
  katalog (buat, ubah, hapus, duplikat, semua transisi status lewat
  `simpan_transisi`, tolak, unggulan, hitung ulang counter). Pendengar
  `listeners::sinkron_kursus_pencarian` memanggil
  `pencarian::actions::sinkronkan_satu_kursus`. Diverifikasi
  `cargo run -- event:list` menampilkan pasangan event-pendengar, dan test
  `katalog_web` (dengan `event::fake`) memastikan event terkirim saat kursus
  diubah; 5/5 hijau.
- **Batch 9:** audit `search.reindex` ditulis di handler reindex admin
  (`pengaturan::actions::catat_audit`, fire-and-forget seperti payout), dan
  test `#[ignore]` reindex ES lokal diperluas untuk memeriksa baris
  `audit_logs`. Folder kosong `src/models/` dihapus.
- **Batch 10 (desain penyimpanan):** kontrak `Penyimpan` tidak lagi wajib S3.
  Bila `S3_BUCKET` terisi, adaptor memakai S3/MinIO seperti sebelumnya; bila
  kosong, adaptor memakai disk bawaan framework (`FILESYSTEM_DISK`, default
  `local`) sehingga aplikasi tetap berjalan tanpa layanan objek. Struktur
  `PenyimpanS3` diganti nama menjadi `PenyimpanBerkas`.
- **Verifikasi akhir:** seluruh `cargo test` hijau (42 suite, 0 gagal di log,
  dijalankan ulang setelah batch terakhir), `cargo clippy --all-targets -- -D
  warnings` bersih, `npm run check` hijau. Baris TUGAS "Paritas panel admin
  web" ditandai Selesai.

- **Residu config dikurangi:** `ES_SYNC_INTERVAL_MS` kini dibaca dari section
  `Pencarian` (fungsi jadwal menerima `&Config` sesuai dukungan framework);
  `interval_sinkron_ms` di actions dihapus. `THROTTLE_CONTACT_LIMIT` tetap
  residu karena `routing.web`/`api` hanya menerima `fn(&mut Router)` (tanpa
  config), sudah terdokumentasi di CATATAN config-section. Verifikasi:
  `schedule:list` menampilkan `pencarian-sinkron 0 * * * *`, test pencarian,
  pencarian_http, guard_peran hijau, clippy bersih.

## 2FA TOTP + kode pemulihan (23 Des 2026)

Fitur baru (bukan paritas lama), commit `45334b9`:
- Domain murni `totp.rs` (RFC 6238/4226 + base32 + otpauth URI, vektor resmi diuji)
  dan `dua_faktor.rs` (tantangan 5 menit, maks 5 percobaan, 8 kode pemulihan).
- Tabel `two_factor_authentications` (secret terenkripsi `Encrypted<String>`,
  kode pemulihan hash sandi, `confirmed_at`), migrasi forward-only.
- Gerbang login JSON (`/auth/2fa`) dan web (`/login/2fa`) dengan sesi pending,
  throttle 5/menit, dan penutupan sesi setelah batas percobaan; Google/OTP
  email/hash sandi tidak disentuh.
- UI profil bagian Keamanan (aktivasi dengan secret/URI, kode pemulihan sekali
  tampil, nonaktifkan, regenerasi) dan halaman `Auth/DuaFaktor`.
- Catatan hardening kecil yang belum dikerjakan: kode TOTP yang sama masih
  diterima dalam jendela ±1 langkah (belum ada pelacakan langkah terakhir).

## Perbaikan reset demo (23 Des 2026)

`demo:reset` gagal di test dengan `error 194 "Tablespace is missing"` saat
`TRUNCATE TABLE users` (induk kunci asing, termasuk tabel 2FA baru).
Reproduksi di database percobaan menunjukkan MariaDB lokal tidak bisa
me-truncate induk FK pada kondisi itu. SQL reset kini memakai
`DELETE FROM <tabel>; INSERT INTO <tabel> SELECT * FROM demo_baseline_<tabel>;`
untuk tabel aplikasi (id eksplisit tetap dipulihkan, penghitung
auto-increment menyesuaikan). Test demo 10/10 lulus; suite penuh 466 lulus,
0 gagal.

## Terblokir / lanjutan

- **Alur payout dihapus (`1e51284`):** pembayaran ke mentor dilakukan manual di
  luar aplikasi. Halaman admin Payout, rute API/web, aksi bayar/tolak/catat,
  model, email, tabel `payouts` (+ migrasi drop), proses
  `pembayaran_payout`, dan test-nya dihapus. Pendapatan mentor
  (`earnings_ledger`, halaman Pendapatan, CSV) tetap ada.
- **Role baru (`0e38eba`):**
  - `writer` (Penulis): hanya panel Artikel (`/admin/artikel`, API
    `/admin/articles`), guard baru `PeranMinimum::Penulis`.
  - `creator` (Pembuat Kursus): panel mentor penuh (guard `Mentor` menerima
    Mentor/Creator/Admin).
  - Landing login per peran, tautan panel di Header/UserMenu, menu sidebar,
    dan halaman Pengguna admin ikut diperbarui. Migrasi forward-only
    memperluas ENUM `users.role` (default `student`).
  - Verifikasi pasca-merge: guard_peran 9, identitas_http 26, identitas_web 8,
    katalog_http 17, katalog_web 7, batas_modul 12, matriks_uji 16; clippy
    bersih; npm typecheck/lint hijau.

- **Audit paritas UI menyeluruh (`ff6e484`):** form tambah/ubah memakai modal
  `Dialog` aksesibel baru (Kategori, Kupon, Pengguna, Kursus mentor), Learn
  memakai percobaan terakhir + review per soal dengan kunci, pratinjau berkas
  inline, YouTube resume + CC, hitung mundur kirim ulang kode, galat katalog
  inline, avatar via media raw, polling sertifikat + toast, pencarian antrean
  moderasi, halaman situs bertab, dan `app.html` (`lang=id`, favicon).
  Verifikasi: suite penuh worktree hijau, clippy bersih, npm typecheck/lint/
  build hijau.
- **Masih belum (dengan alasan):** Google Sign-In resmi (kredensial OAuth),
  halaman "Nilai Saya"/"Ulasan Saya" (butuh rute baru), builder mentor
  lanjutan (drag reorder, kunci status, autosave), analitik pendapatan admin
  per kursus + pagination tabel admin (butuh backend), 2 stat dashboard mentor
  (perlu kontrak kernel), Radix Select (dependensi npm baru), dan tema gelap
  (tidak diport sesuai instruksi).

- **Paritas UI lanjutan (23 Des 2026, dua agen paralel):**
  - `ui-publik` (commit `eb300d5`): logo lama (`public/logo.png`,
    `favicon.png`) dipakai di Header/Footer, AuthLayout memakai Footer,
    halaman auth/publik disamakan (query `next`, label lama, hapus "Ingat
    saya" yang bukan dari lama), Catalog mengikuti URL, CourseDetail
    menambah kotak progres EKG, polling pembayaran pending 5 detik, ulasan
    sendiri (perbarui/hapus). Header tanpa kolom pencarian tambahan.
  - `ui-panel2` (commit `ca47739`): toolbar editor artikel lengkap + unggah
    gambar (presign `image` → PUT → `/api/media/raw/image/<file>`) dan unggah
    sampul, helper bersama `lib/unggah.ts` + `ui/unggah-media.tsx`, badge
    pertanyaan belum dijawab di sidebar (polling 30 detik), unggah media di
    KursusBuilder/Mentor Kursus, konfirmasi & toast di halaman admin, DataTable
    di dashboard admin, navigasi materi Learn, polling sertifikat processing.
  - **Diperbaiki setelah merge:** `SsoCallback` mengarah ke `/ai` yang sudah
    dihapus → sekarang ke panel sesuai peran.
  - Verifikasi pasca-merge: npm typecheck/lint/build hijau; test web Rust
    (katalog 5, belajar 6, pengaturan 3, identitas 5, guard 2) lulus.
  - Belum: pratinjau artikel draf, filter status dashboard admin, agregat
    pendapatan penuh, halaman Harga AI (modul AI sudah dihapus), beberapa
    detail Mentor Tanya Jawab/Ulasan dan Learn yang butuh props backend.
- **Paritas UI grup "butuh backend" (23 Des 2026, tiga agen paralel):**
  - `learn-paritas` (`baebae7`): status selesai per materi di sidebar Learn,
    centang selesai (dengan konfirmasi), filter/urut diskusi; anti-cheat
    posisi video tidak dilonggarkan (dibuktikan test video belum ditonton
    ditolak). Flashcard & pemutar video kustom sengaja belum (perombakan besar).
  - `artikel-admin` (`045af96`): pratinjau artikel draf khusus admin
    (`?preview=1`), filter status dashboard admin, dan agregat pendapatan
    akurat lewat kueri agregat DB (bukan memuat 100 baris); header halaman
    pembayaran admin ikut memakai agregat.
  - `mentor-sosial` (`6033ae4`): ringkasan per kursus untuk Mentor Tanya Jawab
    (jumlah thread/belum dijawab) dan Mentor Ulasan (jumlah + rata-rata), dengan
    drilldown seperti UI lama.
  - Tautan pratinjau dari daftar artikel diperbaiki menyusul (`?preview=1`).
  - `mentor-kelola` (`022d4c2`): tab Tugas dan Kuis di `KursusBuilder` mentor
    (CRUD tugas esai/MCQ dengan soal, daftar & penilaian pengumpulan, statistik
    kuis, koreksi esai) memakai endpoint belajar yang sudah ada. Verifikasi:
    npm typecheck/lint/build hijau, `belajar_web` 6 lulus.
  - `learn-flashcard-player` (`1d971d5`): `FlashcardDeck` (kuis, tugas MCQ,
    ringkasan evaluasi) ke komponen sendiri, pemutar video kustom + `VideoWatch`
    + `LessonYoutube` (fallback bila skrip YT gagal). Anti-cheat server tidak
    disentuh; test anti-cheat `belajar_web` tetap 6/6.

- **Modul AI dihapus (keputusan pemilik, `0e584a1`):** seluruh modul `ai`,
  kontrak kernel `PemenuhOrderAi` + adaptor, integrasi checkout/fulfillment
  order AI dan model `AiOrder` di pembayaran, config `Ai`, 9 migrasi pembuat
  tabel AI, dan test AI. Diganti satu migrasi forward-only
  `drop_ai_tables` untuk database lama. `AI_APP_URL` menjadi `SSO_APP_URL`
  di section `Identitas`. Baris proses AI dan `pembayaran_ai_checkout`
  dihapus dari `TUGAS.md`; peta modul di `AGENTS.md` diperbarui. Verifikasi
  matriks uji/batas modul/batas framework hijau; suite penuh menyusul.- **Agen paralel (worktree terpisah) yang sudah digabung ke `main`:**
  - `fitur-transaksi` (commit `b6178db`): kontrak kernel `PenyediaTransaksiPeserta`
    + adaptor pembayaran, tab "Transaksi" di `BelajarSaya` dengan unduh invoice.
    Verifikasi: `belajar_web` 5/5, clippy, typecheck/lint hijau.
  - `fitur-sertifikat` (commit `a1b8e64`): render PDF sertifikat (kernel
    `pdf.rs` dipakai ulang invoice), unggah lewat kontrak `Penyimpan::unggah`,
    baris media via kontrak `PendaftarMedia`, email best-effort, jadwal tiap
    menit + command `certificates:render`. Verifikasi pasca-merge: belajar 45,
    media 20, media_http 7, pembayaran 39, batas_modul 12, batas_framework 3
    lulus; 0 gagal. Suite penuh di worktree agen: 428 lulus, 0 gagal.
  - `kontrak-statistik` (commit `de21764`): kontrak kernel
    `PencatatStatistikKursus` (operasi terpisah siswa/rating) + adaptor katalog;
    `hitung_ulang_counter` memakai `PerubahanCounter` sehingga penulis siswa dan
    rating tidak saling menimpa. Merge menyelesaikan konflik di `app.rs`,
    `adaptor/mod.rs`, `kernel/kontrak/mod.rs`, `belajar/actions.rs`.
    Verifikasi pasca-merge: kontrak_statistik 4, batas_modul 12, belajar 45,
    sosial 18; clippy bersih.
  - `ui-paritas` (commit `d170723`): 33 file frontend (UI kit Panel/Chip,
    Stamp, DataTable, ConfirmDialog, CurrencyInput, Alert, Toaster; Header
    dengan dropdown Produk dan pencarian; Footer; AuthLayout; halaman
    Public/Admin/Mentor/Pembayaran/Belajar selaras UI lama). Merge bersih;
    verifikasi pasca-merge: npm typecheck/lint hijau dan 18 test web Rust
    lulus (welcome, katalog, pembayaran, pengaturan, belajar, identitas).
  - `ui-panel` (commit `416c951`): port `DashboardSidebar`/`PanelHeader` lama +
    `PanelLayout` untuk semua halaman pasca-login (Belajar, Mentor, Admin,
    Profil), menu per peran di `lib/panel-nav.ts`, collapse tersimpan di
    localStorage, nav horizontal lama dihapus dari halaman. Verifikasi:
    typecheck/lint/build hijau dan 15 test web Rust lulus pasca-merge.
  - `frontend-lanjutan` (commit `6e608a4`): banner CTA sertifikat di Learn saat
    100%, tombol tautan/garis bawah di editor artikel (tanpa dependensi baru).
    Typecheck/lint/build hijau.
  - `katalog-lanjutan` (commit `aaaa9c0`): kontrak kernel
    `PemeriksaTugasKursus` + penyedia belajar + adaptor; kelengkapan kursus
    menghitung tugas esai/MCQ bermuat dan duplikasi kursus menyalin tugas, soal,
    serta penempatan bab/sub-bab. Verifikasi pasca-merge menyusul (lihat OOM).
  - `media-presign` (commit `55a731b`): helper `tautan_media` di handler katalog;
    thumbnail kursus (beranda, mentor, admin, API) serta `thumbnailUrl` dan
    `promoVideoUrl` detail terisi; key kosong/gagal presign menjadi `None`.
    Test media_http 10 lulus + roundtrip MinIO lokal lulus.
  - `config-event` (commit `73a791a`): `GOOGLE_CLIENT_ID` pindah ke section
    `Identitas`; `THROTTLE_CONTACT_LIMIT` dan `ES_SYNC_INTERVAL_MS` tetap residu
    terdokumentasi (dibaca saat registrasi rute/jadwal). Suite penuh worktree:
    436 lulus, 0 gagal; clippy bersih.
  - **Insiden lingkungan:** verifikasi pasca-merge katalog sempat gagal karena
    alokasi memori habis (beberapa build cargo paralel di worktree + main).
    Bukan kegagalan kode; dijalankan ulang saat build lain selesai.
- Agen yang masih berjalan: tidak ada.
- **Verifikasi final `main` setelah semua merge putaran 2: 43 suite, 445 test
  lulus, 0 gagal; clippy bersih; npm typecheck/lint hijau.**
- **Putaran 3 (agen paralel):**
  - `kontrak-audit` (`2ba3d27`): policy katalog dipasang di handler, audit
    `enrollment.grant` dan aksi admin pengguna, event `KursusDiikuti` dari
    pembuatan enrollment baru (audit `course.enrolled`).
  - `suite-performa` (`3685f8d`): 46 test performa baru (seluruh proses
    terdaftar), proses `katalog_kursus_daftar` didaftarkan di `src/modul.rs`;
    `cargo test --release --test performa -- --ignored` 53 lulus, 0 gagal;
    TUGAS.md mencentang kolom Performa 45 baris + baris baru, matriks 16/16.
  - `cakupan-test` (`58941e3`): 35 test HTTP baru menutup daftar "Belum
    ter-cover" di tiga catatan feature test (identitas, katalog, belajar,
    sosial, pembayaran, media, ai, pencarian); suite penuh 480 lulus, 0 gagal.
    Konflik merge dengan `kontrak-audit` di `tests/belajar_http.rs`
    diselesaikan dengan menggabungkan kedua sisi (6/6 lulus).
- **Data contoh lokal:** seeder katalog kini membuat 3 kursus contoh (termasuk
  `kontrak-integrasi` yang tadi 404) + 6 materi, idempoten, hanya bila ada
  mentor/admin sebagai pemilik.
- **Dashboard admin nyata (paritas UI lama):** `/admin` tidak lagi sekadar
  kartu tautan; handler aplikasi `src/http/handlers/admin.rs` menghitung total
  kursus per status, total pengguna/pendaftar, pendapatan lunas, grafik
  pendaftar per kursus terbit, dan tabel kursus terbit (nama mentor & kategori
  asli). Halaman `Admin/Dashboard.tsx` mengikuti tab Dashboard lama. Rute
  `/admin` dipindah dari handler identitas ke handler aplikasi; guard peran
  tetap. Verifikasi: `guard_peran` 6/6, clippy bersih, typecheck/lint hijau,
  dan pemeriksaan browser langsung (dashboard, mentor, belajar, detail kursus)
  tanpa error console.
- **Alur siswa detail kursus (`826cd71`):** daftar kursus gratis, beli kursus
  berbayar dengan kupon (settled/redirect/mock), form ulasan peserta, pratinjau
  materi lewat API pratinjau + presign, promo video, dan status peserta yang
  menggerakkan CTA. Verifikasi pasca-merge: katalog_http 16, katalog_web 5,
  clippy bersih, npm typecheck/lint hijau.
- **Verifikasi final `main` terakhir: 43 suite, 484 test lulus, 0 gagal**
  (termasuk suite performa terdaftar dan matriks uji), clippy bersih,
  `npm run types:check`/`npm run check` hijau.
- **Suite penuh terakhir di `main` setelah semua merge: 43 suite, 0 gagal**
  (clippy bersih, npm typecheck/lint/build hijau).
- Uji manual browser untuk simpan posisi video dan NotificationCenter belum
  dilakukan; toast notifikasi dan penyimpanan posisi YouTube belum diport.
- Tabel TUGAS "Paritas web lanjutan" tetap `Berjalan` sampai uji manual itu.
- Sisa migrasi lain yang belum dikerjakan (dari inventaris): Google GIS dan
  konversi data Mongo.
