# Sinkronisasi pencarian LMS

PIC: Codex. Branch: `fix/lms-auto-reindex`.

Indeks Elasticsearch diisi otomatis setelah aplikasi selesai bootstrap. Event publish,
unpublish, enrollment, dan perubahan ulasan menyinkronkan kondisi terbaru kursus dari
MongoDB. Jumlah peserta disalin dari database agar event berulang tidak menghitung dua kali.

Sinkronisasi penuh berjalan kembali setiap `ES_SYNC_INTERVAL_MS` (default 60000 ms,
minimum 1000 ms; nilai tidak valid memakai default). Jeda dihitung setelah proses
sebelumnya selesai. Mekanisme ini memakai timer lifecycle tanpa dependensi tambahan.
Proses dalam satu instance diserialkan dan permintaan sinkronisasi penuh yang bersamaan
digabung. Request Elasticsearch memiliki timeout 10 detik.

Setiap putaran membersihkan dokumen kursus yang sudah dihapus atau tidak lagi published,
lalu memperbarui kursus published beserta nama mentor, kategori, dan statistiknya.
Kegagalan dicatat pada log dan dipulihkan pada putaran berikutnya dengan membaca ulang
MongoDB, sehingga pemulihan tetap berjalan setelah restart. Tidak ada penghapusan seluruh
indeks saat sinkronisasi; kegagalan write tidak dilaporkan sebagai keberhasilan.

Tombol reindex di panel admin dihapus. Endpoint admin yang sudah ada tetap tersedia
untuk pemeliharaan dan memakai sinkronisasi yang sama tanpa menghapus indeks.

## Batas operasional

- Perubahan lewat event biasanya terlihat setelah Elasticsearch refresh. Perubahan yang
  event-nya terlewat, perubahan nama mentor/kategori, dan pemulihan setelah gangguan mengikuti
  putaran berikutnya. Ini merupakan konsistensi eventual, bukan transaksi lintas database.
- Putaran penuh membaca seluruh kursus published ke memori dan memperbaruinya satu per satu.
  Sesuaikan interval dengan ukuran katalog; katalog besar memerlukan batching/outbox lanjutan.
- Serialisasi berlaku per instance. Banyak replica API menjalankan sinkronisasi masing-masing;
  belum ada distributed lock. Write memakai ID tetap dan kondisi DB terbaru untuk membatasi
  dampak event berulang. Perubahan bersamaan dipulihkan lagi pada putaran berikutnya.
- Tidak ada perbaikan mapping indeks lama secara otomatis. Perubahan mapping memerlukan migrasi tersendiri.

## Verifikasi

Unit test mencakup bootstrap indeks kosong, pemulihan Elasticsearch, pembersihan dokumen
stale, pembaruan metadata, event berulang, event terlewat, penggabungan job bersamaan,
kegagalan write, dan penghentian timer.

Hasil verifikasi lokal:

- Build API dan web berhasil.
- Sepuluh test sinkronisasi pencarian lulus, termasuk pembersihan lebih dari 500 dokumen
  dan pemulihan write event yang gagal.
- Lint berhasil; warning yang tersisa berada di bagian AI billing dan React effects
  yang tidak diubah dalam pekerjaan ini.
- API dev yang sudah berjalan merespons health check; MongoDB dan Elasticsearch sehat.
  Endpoint pencarian merespons, dengan total 0 pada saat pemeriksaan.
- Seluruh 41 unit test API lulus. Pengujian unit sinkronisasi memakai mock database dan Elasticsearch.

## Hasil end-to-end pencarian

Verifikasi saat ini memakai test e2e `search.e2e-spec.ts` (sudah dihapus bersama seluruh test lama).
Hasil: **10 test lulus**, durasi sekitar 15 detik pada pengujian lokal.

Pengujian melewati controller HTTP, autentikasi, service, MongoDB, event emitter, dan
Elasticsearch nyata. Database dan indeks sementara dibuat khusus untuk tiap eksekusi,
lalu dihapus pada teardown. Aplikasi test tidak memakai port server dev. Interval
sinkronisasi hanya di aplikasi test diubah menjadi 1 detik agar pengujian cepat.

Skenario yang lulus:

1. Kursus published ditemukan lewat pencarian teks tanpa reindex manual.
2. Filter kursus gratis.
3. Filter kategori.
4. Enrollment memperbarui jumlah peserta dan urutan popularitas.
5. Dokumen indeks yang dihapus dipulihkan otomatis.
6. Seluruh indeks test yang dihapus dibuat dan diisi kembali otomatis.
7. Perubahan nama kategori diteruskan otomatis ke hasil pencarian.
8. Unpublish menghilangkan hasil; edit dan publish ulang menampilkan judul terbaru.
9. Endpoint reindex admin untuk pemeliharaan tetap menghasilkan data yang sama.
10. Penghapusan kursus published menghilangkannya dari pencarian.

Fixture test lama disesuaikan: registrasi publik hanya membuat siswa, sedangkan mentor
dibuat lewat endpoint admin `/api/users`. Pemeriksaan sinkronisasi menggunakan polling
hasil, menggantikan jeda tetap yang rentan timing.

Batas cakupan: ini pengujian end-to-end API, bukan otomasi browser. Gangguan layanan
Elasticsearch sepenuhnya diuji melalui unit test; layanan dev tidak dimatikan. Warning
Mongoose tentang deklarasi indeks slug ganda pada SitePage/Article dan opsi `new` yang
deprecated masih muncul dari kode yang tidak diubah oleh pekerjaan ini.

Status: Implementasi dan verifikasi otomatis selesai di branch perbaikan. Integrasi
ke branch utama menunggu koordinasi penyelesaian pekerjaan PIC lain sesuai aturan tim.
