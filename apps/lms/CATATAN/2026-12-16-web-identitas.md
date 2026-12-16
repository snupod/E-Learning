# Web identitas + pengaturan — halaman Inertia (2026-12-16)

Halaman Inertia untuk modul identitas & pengaturan di atas actions existing.
Sumber lama `apps/web` read-only. Fondasi gelombang 0 (shared props
`auth.user`/`flash`, AppLayout default, AuthLayout, `types.ts`, `lib/utils.ts`)
tidak diubah; `src/routes/*`, `app.rs`, `types.ts`, Layouts, `package.json`,
`.env`, `Cargo.toml` tidak disentuh di hasil akhir (lihat Verifikasi soal
registrasi sementara). `npm run build` tidak dijalankan (integrator).

## File

Backend baru:

| File | Isi |
|---|---|
| `src/modules/identitas/handlers/halaman.rs` (+`pub mod halaman;` di `handlers/mod.rs`) | `routes_halaman`: login, register 2 langkah, verifikasi, lupa/atur ulang sandi, google redirect, logout, profil + ganti sandi, admin pengguna (+CSV). |
| `src/modules/pengaturan/handlers/halaman.rs` (file existing JSON; handler web ditambah di file yang sama, sufiks `_web`/nama beda) | `routes_halaman`: `/privasi`, `/ketentuan`, `/hubungi-kami` GET+POST, `/admin/audit-logs`. Tidak ada `pub mod` baru (modul `halaman` sudah terdaftar). |

Frontend baru (axios/store lama dibuang; props Inertia + `useForm`):

| File | Halaman |
|---|---|
| `resources/js/pages/Auth/Login.tsx` | `/login` (AuthLayout) |
| `resources/js/pages/Auth/Register.tsx` | `/register` langkah 1 |
| `resources/js/pages/Auth/RegisterKode.tsx` | `/register/kode` langkah 2 |
| `resources/js/pages/Auth/Verifikasi.tsx` | `/verifikasi` challenge generik |
| `resources/js/pages/Auth/KodeForm.tsx` | Komponen bersama form kode (bukan halaman; dipakai RegisterKode & Verifikasi) |
| `resources/js/pages/Auth/PasswordInput.tsx` | Komponen bersama input sandi lihat/sembunyi (port lama) |
| `resources/js/pages/Auth/LupaSandi.tsx` | `/lupa-sandi` langkah 1 pemulihan |
| `resources/js/pages/Auth/AturUlangSandi.tsx` | `/atur-ulang-sandi` langkah 2 |
| `resources/js/pages/Profil/ProfilSaya.tsx` | `/profil` (port ProfileForms lama) |
| `resources/js/pages/Admin/Pengguna.tsx` | `/admin/pengguna` (port TabUsers lama, tanpa modal) |
| `resources/js/pages/Admin/Audit.tsx` | `/admin/audit-logs` (port TabAudit lama + filter server) |
| `resources/js/pages/Public/SitePage.tsx` | Halaman situs by slug dari props (sanitasi allowlist lokal) |
| `resources/js/pages/Public/Contact.tsx` | `/hubungi-kami` (port Contact lama) |

## Rute + form (kontrak)

Identitas (`routes_halaman`, grup `web`):

| Rute | Handler | Form / perilaku |
|---|---|---|
| `GET /login` | `tampil_login` (`#[laravel::auth::page(login)]`) | Render `Auth/Login`. |
| `POST /login` | `masuk_web` (Throttle 5/mnt) | `email,password,remember`. Sukses: login sesi → intended aman / landing peran. Gagal: `invalid!(email)`. |
| `GET /register` | `tampil_register` | Render `Auth/Register`. |
| `POST /register` | `daftar_web` (Throttle 5/mnt) | `name,email,password` → kirim kode → redirect `/register/kode?challenge_id=&email=&expires_at=&resend_available_at=` + flash success. |
| `GET /register/kode` | `tampil_register_kode` | Query `token`/`challenge_id,email,expires_at,resend_available_at` → props. |
| `POST /register/kode` | `verifikasi_register` (Throttle 10/mnt) | `challenge_id,code` → akun jadi + sesi → intended/landing. |
| `GET /verifikasi` | `tampil_verifikasi` | Query `token` (alias `challenge_id`) + `email` → props. Nama rute `/verifikasi` (bukan `/verify` lama, bukan `/verifikasi-email`). |
| `POST /verifikasi` | `verifikasi_tantangan` (Throttle 10/mnt) | Sama dengan POST kode register (helper `verifikasi_lalu_masuk`). |
| `POST /verifikasi/kirim-ulang` | `kirim_ulang_web` (Throttle 5/mnt) | `challenge_id` → back + flash. Dipakai kedua halaman kode. |
| `GET /lupa-sandi` | `tampil_lupa` | Query `email` opsional → props. |
| `POST /lupa-sandi` | `kirim_kode_pulih` (Throttle 3/mnt) | `email` → `minta_pemulihan` (jawaban generik) → redirect `/atur-ulang-sandi?email=&challenge_id=` + flash `message` aksi. |
| `GET /atur-ulang-sandi` | `tampil_atur` | Query `email,challenge_id` → props. |
| `POST /atur-ulang-sandi` | `atur_sandi_web` (Throttle 5/mnt) | `email,challenge_id,code,new_password,new_password_confirmation` → sukses ke `/login` + flash; gagal `invalid!(code)`. Langkah periksa-kode terpisah lama tidak dipakai (POST langsung klaim kode). |
| `GET /google` | `google_web` | Redirect 302 ke `GET /auth/google` JSON existing (client id + nonce). |
| `POST /logout` | `keluar_web` (grup Authenticate) | `auth.logout()` + `inertia.clear_history()` → redirect `/login`. |
| `GET /profil` | `tampil_profil` (Authenticate) | Props `profil` = `actions::aman(user)` (camelCase DTO). |
| `PATCH /profil` | `ubah_profil_web` | `name,bio,avatar_url` (Sometimes) → back + flash success/error. |
| `POST /profil/ganti-sandi` | `ganti_sandi_web` | `current_password?,new_password,new_password_confirmation`; `periksa_ganti_sandi` → `auth.update_password` → `tandai_sandi_diatur`. Gagal sandi lama: `invalid!(current_password)`. |
| `GET /admin/pengguna` | `tampil_pengguna` (Authenticate + admin) | Query `role,q,page,limit` → props `pengguna{DaftarPengguna}`, `filters`. |
| `GET /admin/pengguna/export` | `ekspor_pengguna_web` | CSV BOM sama seperti JSON existing. |
| `POST /admin/pengguna` | `buat_pengguna_web` | `name,email,password,role(student/mentor)` → redirect daftar + flash; gagal `invalid!(email)`. |
| `PATCH /admin/pengguna/{id}` | `ubah_pengguna_web` | `role?,is_active?` per baris → back + flash. |

Pengaturan (`routes_halaman`, grup `web`):

| Rute | Handler | Perilaku |
|---|---|---|
| `GET /privasi` / `GET /ketentuan` | `privasi`/`ketentuan` → `tampil_site(slug)` | `ambil_halaman` → props `halaman` (Public/SitePage). Slug `tentang-kami` sengaja tidak dirutekan (spesifikasi tugas hanya dua slug ini). |
| `GET /hubungi-kami` | `tampil_kontak` | Render `Public/Contact`. |
| `POST /hubungi-kami` | `kirim_kontak_web` (Throttle `THROTTLE_CONTACT_LIMIT` bawaan 3, bucket `pengaturan-halaman-kontak`) | `name,email,organization?,topic,message` + `consent` UI (diabaikan server) → `kirim_kontak` → back + flash. |
| `GET /admin/audit-logs` | `daftar_audit_web` (Authenticate + admin 403) | Query `page,limit,action,target_type` → props `audit{DaftarAudit}`, `filters`. |

Pola error: gagal berfield jelas → `invalid!` (redirect back + error sesi
untuk `useForm`); gagal lintas field (register, profil, kontak, kirim ulang,
ubah pengguna) → `Redirect::back().with("error", pesan aksi)` (banner
`flash.error` shared props); sukses → `.with("success", …)`.

## Keputusan

- **Alur OTP dua langkah register**: POST `/register` memakai cabang
  *challenge* `actions::daftar(..., None)` — kode 6 digit dikirim aksi
  (`buat_tantangan`) dan nama/sandi tertunda tersimpan ter-hash di
  `email_challenges` — bukan `kirim_otp_daftar` (`auth_otps` purpose
  `register`) terpisah, karena OTP register tidak punya tempat menyimpan
  nama/sandi tertunda (alternatifnya sandi plaintext di sesi — ditolak).
  Hasilnya sama untuk pengguna: POST `/register` mengirim OTP, halaman
  `/register/kode` memverifikasinya. Ini juga alur UI lama Auth.tsx persis.
- **Nama rute `/verifikasi`**: halaman challenge generik (`?token=` alias
  `challenge_id`, kontrak actions `verifikasi_email(challenge_id, code)`)
  untuk tautan email/Google & kunjungan langsung (token bisa diisi manual).
  Kedua halaman kode berbagi komponen `KodeForm`; kirim ulang sama-sama ke
  `POST /verifikasi/kirim-ulang`.
- **Login intended per peran**: `Redirect::intended` hanya menerima fallback
  handler terdaftar, sedangkan landing (`/belajar`, `/mentor`, `/admin`)
  milik modul lain. Jadi handler membaca sesi `url.intended` framework
  (kunci internal 0.3.0, didokumentasikan di kode), hanya path-nya yang
  dipakai (origin dibuang → anti open-redirect), selain itu landing peran
  paritas `dashboardFor` lama. Parameter `next` eksternal SSO lama tidak
  diport. Tidak ada middleware `RedirectIfAuthenticated` (spesifikasi tidak
  memintanya; `#[auth::page(login)]` tetap dipasang agar `Authenticate`
  me-redirect tamu ke `/login`).
- **Input struct dipakai ulang** dari handler JSON existing
  (`Masuk`, `Daftar`, `VerifikasiEmail`, `KirimUlang`, `LupaSandi`,
  `AturUlangSandi`, `GantiSandi`, `UbahSaya`, `BuatPengguna`, `UbahPengguna`,
  `DaftarPenggunaQuery`, `KirimKontak`, `SaringanAuditQuery`) — tidak ada
  struct form baru kecuali query halaman. `Request` + `Valid` tidak bisa
  bersamaan: handler yang butuh sesi memakai `ValidRequest::into_parts`.
- **Avatar profil**: alur lama dipertahankan (presign `POST
  /api/media/presign-upload` kind avatar → PUT file → PATCH `/profil`
  `avatar_url=key`). Tampilnya memakai raw publik `/api/media/raw/<key>`
  untuk key non-http (playback presign lama tidak dipakai untuk `<img>`);
  URL http dipakai apa adanya. Presign tetap `fetch` (bukan axios) karena
  PUT ke storage eksternal memang di luar Inertia.
- **Textarea**: `<textarea>` polos ber-kelas lokal di Contact & ProfilSaya
  sesuai instruksi (tidak memakai/membuat `ui/textarea.tsx`). Catatan: file
  `components/ui/textarea.tsx` (dan `select.tsx`) muncul dari agen katalog
  paralel di tengah pengerjaan — halaman ini sengaja tetap polos;
  integrator boleh memigrasi nanti bila kontrak UI tunggal diinginkan.
  `<select>` juga polos lokal dengan kelas yang sama.
- **Admin tanpa sidebar/modal**: DashboardSidebar & modal konfirmasi
  (tambah/ubah peran lama) belum diport (fondasi menunda sidebar ke
  gelombang dashboard). Halaman Admin/Pengguna berbentuk kartu sehalaman:
  form tambah pengguna inline, select peran langsung PATCH per baris,
  tombol aktif/nonaktif langsung PATCH. Audit memakai filter server
  (aksi/tipe target) menggantikan pencarian lokal lama.
- **Kontak tujuan berubah**: form lama POST fetch ke HelpDesk eksternal;
  kini `POST /hubungi-kami` → actions pengaturan (simpan DB + email
  best-effort), sesuai spesifikasi.

## Integrasi (untuk integrator)

1. Daftarkan kedua `routes_halaman` ke grup `web` di `src/routes/web.rs`
   sebelum fallback (persis dua baris ini):

   ```rust
   crate::modules::identitas::handlers::halaman::routes_halaman(route);
   crate::modules::pengaturan::handlers::halaman::routes_halaman(route);
   ```

2. Kontrak dari fondasi yang kini terpenuhi: dropdown UserMenu
   `router.post('/logout')` → `POST /logout` di atas; item *Profil Saya*
   → `GET /profil`. Halaman auth memakai `(Page as ResolvedComponent).layout
   = AuthLayout` (cast tipe dibutuhkan TS; runtime sama dengan pola fondasi).
3. Setelah registrasi: `cargo test --test identitas_web` harus hijau tanpa
   perubahan (lihat Verifikasi), lalu `npm run build` oleh integrator.
4. Blocker dependensi yang terlihat dari sini: `npm run types:check` merah
   hanya oleh berkas agen paralel di luar wilayah ini
   (`resources/js/pages/Admin/Payout.tsx:73`, `pages/Ai/Tagihan.tsx:73` —
   `.transform(...).post(...)` bukan API v3); `batas_modul` merah hanya oleh
   modul belajar menyebut tabel katalog (`courses`, `lectures`) milik agen
   paralel. Keduanya bukan file gelombang ini — jangan sentuh dari sini.

## Blocker / catatan jujur

- **Google belum fungsional**: backend credential masih stub 503
  (keputusan gelombang identitas, lihat CATATAN identitas). Tombol Google
  di Login/Register hanya tautan ke `GET /google` → JSON konfigurasi
  existing, sesuai spesifikasi handler redirect; alur GIS credential
  (`GoogleSignIn` lama) tidak diport. Keputusan GIS-vs-redirect framework
  tetap milik koordinator.
- **Sanitasi SitePage**: `dompurify` tidak ada di `apps/lms` dan
  `package.json` di luar wilayah. `Public/SitePage.tsx` memakai sanitasi
  allowlist lokal via DOMParser inert (buang script/style/iframe/dll,
  atribut selain href/src http-relatif aman, alt/title). Ini pengganti
  sementara — integrator sebaiknya menambah DOMPurify dan menggantinya,
  dan/atau membatasi penulis halaman ke admin sungguhan (handler JSON
  `PATCH /admin/pages/{slug}` existing saat ini hanya `Authenticate`,
  blocker lama modul pengaturan, di luar cakupan tugas ini).
- **Langkah periksa kode pemulihan dihilangkan**: UI lama punya tahap
  `verifyPasswordResetCode` sebelum form sandi; spesifikasi dua halaman
  hanya mengirim kode lalu POST kode+sandi baru langsung (actions
  `atur_ulang_sandi` mengklaim atomik). Percobaan salah menghabiskan
  percobaan yang sama seperti alur aksi.
- **Countdown kode** hanya tampil bila props `expires_at`/
  `resend_available_at` ada (dari redirect register); kunjungan langsung
  ke `/verifikasi` menampilkan teks statis. Resend tidak memperbarui
  hitung mundur (props tidak berubah sesudah redirect back).
- **Role select baris admin** tidak terkonfirmasi modal dan tidak revert
  otomatis bila PATCH gagal server (hanya flash error); diterima sebagai
  deviasi tahap ini (lihat Keputusan).

## Verifikasi

- `cargo check --all-targets` — hijau.
- `cargo clippy --all-targets -- -D warnings` — hijau (semesta; sempat
  merah oleh berkas test agen paralel `tests/pembayaran_web.rs` di tengah
  jalan, hijau kembali setelah agen tersebut memperbaikinya).
- `cargo test --test identitas_web` — **3 passed**, tetapi dengan catatan
  proses: karena rute sengaja *belum* terdaftar (tugas integrator),
  registrasi dua baris di atas dilakukan **sementara** untuk menjalankan
  test lalu **dibatalkan** (`web.rs` hasil akhir tidak berisi baris
  identitas/pengaturan; baris belajar/sosial yang ditambah integrator
  paralel dibiarkan). Test hasil akhir setelah integrasi ulang harus
  diulang integrator.
- `npm run types:check` — bersih untuk semua berkas gelombang ini; merah
  global hanya oleh 2 error agen paralel di atas (`Admin/Payout.tsx`,
  `Ai/Tagihan.tsx`). `npm run build` tidak dijalankan (instruksi integrator).
- `rustfmt --check` pada 3 berkas Rust baru/diubah — bersih.
- `deviasi test (a)`: shared props fondasi mengirim `auth.user = null`
  untuk tamu (kunci ada, nilai null), jadi test menegaskan null via
  `satisfies`, bukan `missing("auth.user")` yang akan gagal.
