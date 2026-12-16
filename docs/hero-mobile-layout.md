# Perbaikan hero mobile

PIC: Codex. Branch: `fix/hero-mobile-layout`.

- Revisi disetujui pengguna: gambar disembunyikan di mobile
  dan tablet di bawah breakpoint 1024px. Hero memakai warna dasar tema tanpa foto latar.
- Desktop memakai dua kolom sama lebar hingga tepi layar: teks di separuh kiri dan
  gambar memenuhi lebar serta tinggi separuh kanan, tanpa saling menimpa.
  Gambar memakai `object-fit: cover` agar tidak gepeng; bagian di luar bingkai terpotong.
  Efek mask gradien pada tepi kiri memudarkan gambar ke warna hero.
  Variabel background gambar lama dihapus karena foto sekarang merupakan elemen tersendiri.
- Ukuran judul, paragraf, dan padding mobile dirapikan. Isi judul utama tetap sama.
- Tombol hero memenuhi lebar kolom dan disusun vertikal pada mobile.
- Keunggulan menjadi daftar rapi dengan bullet; setiap frasa tetap satu baris. Pada
  layar kecil daftar disusun vertikal, sedangkan layar besar memakai susunan horizontal.
- Perhitungan tinggi desktop mengikuti tinggi header 72px.

## Verifikasi

Build web, lint, dan `git diff --check` berhasil. Warning lint React effects sebelumnya
dan warning ukuran bundle masih ada di bagian yang tidak diubah oleh perbaikan hero.

Pemeriksaan hero mencakup tema terang/gelap, overflow halaman, gambar tersembunyi pada
mobile, posisi gambar di kanan tanpa overlap pada desktop, rasio asli gambar, fade,
dan setiap label keunggulan yang tetap satu baris. Ukuran yang diperiksa: 320, 375,
390, 768, 1024, 1280, dan 1440px.

Screenshot revisi pada mobile 390px dan desktop 1280px sudah diperiksa secara visual. Hasil
lokal tersedia di `tmp/hero-audit/`, yang diabaikan Git.

Untuk mengulang pengujian pada server dev yang sudah berjalan:

```powershell
$env:MOBILE_AUDIT_HERO_ONLY = '1'
$env:MOBILE_AUDIT_OUT = 'D:\medivista\tmp\hero-audit'
$env:MOBILE_AUDIT_SCREENSHOTS = '1'
node scripts/mobile-audit.mjs
```

Setelah selesai, hapus variabel tersebut dari sesi shell jika ingin menjalankan audit
layout seluruh halaman kembali. Pengujian memakai Edge headless dan fixture API;
tidak mengubah data aplikasi.
