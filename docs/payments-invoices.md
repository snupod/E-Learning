# Invoice setelah pembayaran dikonfirmasi

Invoice hanya diterbitkan setelah server menerima notifikasi Midtrans yang valid dengan status `settlement`, atau `capture` dengan `fraud_status=accept`. Checkout dan status `pending` tidak menerbitkan invoice.

## Konfigurasi Midtrans

1. Isi `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`, dan `MIDTRANS_IS_SANDBOX=true` di `apps/api/.env` untuk pengujian sandbox. Restart API setelah mengubahnya.
2. Di dashboard Midtrans, buka pengaturan konfigurasi dan isi **Payment Notification URL** dengan `https://domain-api-anda/api/payments/webhook`. Endpoint ini menangani pesanan kursus dan pesanan AI Tools berawalan `ai-`.
3. URL harus bisa diakses internet. Untuk pengembangan lokal, gunakan tunnel HTTPS menuju port API `3000` dan daftarkan URL tunnel tersebut. URL `localhost` tidak dapat dihubungi Midtrans.
4. Atur SMTP untuk pengiriman email sungguhan. Mailpit menyimpan email dan lampiran untuk pengujian lokal.

Referensi: [notifikasi HTTP Midtrans](https://docs.midtrans.com/docs/https-notification-webhooks) dan [status transaksi](https://docs.midtrans.com/docs/transaction-status-cycle).

## Perilaku aplikasi

- Server memeriksa signature SHA-512 dengan server key, nominal terhadap pesanan tersimpan, serta status dan hasil pemeriksaan fraud. Webhook ditolak jika server key kosong.
- Invoice mendapat nomor tetap dan unik per pesanan. Data pembeli, item, nominal, diskon, metode, dan tanggal pembayaran disalin saat penerbitan. Pengubahan profil atau produk setelah invoice dibuat tidak mengubah invoice tersebut.
- Invoice PDF dilampirkan pada email pembayaran berhasil. Email lama yang hanya berisi pemberitahuan digantikan oleh email invoice ini.
- Kolom **Invoice PDF** tersedia di riwayat transaksi siswa dan daftar pembayaran admin. `GET /api/invoices/:orderId/pdf` memerlukan sesi pemilik atau admin; akun lain mendapat 404. Unduhan tidak membuat invoice baru.
- Riwayat pesanan AI `GET /api/ai/billing/orders/me` menyertakan `invoiceNumber` untuk klien AI Tools. Klien dapat mengunduh melalui endpoint invoice yang sama dengan autentikasi API normal.
- Notifikasi berulang menggunakan invoice yang sama dan tidak mengulang pemberian akses/saldo yang sudah selesai. Proses pemberian akses/saldo yang gagal tetap ditandai untuk dicoba pada notifikasi berikutnya. Klaim pemrosesan berlaku dua menit; respons 503 meminta Midtrans mencoba lagi.
- Email yang gagal tidak membatalkan pembayaran atau akses pembelian. Antrean persisten dicoba setiap satu menit dan dilanjutkan setelah API restart. Klaim email berlaku lima menit untuk memulihkan proses yang terhenti.
- Respons webhook menunggu penyimpanan invoice, tetapi tidak menunggu pengiriman SMTP. Pengiriman pertama dimulai di latar belakang; antrean database memulihkannya jika proses terhenti.
- Jika SMTP sudah menerima email tetapi proses terhenti sebelum pencatatan sukses di database, percobaan berikutnya mungkin mengirim salinan email. Invoice dan nomornya tetap sama.
- Notifikasi pending/kedaluwarsa yang terlambat tidak menurunkan status lunas. Refund memperbarui status transaksi; invoice lama tetap menjadi bukti pembayaran historis, tanpa membuat invoice atau email lunas baru. Dokumen refund terpisah belum tersedia.
- Transaksi lama yang sudah lunas tidak diproses ulang pemberian akses/saldonya. Invoice belum dibuat massal untuk transaksi lama; notifikasi pembayaran valid yang diulang dapat menerbitkan invoice yang belum ada.
- `dev-settle` hanya tersedia pada mode pengembangan tanpa server key dan hanya untuk pesanan milik akun sendiri. Invoice mock diberi label **SIMULASI**.

Collection baru: `payment_invoices`. Pastikan unique index pada `orderId` dan `number` tersedia sebelum menerima webhook jika auto-index Mongoose dinonaktifkan. Collection langganan AI kini juga menyimpan daftar order yang sudah diterapkan untuk mencegah perpanjangan ganda setelah retry.

## Pemeriksaan

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run lint
```

Unit dan tes HTTP menggunakan pengganti database/SMTP. Uji sandbox Midtrans dan pengiriman ke inbox sungguhan memerlukan kredensial serta URL webhook publik.

Uji manual: buat checkout, pastikan belum ada invoice; selesaikan pembayaran sandbox, periksa email beserta PDF; unduh PDF dari riwayat; ulangi notifikasi yang sama dan pastikan nomor invoice tetap sama. Coba akses dari akun lain, nominal salah, serta kartu berstatus challenge. Matikan SMTP saat membayar, hidupkan kembali, dan pastikan email antrean akhirnya terkirim.
