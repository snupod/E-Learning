# Login Google dan verifikasi email

Pendaftaran email/password sekarang mengembalikan challenge, bukan sesi login. Akun siswa baru dibuat setelah kode email benar. Login password untuk akun yang sudah ada tetap tersedia.

## Konfigurasi

1. Buat OAuth client bertipe **Web application** di Google Cloud Console, lalu isi `GOOGLE_CLIENT_ID` di `apps/api/.env`.
2. Tambahkan origin web ke **Authorized JavaScript origins**: `http://localhost:5173` untuk lokal dan origin HTTPS aplikasi untuk produksi. Jika memakai `127.0.0.1`, daftarkan origin tersebut juga. Alur popup Google Identity Services ini tidak memerlukan client secret atau redirect URI.
3. Isi `JWT_ACCESS_SECRET` dengan secret acak yang kuat; secret ini juga mengamankan hash kode email. Mengganti secret akan membatalkan kode yang masih berjalan.
4. Atur `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, dan `MAIL_FROM`. Untuk Mailpit lokal, gunakan port SMTP `1025`, `SMTP_SECURE=false`, dan baca email di `http://localhost:8025`. Mailpit hanya menangkap email lokal; pengiriman ke inbox sungguhan membutuhkan SMTP penyedia email.
5. Restart API setelah mengubah konfigurasi. Frontend mengambil client ID dari API, sehingga tidak memerlukan variabel `VITE_GOOGLE_CLIENT_ID`.

MongoDB membuat collection `email_challenges` beserta TTL index dan unique sparse index `users.googleSubject` melalui Mongoose. Jika auto-index dinonaktifkan di produksi, terapkan index tersebut melalui proses migrasi database sebelum merilis.

## Alur API

| Endpoint | Fungsi |
| --- | --- |
| `POST /api/auth/register` | Body `{name,email,password,role:"student"}`; kirim kode dan kembalikan `{requiresEmailVerification:true,challengeId,email,expiresAt,resendAvailableAt}`. Tidak menerbitkan token/cookie sesi. |
| `POST /api/auth/email/verify` | Body `{challengeId,code}`; kode benar membuat/menghubungkan akun, mengembalikan user/access token dan cookie refresh httpOnly. |
| `POST /api/auth/register/send-otp` | Kompatibilitas klien OTP sebelum registrasi: body `{email,name?}` mengirim kode. Lanjutkan ke `/api/auth/register` dengan tambahan `otp` enam angka; kode benar langsung membuat akun terverifikasi dan sesi, tanpa kode kedua. |
| `POST /api/auth/email/resend` | Body `{challengeId}`; ganti kode dan kembalikan challenge dengan waktu baru. |
| `GET /api/auth/google` | Kembalikan client ID dan nonce; simpan nonce pada cookie httpOnly. Client ID `null` berarti belum dikonfigurasi. |
| `POST /api/auth/google` | Body `{credential}`; verifikasi signature, audience, issuer, expiry lewat library resmi Google dan cocokkan nonce browser. Hasil berupa sesi atau challenge email. |

Kode memiliki enam angka, berlaku 10 menit, maksimal 5 percobaan total per challenge, dengan jeda kirim ulang 60 detik dan maksimal 5 pengiriman. Sesi challenge berlaku 30 menit; permintaan kirim ulang harus menyisakan 10 menit dalam sesi tersebut. Kode/challenge disimpan sebagai hash. Verifikasi mengklaim challenge secara atomik dan sekali pakai. Endpoint autentikasi juga dibatasi per IP melalui NestJS Throttler. Deployment beberapa instance perlu storage Throttler bersama; saat ini storage bawaan berada dalam memori setiap instance. Reverse proxy perlu meneruskan IP klien dengan konfigurasi trust proxy yang sesuai topologi deployment.

Pengguna baru Google mendapat role `student`. Gmail/Google Workspace baru dapat langsung masuk setelah token terverifikasi. Email Google dari penyedia pihak ketiga harus melewati kode email. Pengaitan Google ke akun lokal yang sudah ada selalu membutuhkan kode email; role dan password akun tersebut tetap dipertahankan. Login berikutnya menggunakan Google `sub` sebagai identitas tetap. Akun nonaktif tetap ditolak. Akun lama tidak dipaksa verifikasi ulang.

## Pengujian manual

1. Daftar dengan email baru. Pastikan belum ada sesi sebelum verifikasi. Ambil kode dari Mailpit/inbox, masukkan, dan pastikan masuk ke `/belajar`.
2. Coba kode salah, kode yang sudah dipakai, kode lewat 10 menit, dan 5 percobaan salah. Pastikan tidak ada sesi baru.
3. Kirim ulang setelah 60 detik. Kode lama harus ditolak, kode terbaru diterima. Percobaan salah tidak direset oleh pengiriman ulang.
4. Matikan SMTP lalu daftar. Harus muncul pesan pengiriman gagal dan tidak ada akun baru.
5. Login Google baru, keluar, lalu login ulang. Pastikan akun tidak duplikat dan role siswa.
6. Coba Google dengan email akun lokal yang sudah ada. Verifikasi kode email terlebih dahulu; setelah itu kedua metode masuk mengakses akun yang sama.
7. Nonaktifkan akun dari admin, lalu pastikan login Google ditolak.
8. Coba alur `next` menuju kursus atau aplikasi AI Tools; pastikan tujuan dilanjutkan setelah verifikasi.

Referensi: [setup client Google](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid), [verifikasi token di server](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token), [API tombol Google](https://developers.google.com/identity/gsi/web/reference/js-reference).
