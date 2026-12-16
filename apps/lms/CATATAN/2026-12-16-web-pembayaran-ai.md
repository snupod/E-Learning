# Web pembayaran + ai (2026-12-16)

Handler halaman Inertia + halaman React untuk modul `pembayaran` dan `ai`.
Rute halaman **belum didaftarkan** ke `src/routes/web.rs` (wilayah integrator);
`npm run build` juga tidak dijalankan di gelombang ini (integrator).

## File

Backend baru:

- `src/modules/pembayaran/handlers/halaman.rs` (+`pub mod halaman` di
  `handlers/mod.rs`): `pub fn routes_halaman(route)`.
- `src/modules/ai/handlers/halaman.rs` (+`pub mod halaman` di
  `handlers/mod.rs`): `pub fn routes_halaman(route)`.
- `src/modules/pembayaran/actions.rs`: tambah `daftar_pendapatan_mentor`
  (50 baris ledger terbaru + total bruto/net) untuk halaman pendapatan.
- `handlers/payments.rs`/`handlers/payouts.rs`: `payment_dto`/`payout_dto`
  menjadi `pub(crate)` agar halaman memakai DTO yang sama (satu definisi).

Frontend baru (tanpa axios; props + `useForm`/`router`):

- `resources/js/pages/Pembayaran/PaymentFinish.tsx`
- `resources/js/pages/Admin/Pembayaran.tsx`
- `resources/js/pages/Admin/Payout.tsx`
- `resources/js/pages/Mentor/Pendapatan.tsx`
- `resources/js/pages/Ai/Workspace.tsx`
- `resources/js/pages/Ai/Tagihan.tsx`

Test: `tests/pembayaran_web.rs` (assembly aplikasi sendiri — lihat Integrasi).

## Rute (semua Authenticate kecuali dinyatakan)

Pembayaran (`pembayaran::handlers::halaman::routes_halaman`):

| Rute | Handler | Catatan |
|---|---|---|
| `GET /payment/finish` | `payment_finish` | **Publik** — lihat Keputusan guard |
| `GET /mentor/pendapatan` | `mentor_pendapatan` | mentor/admin (cek `pelaku`), ledger ringkas |
| `GET /admin/pembayaran` | `admin_pembayaran` | `daftar_pembayaran_admin` (admin di actions), filter `status,q,page,limit` |
| `GET /admin/payout` | `admin_payout` | `daftar_payout_admin` |
| `POST /admin/payout` | `payout_buat` | form `mentor_id,amount,bank_info` → `buat_payout_admin` |
| `POST /admin/payout/{id}/pay` | `payout_pay` | → `bayar_payout` |
| `POST /admin/payout/{id}/reject` | `payout_reject` | form `note` → `tolak_payout` |

POST payout selalu redirect ke `/admin/payout` dengan flash `success`/`error`
(session; dibaca AppLayout via shared props).

AI (`ai::handlers::halaman::routes_halaman`):

| Rute | Handler | Catatan |
|---|---|---|
| `GET /ai` | `workspace` | daftar sesi + sesi aktif `?sesi=` + usage; sesi tak dikenal → tanpa sesi aktif |
| `POST /ai/sesi` | `buat_sesi_halaman` | form `tool,title?` → redirect `/ai?sesi={id}` |
| `DELETE /ai/sesi` | `hapus_semua_halaman` | UI AI-Model mendukung bersihkan semua |
| `DELETE /ai/sesi/{id}` | `hapus_sesi_halaman` | UI AI-Model mendukung hapus per sesi |
| `POST /ai/sesi/{id}/pesan` | `tambah_pesan_halaman` | relay actions; galat (503 relay, 402 saldo/kuota) → redirect `/ai?sesi={id}` + flash `error` pesan domain, tidak pernah sukses |
| `GET /ai/billing` | `billing` | props `usage`, `products`, `orders` |
| `POST /ai/billing/checkout` | `checkout_halaman` | `productId,amount?`; `redirectUrl` → `inertia.location`, mock → back + flash sukses, galat → back + flash error |
| `POST /ai/billing/dev-settle` | `dev_settle_halaman` | paritas tombol dev AI-Model; form `orderId` |

Endpoint CSV/PDF existing tetap dipakai sebagai tautan biasa (bukan
navigasi Inertia): `/api/payments/mentor/earnings.csv`,
`/api/admin/payouts/export`, `/api/invoices/{order_id}/pdf` (muncul di
PaymentFinish + Admin/Pembayaran bila `invoice_number` ada).

## Keputusan

- **Guard PaymentFinish**: UI lama publik (`Shelled` tanpa `Guarded` di
  `apps/web/src/App.tsx`) tetapi `syncOrder` lama butuh login. Handler
  publik dengan guard wajar: tanpa login hanya `orderId`/`status` dari
  query redirect Midtrans (data yang dibawa URL itu sendiri) yang tampil;
  detail `payment` hanya dimuat bila login dan order miliknya via
  `actions::sinkronkan_order` (galat sync ditelan → fallback status query).
  Selama `pending`, halaman polling props tiap 3 detik (`usePoll`,
  pengganti `refetchInterval` lama) yang menjalankan sync yang sama.
- **Tidak ada halaman `/tagihan-saya`**: UI lama tidak punya; tagihan
  tampil sebagai kolom Invoice di daftar pembayaran (`Belajar.tsx` lama →
  tautan PDF per transaksi). Halaman admin/pembayaran + finish menautkan
  PDF dengan pola sama.
- **Mentor Pendapatan tanpa form payout**: UI lama Mentor hanya tombol
  unduh CSV pendapatan di dashboard — tidak ada permintaan pencairan.
  Halaman baru = ledger ringkas + total + tautan CSV existing.
- **Admin Payout halaman baru**: UI lama hanya punya tipe `AdminPayoutRow`
  (`apps/web/src/lib/api.ts`) tanpa halaman. Dibangun di atas actions
  existing (buat manual langsung paid / pay / reject + gate confirm).
- **AI: PATCH rename judul tidak dibuat** — backend actions mendukung,
  tetapi UI AI-Model tidak punya rename (tidak ada pemakai
  `PATCH /ai/sessions/{id}` di app AI). DELETE per sesi + hapus semua
  didukung UI AI-Model, jadi keduanya dibuat.
- **AI checkout mock/galat**: memakai `Inertia` extractor + `Session`
  (`session.flash` kunci `success`/`error` agar banner AppLayout membaca)
  lalu `inertia.back()` (referer = halaman Tagihan); hanya cabang
  `redirectUrl` yang keluar aplikasi via `inertia.location`.

### Fitur AI-Model yang sengaja tidak diport

Sumber dibaca di `C:\Users\dhrig\Documents\Projects\AI` — path instruksi
`Projects\AI-Model` tidak ada di mesin ini; proyeknya bernama `AI`.

Struktur AI: `App.tsx` (route `/`, `/callback`, `/billing/finish`,
`/upgrade`), `components/{Sidebar,Thread,Composer,BillingModal,
SettingsModal,SearchChatsModal,ThemeToggle,Toasts,ToolButtons,
AccountMenu,Hint}`, `pages/{BillingFinish,SsoCallback,UpgradePage}`,
`store/workspace-store`, `lib/{api,auth-store,token-store,config,...}`.
Kontrak API: sesi CRUD + pesan di `/api/ai/sessions*`, billing di
`/api/ai/billing/*`, tamu di `/api/ai/guest/message` (axios + SSO token).

Tidak diport (sengaja):

- **SSE/streaming: tidak ada di AI-Model** — `sendMessage` satu POST biasa
  menunggu balasan utuh. Tidak ada yang hilang.
- SSO callback + refresh token + auth-store: monolit memakai sesi cookie.
- Guest chat + kuota tamu per browser: instruksi tugas guest tanpa UI
  (route API publik tetap ada).
- `SettingsModal`/`ThemeToggle`/preferensi font/width/motion
  (`prefs-store`): preferensi perangkat, di luar AppLayout monolit.
- `SearchChatsModal` (Ctrl+K): diganti filter judul inline di sidebar
  Workspace (fungsional sama untuk daftar sesi).
- Optimistic UI + estimasi token/biaya di client (`workspace-store`,
  `estimateTokenBreakdown`): diganti respons server penuh (redirect +
  props); hitungan token di Tagihan dari usage server.
- `reasoning` toggle Composer: backend ai tidak menerima field itu
  (diabaikan lama pun) — tidak dikirim.
- Drag-drop lampiran + expand composer: lampiran dipertahankan sebagai
  pemilih berkas → metadata `{name,size}` saja (paritas payload lama;
  isi berkas memang tidak pernah dikirim AI-Model).
- `BillingFinish` AI-Model (`/billing/finish` app AI): callback Snap AI
  di `pembayaran::actions::mulai_checkout_ai` masih menunjuk
  `{AI_APP_URL}/billing/finish`. Lihat Integrasi butir 3.
- `UpgradePage` halaman penuh diganti `Ai/Tagihan` (isi sama: usage,
  langganan, topup+custom, ringkasan, dev-settle) + daftar riwayat order
  dari `orders_me` (AI-Model tidak menampilkan riwayat di UI-nya).

## Integrasi (wajib, di luar wilayah gelombang ini)

1. **`src/routes/web.rs`** — daftarkan kedua fungsi ke grup web:

   ```rust
   crate::modules::pembayaran::handlers::halaman::routes_halaman(route);
   crate::modules::ai::handlers::halaman::routes_halaman(route);
   ```

2. **Sederhanakan `tests/pembayaran_web.rs`**: hapus assembly
   `aplikasi_halaman()` (termasuk pendaftaran `routes_identitas` sementara
   dan `with_env("SESSION_DRIVER", "memory")`) dan pakai `Application`
   dari harness `#[laravel::test]`. Tanpa ini, setelah butir 1 test akan
   gagal "route registered twice". (Harness resmi memasang driver sesi
   memory; assembly manual tidak — sesi database lokal gagal SQL
   `as excluded` pada MariaDB mesin ini.)
3. **`AI_APP_URL`**: callback finish checkout AI masih
   `{AI_APP_URL}/billing/finish` (app AI terpisah). Pilihan integrator:
   pertahankan app AI untuk finish, atau arahkan route finish AI ke
   monolit (mis. alias ke `GET /ai/billing`) dan set `AI_APP_URL` ke
   origin LMS. Belum diputuskan di gelombang ini.
4. `npm run build` oleh integrator (dilarang di gelombang ini).
5. `types.ts`/`Layouts` tidak disentuh; tipe props halaman per berkas
   (pola skill). DTO pembayaran halaman memakai ulang `PaymentDto`/
   `PayoutDto` snake_case existing — jangan mengubah casing tanpa
   menyelaraskan kedua sisi.

## Verifikasi (di `apps/lms`, pohon saat verifikasi terakhir)

- `cargo check --all-targets` — hijau.
- `cargo clippy --all-targets -- -D warnings` — hijau (exit 0).
- `cargo fmt --check` — bersih.
- `cargo test --test pembayaran_web` — **2 passed**
  (`ai_billing_terautentikasi_render_props_dan_tamu_dialihkan`,
  `payment_finish_smoke_tamu_dan_terautentikasi`): tamu `/ai` +
  `/ai/billing` redirect; login → Inertia `Ai/Tagihan` (props
  usage/products/orders/auth.user) dan `Ai/Workspace`; tamu
  `/payment/finish?order_id=uji-123&transaction_status=pending` →
  Inertia `Pembayaran/PaymentFinish` status pending.
- `npm run types:check` — hijau. `npm run build` tidak dijalankan
  (instruksi integrator).

## Terblokir / catatan untuk integrator

- `src/routes/web.rs` sedang dirakit bertahap agen paralel saat
  pengerjaan (registrasi `routes_halaman` modul lain masuk-keluar);
  test gelombang ini lulus pada keadaan pohon terakhir (identitas
  terdaftar di assembly test, belajar+sosial terdaftar di web.rs).
  Setelah butir 1–2 integrasi, jalankan ulang test ini + `belajar_web`
  (assembly-nya juga belum mendaftarkan identitas — saat verifikasi
  terakhir ia gagal validasi auth page, di luar wilayah saya).
- Tidak ada blocker kontraktual di modul pembayaran/ai untuk halaman
  ini; semua handler tipis di atas actions existing.
