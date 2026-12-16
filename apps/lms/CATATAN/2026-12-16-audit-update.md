# Catatan — Audit pola mutasi-dulu `update!` (semua modul non-pembayaran)

Status: selesai dan terverifikasi (31 situs berbahaya diperbaiki, 4 test
DB-backed baru hijau, suite penuh hijau). Tidak ada migrasi baru; tidak ada
perubahan domain/models/migrasi/routes/`app.rs`/`modul.rs`.

## Semantik framework (docs `models.md` versi terpasang)

Path docs dari `node .agents/skills/writing-laravel-rust-apps/scripts/docs-path.mjs`
(`laravel-rust-0.3.0/docs/models.md`), bagian *Updating models*:

- "`update!` modifies an existing model and **writes only the columns that
  changed** along with `updated_at`" (baris 1236).
- "After awaiting, `post` reflects the updated values in memory. **If no
  field values actually changed, Laravel skips the query, hooks, and events
  completely**." (baris 1261).

Perbandingan dilakukan terhadap nilai field struct **saat ini**. Maka pola
`model.field = x; update!(model { field: x })` = nilai setter == nilai
struct = tidak ada kolom berubah = query dilewati senyap (`Ok`, tanpa
error) — persis temuan load-bearing integrasi batch 3 (probe di
`2026-12-16-integrasi-batch3.md`). Pola benar batch 3: hitung nilai baru di
lokal **tanpa** memutasi struct → `update!(model { field: lokal })` →
samakan field struct sesudahnya untuk pemakaian in-memory.

Cakupan audit: `rg "update!|\.update\(\)|\.increment\(|\.decrement\(|update_values|\.fill\(|\.save\(\)"`
di seluruh `src/modules/`, `src/adaptor/`, `src/kernel/` — semua pemanggilan
ada di `actions.rs` modul (handler/seeder/domain: nol). Setiap situs dibaca
konteks ±20 baris: mutasi field apa sebelum pemanggilan, nilai setter dari
mana, struct dipakai lagi sesudahnya atau tidak.

## Ringkasan per modul

| Modul | Situs `update!`/builder | Berbahaya (no-op) | Aman |
|---|---|---:|---:|
| identitas | 14 | 2 | 12 |
| pengaturan | 1 | 0 | 1 |
| katalog | 18 | 17 | 1 |
| belajar | 13 | 11 | 2 |
| sosial | 3 | 1 | 2 |
| media | 2 | 0 | 2 |
| ai | 4 | 0 | 4 |
| pencarian | 0 | 0 | 0 |
| adaptor (+kernel) | 0 | 0 | 0 |
| pembayaran (verifikasi ulang) | 17 | 0 tersisa | 17 |

Total diperbaiki: **31 situs** (identitas 2 + katalog 17 + belajar 11 +
sosial 1).

## Situs berbahaya yang diperbaiki (file:baris sebelum perbaikan)

Semua di `src/modules/<modul>/actions.rs`. Perbaikan seragam: nilai baru
dihitung di variabel lokal tanpa memutasi struct → `update!` → field struct
disamakan sesudahnya. Validasi yang semula terselip di antara mutasi tetap
berjalan sebelum `update!` dengan urutan/efek sama.

### identitas (2)

- `:827` `ubah_profil` — `user.name/bio/avatar_url` dimutasi (:803,:811,:819)
  lalu setter dari nilai yang sama persis.
- `:974` `ubah_pengguna_admin` — `user.role/is_active` dimutasi (:968,:971)
  lalu ditangkap ke lokal dari struct yang sudah berubah.

### katalog (17)

- `:93` `simpan_transisi` — `course.status/status_before_archived/
  rejection_note` dimutasi; menular ke semua pemakai transisi status
  (`setujui_kursus`, `ajukan_review`, `tarik_terbit`, `arsipkan`,
  `batal_arsip`, dan `pastikan_kurikulum_bisa_diubah`).
- `:183` `ubah_kategori` — name/slug/description dimutasi dulu.
- `:526` `ubah_kursus` — 14 field tambal (termasuk title/slug/status)
  dimutasi dulu.
- `:691` `pasang_template_sertifikat` — 7 field cert dimutasi dulu.
- `:714` `hapus_template_sertifikat` — field cert diset `None` dulu lalu
  setter `None`.
- `:824` `simpan_pesan` — welcome/congrats dimutasi dulu.
- `:923` `tolak_kursus` — status/rejection_note dimutasi dulu.
- `:930` `tandai_unggulan` — `course.featured = featured` lalu
  `update!(course { featured })` dengan param yang sama.
- `:945` `hitung_ulang_counter` — students/rating dimutasi dulu.
- `:1011` `ubah_section`, `:1065` `ubah_subsection` — title/order
  dimutasi dulu.
- `:1244` `ubah_lecture` — 10 field tambal dimutasi dulu.
- `:1284` `pasang_kuis` (lecture_type) dan `:1299` `pasang_kuis` (quiz
  existing: pass_score/max_attempts/show_answers) — dimutasi dulu.
- `:1501` `ubah_artikel` — title/slug/excerpt/content/cover/status/
  published_at dimutasi dulu.
- `:1681` `ubah_kupon` — nilai/max_uses/valid_until/is_active dimutasi dulu.
- `:1763` `tandai_kupon_terpakai` — `kupon.used_count += 1` pada struct lalu
  setter dengan nilai hasil tambah yang sama (satu-satunya pemakaian `+=`
  pada field model di seluruh codebase).

### belajar (11)

- `:632` `tandai_baris_selesai` — completed/completed_at/course_id
  dimutasi dulu.
- `:731` `simpan_posisi` (baris progres existing) — position/last_watched/
  video_* dimutasi dulu (`is_video` menentukan dua field terakhir).
- `:1284` `nilai_esai` — score/passed/status/feedback/graded_* dimutasi dulu.
- `:1559` `ubah_tugas` — 12 field tambal dimutasi dulu.
- `:1710` `nilai_pengumpulan` — score/feedback/status/graded_*/passed
  dimutasi dulu.
- `:1965` `kumpul_tugas` MCQ existing dan `:2030` `kumpul_tugas` esai
  existing — submission dimutasi dulu lalu setter nilai sama.
- `:2221` `simpan_catatan` — `note.body` dimutasi dulu.
- `:2354` `klaim_render`, `:2372` `selesaikan_render`, `:2395`
  `gagalkan_render` — lease/pdf_key/status/attempts dimutasi dulu.

### sosial (1)

- `:901` `balas_ulasan` — `ulasan.mentor_reply/replied_at` dimutasi dulu
  lalu setter nilai sama. Akibat lama: balasan tampil di respons (struct
  memori) tetapi tidak pernah sampai DB.

## Situs aman (bukan temuan) + alasannya

- **Update massal/builder query — tidak ada perbandingan struct:**
  `sosial:196,213` (`update!(Notification::query()…)`);
  `katalog:1074` (`update_values` atas query lecture);
  identitas query builder `.update()`/`.increment()`/`.decrement()` di
  `:288,:424,:458,:510,:514,:538,:540,:640,:1041` (OTP/challenge/SSO —
  klaim atomik kondisional; nilai selalu baru atau filter yang menentukan).
- **`update!` instance tanpa mutasi field terkait sebelumnya** (nilai dari
  lokal/query segar, struct tidak disentuh sebelum `update!`):
  `identitas:235` (OTP kirim ulang: hash/expiry baru, attempts 0),
  `:667` (reset sandi: hash baru), `:707` `tandai_sandi_diatur`
  (setter `true`; bila sudah `true`, *skip* memang benar karena DB sudah
  `true` — bukan kehilangan perubahan), `pengaturan:120` (upsert halaman),
  `media:212` (size/mime dari `head()` penyimpan + status Ready),
  `media:338` (thumbnail_key/status antrean),
  `ai:273` (ganti judul), `ai:533` (pengaturan pricing dari lokal
  `baru_*`), `ai:1209` (judul otomatis, digerbang `judul_baru != title`),
  `ai:1481` (perpanjangan langganan), `belajar:579` `hitung_ulang_progres`
  (percent/completed_at lokal; mutasi sesudahnya hanya pada `metrik`
  non-model), `belajar:756` `simpan_posisi` (last_lecture_id lokal).
- **Varian (c) reassign-lalu-update-tak-berubah: tidak ditemukan.** Semua
  situs instance di atas terenumerasi; tidak ada penugasan ulang struct
  dari query yang diikuti setter nilai lama.
- **pembayaran: nol situs berbahaya tersisa (konfirmasi).** 17 situs
  (`:594,:603,:613,:767,:814,:858,:872,:1084,:1150,:1197,:1206,:1216,
  :1424,:1444,:1462,:1770,:1806`) semua pola batch 3: lokal dihitung tanpa
  mutasi struct (clone tujuan `ubahan/acuan/selesai/bersih`), `update!`,
  baru mutasi sesudahnya (mis. `:776-780`, `:1430-1431`, `:1777-1779`).
  Modul ini tidak disentuh dalam audit ini.

## Test DB-backed baru (bukti UPDATE benar-benar terjadi)

Test modul lama (`tests/<modul>/`) adalah domain murni tanpa DB — itu sebab
bug ini lolos: nilai balikan aksi berasal dari struct yang dimutasi di
memori. Empat berkas baru di `tests/` (pola `smoke_*.rs`,
`#[laravel::test]`, aksi dipanggil langsung, **setiap langkah dibaca ulang
dari DB** via `Model::find`/query):

- `tests/audit_update_identitas.rs` — `ubah_profil` + `ubah_pengguna_admin`,
  baca ulang `users`.
- `tests/audit_update_katalog.rs` — alur penuh katalog: `ubah_kategori`,
  `setujui_kursus`, `tolak_kursus`, `ubah_kursus`, `tandai_unggulan`,
  `hitung_ulang_counter`, `simpan_pesan`, pasang/hapus template sertifikat,
  `ubah_section`, `ubah_subsection`, `ubah_lecture`, `pasang_kuis` ×2
  (kedua menimpa quiz existing), `ubah_artikel`, `buat_kupon` +
  `ubah_kupon` + `tandai_kupon_terpakai` ×2 — semua 17 situs katalog
  terverifikasi baca-ulang.
- `tests/audit_update_belajar.rs` — alur penuh: `enroll`, `simpan_posisi`
  ×2, `simpan_catatan` ×2, `nilai_esai`, `tandai_selesai` (+progres 100%),
  `buat_tugas`/`ubah_tugas`, `kumpul_tugas` esai ×2 + `nilai_pengumpulan`,
  `kumpul_tugas` mcq ×2 (salah→benar), `terbitkan_sertifikat` →
  `klaim_render` → `gagalkan_render` → `selesaikan_render` — semua 11 situs
  belajar terverifikasi baca-ulang.
- `tests/audit_update_sosial.rs` — `simpan_ulasan` + `balas_ulasan`, baca
  ulang `reviews.mentor_reply/replied_at`.

## Verifikasi (`apps/lms`)

- `cargo test`: **333 passed, 0 failed, 6 ignored** (329 lama + 4 test audit
  baru; ignored = 5 performa katalog + 1 roundtrip MinIO media, sama
  seperti sebelum audit).
- `cargo clippy --all-targets -- -D warnings`: hijau.
- `cargo fmt --check`: hijau.
- Scan pasca-perbaikan: seluruh mutasi field model yang tersisa di modul
  terkait kini berada **setelah** `update!` pasangannya (penyamakan struct),
  tidak ada lagi mutasi-dulu pada instance yang sama.

## Keputusan + sisa risiko

- Situs aman di atas tidak diubah: aman menurut semantik docs (builder
  query tanpa perbandingan struct; instance tanpa mutasi pendahulu),
  sebagian sudah teruji DB oleh test lama (identitas OTP/SSO, smoke batch
  3). Tidak dibuat test baca-ulang khusus untuk jalur aman media/
  pengaturan/ai karena tidak ada situs yang diubah di sana.
- Penyeragaman struct sesudah `update!` dipertahankan (pola batch 3)
  sekalipun docs menyebut `update!` sudah menyamakan nilai in-memory —
  membuat maksud kode eksplisit dan tahan bila pemakai membaca struct pada
  jalur error cabang lain.
- Risiko sisa: pola berbahaya bisa direintroduksi modul baru — mitigasi
  permanen idealnya test DB-backed baca-ulang per aksi tulis (seperti 4
  berkas audit ini) atau lint kustom; di luar cakupan tugas ini.
