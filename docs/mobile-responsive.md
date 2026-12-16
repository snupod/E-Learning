# Perbaikan responsivitas LMS

PIC: Codex. Branch: `fix/mobile-responsive`.

## Perubahan

- Header memiliki menu mobile untuk kursus, artikel, AI Medical, panel pengguna,
  login/daftar, dan tema. Menu mendukung Escape, klik di luar, dan penutupan setelah navigasi.
- Logo dan nama aplikasi disusun lebih ringkas di layar kecil.
- Dashboard admin, mentor, dan editor artikel memakai susunan vertikal di mobile;
  sidebar desktop tetap berada di samping konten pada layar besar.
- Navigasi dashboard mobile dapat digeser dan menyediakan menu akun serta notifikasi.
- Tabel mentor/admin tetap dapat digeser di dalam panel. Kontainer tabel menjadi acuan
  posisi agar elemen di dalamnya tidak memperlebar viewport mobile.
- Dialog memakai lebar dan tinggi sesuai viewport dinamis. Navigasi akun tetap terlihat
  saat isi form digulir. Panel notifikasi dan toast dibatasi mengikuti lebar layar.
- Form bersama diberi minimum lebar yang dapat menyusut dan ukuran teks dasar 16px
  di mobile. Filter katalog memenuhi lebar layar kecil.
- Tab belajar dapat membungkus. Kolom materi dapat menyusut; teks panjang membungkus,
  sedangkan kode dan tabel materi dapat digeser secara lokal.
- Form pilihan tugas mentor, footer tablet, tinggi ruang live, dan editor artikel
  disesuaikan. Glow dekoratif landing dibatasi agar tidak menambah lebar halaman.

## Hasil pemeriksaan

**99 pemeriksaan layout browser lulus**, tanpa overflow horizontal halaman atau
exception JavaScript pada skenario yang diuji.

| Lebar viewport | Pemeriksaan lulus |
| --- | --- |
| 320 px | 20 |
| 375 px | 20 |
| 390 px | 20 |
| 768 px | 20 |
| 1280 px | 19 |

Cakupan: landing, katalog, detail kursus, daftar artikel, login, registrasi, kontak,
verifikasi sertifikat, menu mobile, review admin, notifikasi, tabel pengguna, tabel
harga AI, editor artikel, tabel mentor, dialog kursus, materi belajar dengan teks/kode/
tabel panjang, dashboard siswa, menu akun, dan dialog akun. Pada desktop tidak ada
pemeriksaan menu mobile karena navigasinya memakai menu desktop.

Interaksi menu publik, navigasi tab admin, dan menu akun dijalankan melalui input browser.
Escape dan penutupan menu setelah navigasi turut diperiksa.

- `npm -w apps/web run build`: berhasil.
- `npm -w apps/web run lint`: berhasil; warning lama pada React effects masih ada.
- `git diff --check`: berhasil.

## Menjalankan ulang

Gunakan web dev yang sudah berjalan pada port 5173, lalu jalankan dari root repository:

```powershell
node scripts/mobile-audit.mjs
```

Script menggunakan Node dan Microsoft Edge headless di Windows tanpa paket browser
tambahan. Script tidak menyalakan server web/API. Semua request API browser dicegat
dengan data contoh, sehingga pengujian layout tidak membuat akun atau mengubah data dev.
Laporan JSON disimpan di direktori temp `medivista-mobile-audit/report.json`.

Opsi lingkungan: `MOBILE_AUDIT_URL` untuk URL lokal, `MOBILE_AUDIT_BROWSER` untuk lokasi
binary browser, `MOBILE_AUDIT_OUT` untuk lokasi laporan, dan `MOBILE_AUDIT_WIDTHS`
untuk daftar lebar viewport yang dipisahkan koma.

## Batas verifikasi

Pengujian mengukur DOM/layout melalui Edge headless dengan data contoh; ini bukan
pengujian integrasi backend atau pemeriksaan visual manual seluruh halaman. Safari/iPhone
fisik, keyboard virtual, dan koneksi LiveKit nyata belum diuji. Perubahan ruang live
telah melalui build, tetapi belum diuji dengan sesi kamera/mikrofon aktif.

Status: Implementasi selesai di branch perbaikan; integrasi ke branch utama mengikuti
koordinasi penyelesaian PIC lain. Branch reindex sebelumnya tetap dipertahankan karena
belum digabung ke branch utama.
