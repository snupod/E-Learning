# Pembagian Task Perbaikan AI & LMS

Status awal: Belum dikerjakan

PIC: Isi nama masing-masing anggota tim

## Tujuan

Fitur inti dan bagian rumit sudah dikerjakan. Tim melanjutkan pengecekan gap, penyempurnaan tampilan, audit keamanan, dan perbaikan yang tersisa dengan mengikuti stack terbaru.

## Ringkasan pembagian

| Area | PIC | Status | Prioritas |
| --- | --- | --- | --- |
| UI/UX seluruh aplikasi | Belum ditentukan | Belum dikerjakan | Sedang |
| Fitur AI, logo, dan favicon | Belum ditentukan | Belum dikerjakan | Tinggi |
| Keamanan dan privasi percakapan | Belum ditentukan | Belum dikerjakan | Kritis sebelum publikasi |
| Reindex otomatis LMS | Belum ditentukan | Belum dikerjakan | Tinggi |
| Verifikasi dan integrasi | Semua PIC | Belum dikerjakan | Tinggi |

## 1. UI/UX — Rapikan tampilan

PIC: …

- [ ] Cek seluruh halaman dan perbaiki tampilan yang masih kurang.
- [ ] Cek responsivitas di desktop, tablet, dan HP.
- [ ] Rapikan konsistensi warna, font, spacing, tombol, dan form.
- [ ] Lengkapi tampilan loading, data kosong, error, dan notifikasi.
- [ ] Koordinasikan perubahan komponen bersama dengan PIC terkait.

Kriteria selesai: Halaman yang diperiksa dapat digunakan di berbagai ukuran layar, status interaksi jelas, dan tidak ada masalah tampilan yang menghambat penggunaan.

## 2. AI — Audit fitur dan identitas aplikasi

PIC: …

- [ ] Cek ulang alur AI dan catat gap yang masih ditemukan.
- [ ] Verifikasi kondisi limit pada semua model AI dan kondisi saldo habis.
- [ ] Pastikan pesan limit/saldo jelas, aplikasi tidak macet, dan pengguna tahu langkah berikutnya.
- [ ] Koordinasikan temuan limit/saldo dengan pemilik proyek karena bagian tersebut ditangani olehnya.
- [ ] Samakan logo dan favicon aplikasi AI dengan LMS menggunakan salinan aset dari LMS.
- [ ] Pastikan logo dan favicon tampil benar di halaman aplikasi dan tab browser.

Kriteria selesai: Alur AI dan kondisi gagal sudah diperiksa, gap ditindaklanjuti atau dilaporkan dengan jelas, dan identitas visual AI sesuai LMS.

## 3. Keamanan — Privasi percakapan dan kebocoran data

PIC: …

- [ ] Audit akses percakapan: pengguna hanya dapat membuka percakapan miliknya, termasuk melalui URL atau API langsung.
- [ ] Pastikan API key, token, kredensial, dan data sensitif tidak terekspos di frontend, respons API, atau log.
- [ ] Tambahkan metadata noindex untuk halaman percakapan privat dan keluarkan URL tersebut dari sitemap.
- [ ] Cek metadata preview agar isi percakapan tidak muncul saat tautan dibagikan.
- [ ] Cek cache dan penyimpanan agar data antar pengguna tidak tercampur.
- [ ] Verifikasi ulang privasi sebelum aplikasi dipublikasikan.

Catatan: Metadata noindex membantu mencegah pengindeksan. Privasi percakapan tetap harus dijaga dengan autentikasi dan pemeriksaan hak akses di server.

Kriteria selesai: Percakapan privat tidak dapat diakses tanpa izin, metadata tidak memuat isi percakapan, dan temuan kebocoran data sudah ditangani sebelum publikasi.

## 4. LMS — Otomatiskan reindex

PIC: …

- [ ] Telusuri penyebab reindex masih memerlukan tombol di panel admin.
- [ ] Buat reindex otomatis saat perubahan data yang relevan: tambah, ubah, hapus, atau publikasi.
- [ ] Pastikan proses tidak memberatkan permintaan pengguna; gunakan antrean atau background job jika diperlukan.
- [ ] Tangani kegagalan dengan retry dan pencatatan status.
- [ ] Pastikan hasil pencarian mengikuti perubahan data tanpa admin menekan tombol.

Kriteria selesai: Data pencarian diperbarui otomatis setelah perubahan yang relevan, dan kegagalan proses dapat diketahui serta dipulihkan.

## 5. Semua PIC — Verifikasi dan integrasi

- [ ] Cek ulang fitur terkait setelah perbaikan, termasuk alur gagal dan hak akses.
- [ ] Laporkan perubahan, cara pengujian, hasil, dan kendala yang tersisa.
- [ ] Setelah pekerjaan masing-masing PIC selesai, gabungkan branch satu per satu.
- [ ] Cek hasil setiap penggabungan sebelum melanjutkan merge berikutnya.
- [ ] Lakukan pengecekan lintas fitur setelah semua perubahan masuk.
- [ ] Hapus branch yang sudah berhasil digabung dan diverifikasi.
- [ ] Periksa status branch lama sebelum menghapusnya agar pekerjaan yang belum tergabung tetap aman.

## Aturan branch dan koordinasi

1. Gunakan branch baru untuk setiap perbaikan. Contoh: fix/ai-favicon, fix/chat-privacy, fix/lms-auto-reindex.
2. Ikuti stack terbaru yang sudah disiapkan pemilik proyek.
3. Sebelum mulai, laporkan PIC, task, branch, dan area/file yang akan disentuh.
4. Koordinasikan perubahan pada area yang sama dengan anggota yang sedang mengerjakannya.
5. Tim mengoordinasikan merge bertahap tanpa menunggu pemilik proyek yang menggabungkan.
6. Hapus branch setelah merge berhasil dan hasilnya sudah diverifikasi.

## Template laporan anggota

Salin bagian ini untuk setiap laporan.

- PIC: …
- Task: …
- Branch: …
- Area/file yang disentuh: …
- Status: Belum dikerjakan / Dikerjakan / Terhambat / Siap digabung / Selesai
- Perubahan: …
- Cara pengujian dan hasil: …
- Kendala atau kebutuhan koordinasi: …
- Status merge dan verifikasi: …

## Checklist penyelesaian proyek

- [ ] Semua gap yang ditemukan sudah diperbaiki atau dicatat untuk tindak lanjut.
- [ ] Tampilan sudah diperiksa di desktop dan perangkat mobile.
- [ ] Kondisi limit model AI dan saldo habis sudah diverifikasi.
- [ ] Logo dan favicon AI sesuai LMS.
- [ ] Privasi percakapan dan kebocoran data sudah diperiksa.
- [ ] Reindex LMS berjalan otomatis tanpa tombol admin.
- [ ] Semua perubahan sudah digabung bertahap dan diverifikasi.
- [ ] Branch yang selesai sudah dibersihkan.
