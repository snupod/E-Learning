# Audit privasi percakapan

Tanggal: 12 November 2026. PIC: belum ditetapkan.

## Hasil pemeriksaan repositori

- API `/api/ai/sessions` menggunakan guard JWT global. Semua baca, ubah,
  hapus, tambah pesan, daftar, dan hapus massal dibatasi `userId` dari JWT.
  Admin tidak memiliki pengecualian untuk membuka sesi pengguna lain.
  ID milik akun lain mengembalikan 404; tanpa autentikasi mengembalikan 401.
- Validasi klaim JWT ditambahkan agar identitas pemilik kosong/tidak valid
  tidak mencapai filter database. `userId` dari body tidak dipakai.
- Seluruh respons API diberi `Cache-Control: private, no-store`,
  `X-Robots-Tag: noindex, nofollow, nosnippet`, `Referrer-Policy: no-referrer`,
  serta `Vary: Authorization, Cookie`, termasuk respons gagal autentikasi.
- Cache React Query dan state komponen dibuat ulang per akun. Respons HTTP
  dari sesi autentikasi lama ditolak, termasuk refresh yang selesai setelah
  pergantian akun. Logout membersihkan akun lokal sebelum menunggu jaringan.
- Token notifikasi tidak lagi dikirim sebagai query URL: stream menggunakan
  fetch dengan header Authorization. Backend menolak token query lama.
- Log seed tidak lagi mencetak password/email. Log kegagalan email tidak lagi
  mencetak penerima atau pesan error SMTP yang mungkin berisi kredensial.
  Log pencarian juga tidak lagi mencetak pesan error upstream mentah.
- Pencarian kode frontend tidak menemukan secret server yang ditanam langsung.
  Access token tetap di memori; penyimpanan browser yang ditemukan hanya untuk
  preferensi tema, sidebar, dan kecepatan video. DTO sesi tidak menyertakan
  data pengguna atau konfigurasi server. Ini bukan pemeriksaan histori git
  atau pemindaian secret pada infrastruktur produksi.
- Frontend LMS memakai metadata preview statis tanpa judul/pesan percakapan.
  Halaman selain daftar rute publik mendapat metadata noindex pada pembukaan
  URL dan navigasi SPA. Tidak ditemukan sitemap atau generator sitemap;
  tidak ada URL percakapan yang ditambahkan.

## Bukti pengujian

`npm.cmd -w apps/api test` menjalankan suite termasuk pengujian HTTP dengan
guard JWT, controller, dan service asli serta pengganti database di memori.
Kasus meliputi semua operasi tanpa token, pemilik yang sah, akses lintas akun
(termasuk admin), pemalsuan owner, isolasi daftar/hapus massal, header privasi,
dan penolakan token di URL notifikasi. Pengujian ini belum membuktikan perilaku
MongoDB atau CDN produksi.

Hasil lokal: 52 pengujian lulus dan `npm.cmd run build` berhasil. Tes klien
di `apps/web/test` dijalankan oleh konfigurasi Vitest API yang sama, termasuk
respons terlambat dan refresh selama pergantian akun. Lint berhasil dengan
peringatan. Pemeriksaan tipe API menyeluruh (`tsc --noEmit`) masih menemukan
kesalahan lama pada `auth.service.spec.ts`: pemanggilan konstruktor memakai
tiga argumen saat implementasinya memerlukan empat.

## Wajib diverifikasi sebelum publikasi

- [ ] Tetapkan PIC dan catat domain, versi rilis, serta hasil pemeriksaan staging.
- [ ] Selesaikan temuan frontend AI pada `D:/ai-medivista`.
  Pemeriksaan lanjutan menemukan kebocoran state saat ganti akun, respons
  terlambat setelah logout, dan refresh yang memulihkan autentikasi setelah logout.
  Lihat [audit frontend AI](./ai-frontend-privacy-audit.md). Port 5174 belum
  dapat dihubungi; uji browser dua akun dan hosting masih diperlukan.
- [ ] Pada frontend AI, gunakan noindex/nosnippet dari HTML awal dan header
  server; metadata Open Graph/Twitter, title, JSON-LD, dan preview harus generik.
  Jangan masukkan URL sesi pada sitemap. Jangan mengandalkan noindex untuk otorisasi.
- [ ] Konfigurasikan hosting frontend untuk mengirim `X-Robots-Tag: noindex,
  nofollow, nosnippet` dan `Cache-Control: private, no-store` pada rute privat.
  Metadata LMS saat ini dipasang lewat JavaScript; crawler tanpa JavaScript
  memerlukan header hosting atau HTML yang disiapkan server.
- [ ] Jalankan ulang uji dua akun menggunakan database staging asli. Pastikan
  respons API melalui reverse proxy/CDN tetap no-store, tidak ada cache override,
  dan tidak ada service worker yang menyimpan API/HTML privat. Bersihkan cache
  historis bila sebelumnya pernah menyimpan respons privat.
- [ ] Periksa log proxy/APM/hosting: jangan catat Authorization, Cookie,
  token SSO, request/response body percakapan, atau URL yang berisi token lama.
  Periksa bundle rilis dan secret environment; rotasi kredensial yang pernah bocor.
- [ ] Uji preview tautan dengan permintaan anonim dan bot media sosial di domain
  final; pastikan tidak memuat judul, pesan, atau nama lampiran percakapan.

Status: perbaikan pada repositori telah diterapkan; persetujuan publikasi belum
dapat diberikan sebelum pemeriksaan lingkungan dan frontend AI di atas selesai.
