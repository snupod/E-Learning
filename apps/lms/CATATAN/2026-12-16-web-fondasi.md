# Web fondasi Inertia — gelombang 0 (2026-12-16)

Fondasi frontend agar gelombang halaman berikutnya bisa paralel tanpa konflik:
shared props middleware + tipe bersama, shell layout, util bersama, dependensi.
Handler halaman TIDAK dikerjakan di gelombang ini. Sumber lama `apps/web`
read-only, tidak diubah.

## Yang diport (asal → tujuan)

| Asal `apps/web` | Tujuan `apps/lms` | Catatan |
|---|---|---|
| `src/components/Header.tsx` | `resources/js/components/Header.tsx` | Disederhanakan sesuai kontrak: nav publik Katalog/Artikel/Kontak, "Belajar Saya" bila terautentik, panel mentor/admin kondisional. Dropdown Produk, AI/SSO, notifikasi, tema gelap, prefetch katalog dibuang. |
| `src/components/UserMenu.tsx` | `resources/js/components/UserMenu.tsx` | Dropdown akun: info user, Belajar Saya (student), Profil Saya → `/profil`, Buka Panel mentor/admin, Keluar → POST `/logout`. Tema + AccountDialog + store lama dibuang. |
| `src/components/Footer.tsx` | `resources/js/components/Footer.tsx` | Kolom internal saja; tautan eksternal ekosistem + SSO dibuang. |
| `src/components/ui/DropdownMenu.tsx` | `resources/js/components/ui/dropdown-menu.tsx` | Port Radix persis (shell lama memang memakainya); warna `var(--*)` → heks palet sama. |
| `src/components/ui/inputs.tsx` (Button) | `resources/js/components/ui/button.tsx` | Textarea/Select lama belum diport (tidak dipakai shell; tambah di gelombang yang butuh). |
| `src/components/ui/inputs.tsx` (Input, Label) | `resources/js/components/ui/input.tsx` | Disiapkan untuk gelombang Auth. |
| `src/lib/utils.ts` (cn, formatIDR, formatDuration) | `resources/js/lib/utils.ts` | `formatIDR` dipertahankan sebagai alias `formatRupiah`. Ditambah `formatTanggal`, `tanggalRelatif` (mengumumkan pola inline `toLocaleDateString('id-ID')` lama). |
| `src/pages/AdminArticleEditor.tsx` (`slugifyClient`) | `resources/js/lib/utils.ts` (`slugify`) | Algoritme persis sama. |
| `src/App.tsx` (pola `Shelled`) | `resources/js/Layouts/AppLayout.tsx` | Header + banner flash + main + Footer. |
| (baru, pola komponen Auth lama) | `resources/js/Layouts/AuthLayout.tsx` | Layout polos tengah untuk halaman auth; tanpa Header/Footer. |
| `src/lib/api.ts`, `auth-store.ts`, `sso.ts`, `theme.ts`, `catalog-query.ts` | — TIDAK diport | Sengaja: digantikan Inertia + shared props sesi. |
| `src/components/DashboardSidebar.tsx`, `AccountDialog.tsx`, `NotificationCenter.tsx`, `RichEditor.tsx` (tiptap), media/assistant dsb. | — TIDAK diport | Milik gelombang halaman/editor masing-masing. |

Warna: komponen lama memakai variabel CSS dari `globals.css` lama
(`var(--accent)` dll). Gelombang ini memakai nilai heks yang sama persis
inline per kelas Tailwind (mis. `--accent #2f57ef`, `--line #e6e3f1`),
karena `resources/css/app.css` di luar izin ubah gelombang ini dan tema
gelap tidak diport. Bila token bersama diinginkan, satu PR kecil ke
`app.css` pada gelombang tema — bukan blocker halaman.

Logo: `apps/lms/public/` belum punya `logo.png`; Header/Footer memakai
monogram teks "AI" (bukan `<img>` rusak). Ganti saat aset logo dipindah.

## Kontrak shared props + tipe

Sumber kebenaran: `src/http/middleware/handle_inertia_requests.rs:auto share`
dan `resources/js/types.ts` (satu definisi, impor dari sana).

- `name: string` — nama aplikasi (dipertahankan dari scaffold).
- `auth: { user: AuthUser | null }` — dari guard sesi
  (`request.user::<identitas::User>()`, guard terdaftar di `app.rs`).
  DTO dibangun manual `{id:number, name, email, role, avatarUrl:string|null}`:
  model identitas **men-serialize `google_subject`**, jadi User utuh
  TIDAK PERNAH di-dump ke props. `avatar_url` kosong di DB → `null`.
  `role`: `"student" | "mentor" | "admin"`.
- `flash: { success: string|null, error: string|null }` — dari session
  (`success`/`error`). Perhatian: ini prop bersama, berbeda dari field
  bawaan Inertia `page.flash` (untuk `inertia::flash`).
- `status: string|null` — session `status` (pola lama scaffold untuk
  notice expired-page/`Redirect::with`); dipertahankan.
- Akses di React (Inertia v3): shared props ada di `page.props`:
  `const { props } = usePage<PageProps>(); props.auth.user`.
  `PageProps` punya index signature `[key:string]: unknown` agar props
  halaman sendiri bisa ditambah tanpa konflik.
- Logout wajib redirect (share dibaca sebelum handler) — handler web
  `/logout` gelombang identitas-auth mengikuti pola docs authentication.

## Keputusan layout: default via resolve, timpa per halaman

`resources/js/app.tsx` memakai `resolve` Inertia v3: `import.meta.glob`
pages, lalu bila komponen belum punya properti `layout`, pasang
`AppLayout` sebagai layout persisten. Semua halaman (termasuk Welcome/Error
scaffold) kena default ini — kontrak tunggal, tidak ada daftar pengecualian.

Halaman yang butuh layout lain menimpa per halaman, resolve tidak menimpa:

```tsx
import AuthLayout from '../Layouts/AuthLayout';
Login.layout = AuthLayout;
```

## Dependensi ditambah (package.json + lock, izin khusus gelombang ini)

- `lucide-react ^1.93.0` — ikon shell (Header lama).
- `clsx ^2.1.1`, `tailwind-merge ^3.7.3` — `cn`.
- `@radix-ui/react-dropdown-menu ^2.2.4` — dropdown akun (port DropdownMenu lama).
- Tiptap DITUNDA ke gelombang editor artikel (AdminArticleEditor/RichEditor).
- Tidak ada dependensi lain yang dipasang diam-diam.

## Peta rute halaman (kontrak gelombang berikutnya)

Path lama dipertahankan bila masuk akal. "Handler pemilik" = modul pemilik
data/aksi; handler web Inertia-nya dibuat gelombang halaman masing-masing
di grup `web` (API lama di grup `api` tetap untuk aksi lain bila perlu).

| # | Halaman lama (`apps/web/src/pages`) | URL Inertia usulan | Modul pemilik handler |
|---|---|---|---|
| 1 | `Catalog.tsx` | `GET /courses` | katalog (`courses::index` data) |
| 2 | `CourseDetail.tsx` | `GET /courses/{slug}` | katalog (`courses::show`) |
| 3 | `Blog.tsx` | `GET /artikel` | katalog (`articles::index`) |
| 4 | `BlogPost.tsx` | `GET /artikel/{slug}` | katalog (`articles::show`) |
| 5 | `Bootcamp.tsx` | `GET /bootcamp` | katalog (kursus bootcamp) |
| 6 | `Auth.tsx` → `LoginPage` | `GET /login` (+`POST /login`), layout `AuthLayout`, guest-only | identitas |
| 7 | `Auth.tsx` → `RegisterPage` | `GET /register` (+POST OTP/daftar), layout `AuthLayout`, guest-only | identitas |
| 8 | `Verify.tsx` | `GET /verifikasi` | belajar (`certificates::verify`) |
| 9 | `SitePage.tsx` | `GET /privasi`, `GET /ketentuan` (slug) | pengaturan (`halaman::show`) |
| 10 | `Contact.tsx` | `GET /hubungi-kami` (+POST pesan) | pengaturan (`contact_messages`) |
| 11 | `PaymentFinish.tsx` | `GET /payment/finish` | pembayaran (`payments::mine`/`sync-*`) |
| 12 | `Belajar.tsx` | `GET /belajar` (auth) | belajar (`enrollments::mine`) |
| 13 | `Learn.tsx` | `GET /belajar/{courseId}` (auth; lama tanpa footer — wave ini putuskan prop `hideFooter` di AppLayout bila perlu) | belajar (`learning::course`/`lecture`) |
| 14 | `Mentor.tsx` (7 ekspor) | `GET /mentor`, `GET /mentor/kursus`, `GET /mentor/courses/{courseId}`, `GET /mentor/tanya-jawab`, `GET /mentor/ulasan`, `GET /mentor/peserta`, `GET /mentor/kupon` | katalog + belajar + sosial + pembayaran (per sub-halaman, data seeder katalog/belajar/sosial) |
| 15 | `Admin.tsx` → `AdminDashboard` | `GET /admin` (+sub-rute wave admin) | identitas + katalog + pengaturan + pembayaran + belajar admin |
| 15b | `AdminArticleEditor.tsx` | `GET /admin/artikel/baru`, `GET /admin/artikel/{id}` | katalog (`articles` admin; tiptap di gelombang editor) |

Catatan kontrak rute:

- `/` saat ini masih halaman scaffold Welcome (handler lama); halaman awal
  publik diputuskan wave katalog/landing (dulu redirect ke proyek Landing).
- `/profil` dulu redirect ke `/belajar`; kini dikontrakkan jadi halaman
  profil identitas (target dropdown akun). Handler POST web `/logout`
  juga milik wave identitas-auth (saat ini hanya API `POST /auth/logout`).
- Guard role di Inertia: server-side (Authenticate + cek role handler/
  `#[policy]`), bukan guard client seperti `RoleGuard` lama.

## Verifikasi

- `npm run types:check` — hijau.
- `npm run build` — hijau (Welcome/Error tetap ter-build sebagai page chunks).
- `npm run check:fix` (vp check: format+lint type-aware) — hijau; format
  ulang hanya menyentuh berkas gelombang ini.
- `cargo check --all-targets` — hijau.
- `cargo clippy --all-targets -- -D warnings` — hijau.
- `cargo fmt --check` — bersih sesudah `cargo fmt` (hanya middleware berubah).
- `cargo test --test welcome` — 1 passed (middleware share ikut terlatih
  pada jalur guest `auth.user = null`).
- `cargo test --test batas_modul --test batas_framework` — 12 + 3 passed
  (impor `modules::identitas` dari middleware http lolos penjaga modul).
- Dev server manual: TIDAK dijalankan — sesuai izin tugas (build+test
  cukup); Welcome termuat lewat route Inertia + layout default di build.
  Jalur user terautentik pada DTO belum terlatih test (belum ada rute
  halaman terautentik) — wave identitas-auth wajib menambah test
  `assert_inertia` untuk `auth.user` utuh dan `google_subject` absen.

## Kebutuhan gelombang berikutnya

1. Handler web + halaman Auth (login/register OTP, `/logout` POST,
   `/profil`) — modul identitas; pakai `AuthLayout`, `<Form>`/`useForm`.
2. Test feature shared props terautentik (guest + user, DTO aman).
3. Token tema di `resources/css/app.css` bila ingin var(--*) bersama
   (di luar izin gelombang ini) + aset logo.
4. `hideFooter` opsional AppLayout untuk Learn (paritas lama).
5. Tiptap + Textarea/Select/RichEditor port di gelombang editor artikel.
6. DashboardSidebar port di gelombang Mentor/Admin (layout dashboard
   terpisah dari AppLayout, jangan paksa AppLayout publik).
7. `NotificationCenter` port bila lonceng diinginkan (butuh props notifikasi/langganan).
