# Audit frontend AI: privasi percakapan

Tanggal: 12 November 2026. Source diperiksa: `D:/ai-medivista`.
Pada audit awal belum ada file frontend AI yang diubah. Setelah aplikasi dinyalakan,
`localhost:5174/` dan `/callback?token=privacy-audit-placeholder` berhasil
diakses (HTTP 200). Keduanya mengirim `Cache-Control: no-cache`, tanpa
`X-Robots-Tag`, `Referrer-Policy`, meta robots, atau metadata Open Graph/Twitter.
Title generik. API `localhost:3000` dan `127.0.0.1:3000` menolak koneksi
(`ECONNREFUSED`), sehingga pengujian API lokal belum dapat dilanjutkan.
Hasil reproduksi di bawah berasal dari source
dan eksekusi modul asli menggunakan Vite SSR dengan adapter HTTP simulasi.
Pengujian memakai data sintetis, bukan percakapan pengguna.

## Temuan yang menghalangi publikasi

### 1. Tinggi: percakapan akun lama bertahan saat identitas berganti

`src/lib/auth-store.ts:27` (`setAuth`) dan `:70` (`exchange`) mengganti akun
tanpa mereset workspace. `src/components/Thread.tsx:72` merender pesan dari
workspace tersebut, tanpa memverifikasi identitas pemilik terhadap akun aktif.
Reproduksi: isi sesi akun A, panggil `setAuth` untuk B; akun aktif menjadi B
sementara ID sesi aktif dan isi pesan masih milik A.

Perbaikan yang dibutuhkan: satu alur pergantian identitas yang membersihkan
workspace dan state komponen/draf, serta menolak pekerjaan dari identitas lama.

### 2. Tinggi: respons terlambat memulihkan data setelah logout/reset

`src/store/workspace-store.ts:97` dan `:107` langsung menulis hasil request
ke store. `reset` pada `:340` hanya menghapus nilai saat ini. Interceptor
`src/lib/api.ts:46` menerima semua respons sukses tanpa memeriksa sesi akun.

Reproduksi dengan Promise tertunda: jalankan `loadSessions`, panggil
`auth.clear()`, lalu selesaikan request lama. Status tetap guest tetapi judul
privat A kembali ke daftar sesi; Sidebar merender daftar itu tanpa syarat login.
Pengujian `openSession` yang sama memulihkan objek pesan privat ke memori;
pada kasus tersebut ID aktif tetap null, sehingga hasil ini sendiri bukan bukti
pesan langsung terlihat oleh guest.

Perbaikan yang dibutuhkan: batalkan request dan gunakan versi identitas untuk
memvalidasi seluruh hasil sukses, gagal, retry, serta mutasi store asinkron.

### 3. Tinggi: refresh terlambat dapat membatalkan efek logout

`src/lib/auth-store.ts:45` (`boot`) menyimpan token dan menandai authed setelah
request selesai tanpa memeriksa apakah logout/pergantian akun terjadi selama
menunggu. `src/lib/api.ts:32` juga menulis hasil refresh tanpa pemeriksaan itu.
Logout sendiri menunggu request jaringan sebelum membersihkan lokal (`:81`).

Reproduksi: mulai boot dengan refresh token A, tahan respons, panggil clear,
kemudian selesaikan respons boot. Status menjadi authed kembali dan refresh
token kembali tersimpan. Tidak memanggil endpoint produksi pada reproduksi ini.

Perbaikan yang dibutuhkan: bersihkan identitas lokal segera saat logout dan
tolak hasil refresh/SSO yang bukan milik versi sesi aktif.

## Temuan lain

- **Sedang — noindex belum ada.** `index.html` tidak memuat robots/noindex,
  no-referrer, Open Graph, atau Twitter metadata. Konfigurasi Vite tidak
  menetapkan header privasi. Tidak ditemukan sitemap/generator sitemap.
  Title saat ini generik dan tidak ada kode yang memasukkan isi percakapan ke
  metadata; belum ada bukti isi chat bocor lewat preview. Tambahkan noindex
  pada HTML awal serta header hosting, dengan preview generik yang eksplisit.
- **Sedang — token autentikasi persisten dapat dibaca JavaScript.**
  `src/lib/token-store.ts:6` menyimpan refresh token pada localStorage
  `aitools_rt`. Ini bukan bukti eksfiltrasi, tetapi memperbesar dampak XSS
  dan membuat sesi bertahan pada profil browser bersama. Pertimbangkan cookie
  HttpOnly lewat backend pada origin aplikasi, dengan rancangan SSO yang sesuai.
- **Sedang — token SSO tertinggal pada URL selama callback.**
  `src/pages/SsoCallback.tsx:23` membaca query token, tetapi baru mengganti URL
  setelah exchange dan pemuatan riwayat/usage selesai (`:33`); jalur gagal
  dapat meninggalkan token pada URL. Tidak ada kebijakan no-referrer di HTML.
  Bersihkan query segera setelah dibaca; redaksi query callback pada log proxy.
  Token sekali pakai mengurangi risiko pemakaian ulang, bukan paparan URL/log.

## Pemeriksaan yang tidak menemukan kebocoran langsung

- Percakapan dibuka melalui API `/ai/sessions/:id`, bukan rute publik detail
  chat. Autentikasi dan kepemilikan server tetap wajib; hasil pengujian backend
  dicatat dalam `conversation-privacy.md`.
- Source frontend yang diperiksa tidak mencetak chat/token melalui console.
- Nama konfigurasi `.env` hanya `VITE_LMS_API_URL` dan `VITE_LMS_WEB_URL`;
  tidak ditemukan konfigurasi secret server di sana.
- Pesan ditampilkan dengan escaping HTML. Riwayat chat berada di memori Zustand;
  tidak ditemukan persistensi chat ke localStorage, IndexedDB, atau service worker.

## Batas verifikasi

Empat reproduksi menggunakan modul asli dan HTTP adapter simulasi berhasil
memunculkan kegagalan privasi: pergantian akun, respons detail terlambat,
respons daftar terlambat, dan refresh terlambat. Ini bukan uji browser penuh,
uji dua akun ke MongoDB asli, atau pemeriksaan header CDN/hosting. Header
frontend development telah diperiksa langsung seperti dicatat di awal laporan.

Status: frontend AI belum memenuhi kriteria privasi pra-publikasi.

## Tindak lanjut: perbaikan login SSO

Perbaikan login diterapkan setelah laporan redirect berulang dan HTTP 400
pada exchange. Body `{ "token": "undefined" }` mereproduksi panjang request
21 byte dan respons validasi 83 byte yang dilaporkan. Ini cocok dengan gejala;
payload browser pengguna tidak tersedia untuk memastikan nilai persisnya.

- LMS memvalidasi token dan URL callback sebelum navigasi. Pembuatan token
  hanya berjalan sekali untuk pemanggilan bersamaan; kegagalan berhenti dengan
  opsi retry, tanpa fallback membuka callback tanpa token.
- Callback AI menolak token hilang/tidak valid sebelum request exchange,
  membersihkan query token segera, dan berhenti pada pesan error jika gagal.
  Login ulang hanya dilakukan lewat tombol pengguna. Return path dibatasi ke
  rute lokal dan tidak boleh kembali ke callback.
- Boot refresh AI tidak lagi berjalan bersamaan dengan exchange pada callback.
  Boot biasa menggunakan satu promise saat efek diulang React StrictMode.
- Berkas AI yang berubah: `src/App.tsx`, `src/pages/SsoCallback.tsx`,
  `src/lib/sso-callback.ts`, `e2e/sso-callback.e2e.mjs`, dan script tes di
  `package.json`. Temuan privasi lain di atas masih perlu ditangani.

Validasi: 59 tes API/LMS, 10 tes frontend AI, pemeriksaan tipe AI, dan build
kedua frontend berhasil. Alur modul frontend LMS → proxy localhost:5173 →
API penerbit token → callback AI → API exchange juga berhasil dengan akun
sementara pada database lokal. Akun uji dan token terkait dibersihkan.
Pengujian terakhir memakai modul frontend asli via Vite SSR, bukan browser penuh.
