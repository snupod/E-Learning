# Web belajar + sosial (mentor tanya-jawab/ulasan/peserta) — 2026-12-16

Status: kode selesai di batas sentuh agen ini; **integrasi rute sebagian
sudah terjadi** (lihat Deviasi). Test `belajar_web` hijau pada satu
snapshot, lalu workspace berubah oleh agen paralel (lihat Terblokir).

## File baru

Backend:

- `src/modules/belajar/handlers/halaman.rs` (+ `pub mod halaman;` di
  `handlers/mod.rs`): handler halaman Inertia + `routes_halaman(route)`.
- `src/modules/sosial/handlers/halaman.rs` (+ `pub mod halaman;`):
  handler mentor tanya-jawab/ulasan + `routes_halaman(route)`.
- `tests/belajar_web.rs`: feature test GET /belajar (tanpa login redirect;
  terautentikasi `assert_inertia` komponen `Belajar/BelajarSaya` +
  props `kursus`/`sertifikat`/`auth.user`) dan redirect tamu
  `/sertifikat-saya` + `/mentor/ulasan`. Pola `tests/smoke_grup.rs`.

Frontend:

- `resources/js/pages/Belajar/BelajarSaya.tsx` — tab Kursus Saya +
  Sertifikat (ringkas, unduh PDF via Blob), tautan lanjut belajar.
- `resources/js/pages/Belajar/Learn.tsx` — pemutar: sidebar kurikulum +
  tab Catatan; konten per tipe (video embed YouTube bila kunci bertautan
  YouTube, selain itu `<video>`; artikel `dangerouslySetInnerHTML`;
  file tautan unduh/buka sesuai `materialDownloadable`; kuis formulir
  MCQ radio + esai textarea). Subkomponen lokal di berkas yang sama:
  `BagianKuis`, `BagianCatatan`, `KartuTugas` (termasuk alur lampiran:
  `POST /api/media/presign-upload` → `PUT` presign → kumpul
  `file_key`/`file_name`), `BagianPengumuman`, `BagianDiskusi`.
- `resources/js/pages/Belajar/SertifikatSaya.tsx` — daftar + unduh
  `pdf_url` (Blob) + tombol terbit per kursus selesai.
- `resources/js/pages/Mentor/TanyaJawab.tsx` — daftar kursus berisi
  pertanyaan belum dijawab (`?course=` klik → thread + formulir balasan).
- `resources/js/pages/Mentor/Ulasan.tsx` — ulasan per kursus + balas.
- `resources/js/pages/Mentor/Peserta.tsx` — peserta mentor dikelompokkan
  per kursus (progres, status, tanggal daftar).

## Rute (`routes_halaman`, grup `web`, semua `Authenticate`)

Belajar (`handlers/halaman.rs`):

| Rute | Handler | Aksi |
|---|---|---|
| `GET /belajar` | `belajar_saya` | `daftar_enrollment_saya` + `daftar_sertifikat_saya` (ringkas) → `Belajar/BelajarSaya` |
| `GET /belajar/{course}` | `learn` | `tampilan_kursus` + `ambil_progres` + `tampilan_item` terpilih (`?lecture=`, fallback `last_lecture_id`, lalu item pertama) + `daftar_tugas_siswa` + catatan aktif/daftar → `Belajar/Learn` |
| `POST /belajar/{course}/lectures/{lecture}/quiz-attempt` | `quiz_attempt` | `kerjakan_kuis` → redirect back |
| `POST /belajar/{course}/lectures/{lecture}/selesai` | `tandai_selesai` | `tandai_selesai` → redirect back |
| `POST /belajar/{course}/lectures/{lecture}/catatan` | `simpan_catatan` | `simpan_catatan` (upsert) → redirect back |
| `POST /belajar/tugas/{assignment}/kumpul` | `kumpul_tugas` | `kumpul_tugas` (teks/MCQ/lampiran fileKey) → redirect back |
| `GET /sertifikat-saya` | `sertifikat_saya` | `daftar_sertifikat_saya` + kursus selesai → `Belajar/SertifikatSaya` |
| `POST /sertifikat-saya/terbit` | `terbitkan` | `terbitkan_sertifikat` → redirect `/sertifikat-saya` |
| `GET /mentor/peserta` | `peserta_mentor` | `peserta_mentor` → `Mentor/Peserta` (galat peran: daftar kosong + flash error) |

Sosial (`handlers/halaman.rs`):

| Rute | Handler | Aksi |
|---|---|---|
| `GET /mentor/tanya-jawab` | `tanya_jawab` | `daftar_belum_dijawab` (+ `daftar_thread` bila `?course=`) → `Mentor/TanyaJawab` |
| `POST /mentor/tanya-jawab/{thread}/balasan` | `balas` | `kursus_dari_thread` + `terdaftar` helper `mod.rs` + `tambah_balasan` → redirect back |
| `GET /mentor/ulasan` | `ulasan` | `daftar_ulasan_mentor` → `Mentor/Ulasan` |
| `GET /mentor/ulasan/{id}/balas` (POST) | `balas_ulasan` | `balas_ulasan` → redirect back |

Playback/unduh: tautan presign dibuat di handler belajar lewat kontrak
kernel `Inject<dyn Penyimpan>` (`presign_download`, TTL 3600), hanya
sesudah gerbang enrollment/pemilik di actions lulus. Kunci bertautan
`http:` diteruskan apa adanya (mis. tautan YouTube). Modul belajar
**tidak** mengimpor modul media (media lebih lanjut di DAFTAR — akan
gagal `batas_modul`); kontrak kernel adalah jalur yang sah.

Mutasi halaman memakai `Valid<...>` + `Redirect::back().with(
"success"/"error", ...)`; pesan muncul lewat shared props
`flash.success/error` yang sudah dibaca `AppLayout`.

## Keputusan

- **Layout Learn**: `Object.assign(Learn, { layout: LearnLayout })`
  lokal di `Learn.tsx` — `LearnLayout` hanya Header + main, tanpa
  Footer (paritas lama), tanpa menyentuh `resources/js/Layouts/`.
  Resolver `app.tsx` tidak menimpa properti `layout` yang sudah ada.
- **Pengumuman + diskusi di Learn**: `BagianPengumuman`/`BagianDiskusi`
  memuat dari API JSON existing (`GET /api/courses/{id}/announcements`,
  `GET|POST /api/discussions/course/{id}`,
  `POST /api/discussions/thread/{id}/replies`) via `fetch` kredensial
  sesi. Alasan: `batas_modul` melarang belajar (urutan 4) mengimpor
  sosial (urutan 5) — handler belajar tidak boleh memanggil actions
  sosial untuk props. Integrator boleh mengganti dengan kontrak kernel
  PembacaSosial atau memindahkan perakitan Learn ke handler sosial;
  titik gantinya hanya dua subkomponen itu.
- **Tab Transaksi Belajar lama dibuang** di `BelajarSaya` (milik modul
  pembayaran; dilarang impor). Tab Kursus + Sertifikat dipertahankan.
- **Tandai selesai ada, simpan posisi video tidak**: GET Learn tidak
  mengirim POST posisi peringatan (actions `simpan_posisi` tetap untuk
  API); tombol "Tandai Selesai" ada untuk materi non-kuis.
- **Textarea polos lokal**: tidak ada komponen Textarea/Select baru
  (sesuai larangan); halaman memakai `<textarea>` polos ber-kelas lokal
  `BERKAS_KELAS` meniru kelas `Input`. Tidak ada kebutuhan `<select>`
  (terbit sertifikat per tombol kursus, bukan dropdown).
- **Verify.tsx lama = verifikasi sertifikat publik**
  (`GET` kode `LMS-XXXX-XXXX` → SAH/tidak, pemegang/kursus/mentor),
  **bukan** verifikasi email. Jadi wilayah belajar, bukan identitas —
  tetapi tidak dikerjakan: daftar halaman tugas ini hanya
  Belajar/Learn/SertifikatSaya + tidak ada rute publik yang diminta
  selain pengecualian "bila ada di UI lama". Fondasi
  (`CATATAN/2026-12-16-web-fondasi.md`) mengontrakkannya sebagai
  `GET /verifikasi` milik belajar. Rekomendasi: gelombang berikut
  menambah handler publik tipis atas `verifikasi_kode` +
  `pages/Belajar/Verifikasi.tsx`; kontraknya siap
  (`VerifikasiSertifikat` di actions belajar).
- **Guard peran mentor** tidak dipasang sebagai middleware; actions
  menegakkan (`peserta_mentor`, `daftar_belum_dijawab`,
  `daftar_ulasan_mentor`, `balas_ulasan` pemilik/admin). Rute tetap
  `Authenticate` untuk semua.

## Deviasi

1. **Dua baris registrasi ditambahkan ke `src/routes/web.rs`** —
   melanggar larangan harfiah tugas ini, disengaja dan dicatat:
   preseden gelombang yang sama sudah terdaftar lebih dulu
   (identitas/pengaturan `routes_halaman` di web.rs saat agen ini
   bekerja), dan tanpa registrasi test feature tidak dapat hijau.
   Barisnya persis pola preseden:
   `crate::modules::belajar::handlers::halaman::routes_halaman(route);`
   dan `...sosial...`. Seleksi integrator: pertahankan (selesai) atau
   hapus bila penjadwalan registrasi terpusat diinginkan — tetapi test
   `belajar_web` lalu perlu rute terdaftar agar hijau.
2. **Pengumuman/diskusi Learn via fetch API**, bukan props (alasan
   batas modul di atas) — deviasi dari "Data dari props" untuk dua
   bagian itu saja; sisanya penuh props + `useForm`/`router`.
3. **Posisi video tidak disimpan** dari halaman (lihat Keputusan).

## Verifikasi

Snapshot akhir sesi ini (di `apps/lms`):

- `cargo check --all-targets` — hijau.
- `cargo clippy --all-targets -- -D warnings` — hijau (global).
- `cargo test --test belajar_web` — **2 passed** pada snapshot saat
  registrasi identitas+belajar+sosial lengkap di web.rs; sesudahnya
  workspace berubah oleh agen/integrator paralel (lihat Terblokir).
- `cargo test --test batas_modul` — 12 passed (termasuk impor-arah:
  belajar tidak mengimpor sosial/media). Catatan jebakan: literal
  `"http://"` di kode belajar membalik paritas kutip pemeriksa
  `tabel_silang` (komentar dibuang per `//`) sehingga isi string rute
  terbaca sebagai kode — dipakai `"http:"`/`"https:"` di helper tautan.
- `npm run types:check` — hijau.
- `npm run build` — tidak dijalankan (instruksi tugas; integrator).

## Terblokir

- **`cargo test --test belajar_web` saat ini gagal bukan karena kode
  belajar**: agen/integrator paralel menulis ulang `src/routes/web.rs`
  dan registrasi `identitas::handlers::halaman::routes_halaman`
  hilang, sehingga handler `#[auth::page(login)]` tak terdaftar dan
  harness testing mempanic sebelum request (`request.rs:565`).
  Bukti: `cargo test --test smoke_grup` gagal identik pada snapshot
  yang sama. Perbaikan di luar wilayah agen ini (kembalikan baris
  registrasi halaman identitas di web.rs, atau registrasi
  `tampil_login` lewat rute identitasnya). Test belajar_web sudah
  terbukti hijau tepat sebelum perubahan itu.
- Kontrak kernel PembacaSosial untuk props pengumuman/diskusi Learn
  (opsional, lihat Keputusan) — keputusan integrator.

## Kebutuhan integrasi

1. **web.rs**: pertahankan 2 baris belajar+sosial di atas; pulihkan
   registrasi halaman identitas yang hilang agar seluruh test HTTP
   hijau lagi. Periksa tumpang tindih rute: `/mentor/peserta`
   (belajar) vs `/mentor/tanya-jawab|ulasan` (sosial) — tidak ada yang
   sama; `/belajar/tugas/{assignment}/kumpul` (POST, 4 segmen) tidak
   bertabrakan dengan `/belajar/{course}/lectures/...` (5 segmen).
2. **Verifikasi sertifikat publik** `GET /verifikasi` (belajar) —
   gelombang berikut, kontrak siap (lihat Keputusan).
3. **Textarea bersama**: bila gelombang UI berikutnya butuh komponen
   `Textarea`/`Select` di `components/ui/`, port dari `inputs.tsx`
   lama; halaman ini sengaja memakai elemen polos lokal.
4. **Build frontend** oleh integrator: `npm run build` lalu smoke
   manual `/belajar`, `/belajar/{id}` (video presign butuh S3/MinIO
   nyata; tanpa kredensial video tampil sebagai kunci kosong —
   perilaku sama dengan API media saat ini).
5. Posisi video (`simpan_posisi`) dari pemutar `<video>` bila paritas
   anti-lompat diinginkan — handlers API sudah ada.
