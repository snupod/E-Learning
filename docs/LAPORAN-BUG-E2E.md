# Laporan Pengujian E2E Playwright & Daftar Bug

- **Tanggal:** 24 Desember 2026
- **Target:** `http://127.0.0.1:8123` (lingkungan lokal, MariaDB `lms-mariadb` + Redis `lms-redis`)
- **Alat:** Playwright (`playwright-core`) dengan Google Chrome headless (`1440×900`)
- **Status Perbaikan:** **Belum diperbaiki** (sesuai permintaan — laporan dokumentasi terlebih dahulu)

---

## Ringkasan Hasil

### 1. Smoke Check Halaman (36 rute)
- **Halaman Publik (Guest) — 13/13 PASS:** `/`, `/courses`, `/courses/kontrak-integrasi`, `/artikel`, `/bootcamp`, `/tentang-kami`, `/privasi`, `/ketentuan`, `/hubungi-kami`, `/verifikasi-sertifikat`, `/login`, `/register`, `/lupa-sandi` (semua HTTP `200`, 0 error).
- **Test User (`test@example.com`) — PASS:** Login redirect ke `/belajar`, `/sertifikat-saya`, `/profil` (`200`), proteksi RBAC `/admin` (`403 Forbidden` sesuai harapan), logout (`200`).
- **Admin & Mentor (`admin@lms.test`) — 18/18 PASS:** Login redirect ke `/admin`, seluruh halaman `/admin/*` dan `/mentor/*` mengembalikan HTTP `200` tanpa error JS/HTTP.

### 2. Pengujian Interaktif End-to-End (16 skenario)
- **Berhasil (PASS):**
  - Pencarian dari beranda (`"UI/UX"` → `/courses?q=UI%2FUX`) hanya menampilkan kursus yang relevan.
  - Detail kursus berbayar (`/courses/dasar-ui-ux-pemula`) menampilkan judul dan harga (`Rp 149.000`).
  - Verifikasi sertifikat dengan kode tidak valid (`INVALID-CODE-9999`) ditangani dengan baik tanpa HTTP `500`.
  - Login Student & Admin berjalan lancar.
  - Daftar kursus gratis (`Kontrak Integrasi`) berhasil mengarahkan ke `/belajar/1`.
  - `/belajar` menampilkan kursus yang sudah didaftarkan.
  - Course player (`/belajar/1`) menampilkan materi, tombol `Tandai Selesai` bekerja (`"Materi ditandai selesai."`).
  - Simpan catatan pribadi berhasil dan **tetap tersimpan setelah reload halaman**.
  - Halaman `/admin/audit-logs` dan `/mentor/courses/1` (course builder) termuat normal.

---

## Daftar Bug & Temuan (Belum Diperbaiki)

### [BUG-00] Fokus input di semua modal `<Dialog>` selalu loncat ke tombol `X` (`Tutup`) setiap 1 karakter
- **Prioritas:** **Kritis (Blocker UX / Input Data)**
- **Dampak:** Pengguna tidak bisa mengetik normal di form modal (hanya 1 karakter masuk, lalu fokus langsung berpindah ke tombol `X` / `aria-label="Tutup"`).
- **Terverifikasi via Playwright:**
  - **`/admin/pengguna` (Tambah Pengguna):** ketik `"abcde"` → isi input hanya `"a"`, `document.activeElement` berubah menjadi `<button type="button" aria-label="Tutup">`.
  - **`/admin/kategori` (Tambah Kategori):** ketik `"abcde"` → isi input hanya `"a"`, `document.activeElement` berubah menjadi `<button type="button" aria-label="Tutup">`.
- **Akar Masalah (Root Cause):**
  - Di `resources/js/components/ui/dialog.tsx` (baris 34–66), `useEffect` memiliki dependency `[open, onClose]` dan memanggil:
    ```tsx
    panelRef.current?.querySelector<HTMLElement>(SELEKTOR_FOKUS)?.focus();
    ```
  - Setiap kali user mengetik 1 karakter di controlled `<input>`, komponen induk re-render dan membuat referensi fungsi inline `onClose` baru → `useEffect` berjalan ulang → fokus dipindahkan lagi ke elemen fokus pertama di dalam modal, yaitu tombol `X` (`Tutup`).
- **Daftar file yang menggunakan `<Dialog>`:**
  - `resources/js/pages/Admin/Pengguna.tsx` (baris 142)
  - `resources/js/pages/Admin/Kategori.tsx` (baris 45, 151)
  - `resources/js/pages/Admin/Kupon.tsx` (baris 235)
  - `resources/js/pages/Mentor/Kupon.tsx` (baris 197)
  - `resources/js/pages/Mentor/Kursus.tsx` (baris 283)

---

### [BUG-01] `GET /api/enrollments/{id}` mengembalikan HTTP `403 Forbidden` pada halaman detail kursus
- **Prioritas:** Sedang (Fungsional / Network & Console Error)
- **Halaman:** `/courses/kontrak-integrasi` (saat user sudah login tetapi belum mendaftar kursus)
- **Langkah Reproduksi:**
  1. Login sebagai `test@example.com` / `password`.
  2. Buka `http://127.0.0.1:8123/courses/kontrak-integrasi` (sebelum menekan tombol **Daftar Sekarang**).
  3. Buka DevTools → Console / Network.
- **Perilaku Saat Ini:**
  - Browser mencatat error HTTP `403 Forbidden` untuk `GET http://127.0.0.1:8123/api/enrollments/1`.
  - Console menampilkan: `Failed to load resource: the server responded with a status of 403 (Forbidden)`.
- **Perilaku yang Diharapkan:**
  - Cek status pendaftaran kursus tidak memicu HTTP `403` di browser (mis. kirim status lewat Inertia props dari server, atau kembalikan `200` dengan payload status pendaftaran).

---

### [BUG-02] Sisa teks template aplikasi medis pada halaman `/hubungi-kami`
- **Prioritas:** Sedang (Konten / Copywriting)
- **Halaman:** `/hubungi-kami`
- **Temuan:**
  1. Kotak **Catatan** di sisi kiri menampilkan:
     > *"Jangan memasukkan data sensitif atau **data kesehatan pasien** ke formulir ini."*
  2. Placeholder textarea **Pesan** menampilkan:
     > *"Ceritakan kebutuhan Anda tanpa menyertakan **data pasien**"*
- **Perilaku yang Diharapkan:**
  - Teks disesuaikan dengan konteks platform LMS (mis. data pribadi/kata sandi/informasi pembayaran, bukan *data pasien*).

---

### [BUG-03] Breadcrumb duplikat `Panel Admin > Panel Admin` pada Course Builder
- **Prioritas:** Rendah (UI / Navigasi)
- **Halaman:** `/mentor/courses/1` (saat diakses oleh akun Admin)
- **Temuan:**
  - Breadcrumb di header menampilkan **`Panel Admin > Panel Admin`**.
- **Perilaku yang Diharapkan:**
  - Breadcrumb menampilkan konteks halaman yang benar, misalnya `Panel Admin > Kursus Saya > Kontrak Integrasi` (atau `Panel Mentor > Kursus Saya`).

---

### [BUG-04] Label tipe materi masih menampilkan nilai raw bahasa Inggris (`ARTICLE`)
- **Prioritas:** Rendah (UI / Lokalisasi)
- **Halaman:** `/belajar/1`
- **Temuan:**
  - Di atas judul materi *"Selamat datang"* ditampilkan label **`ARTICLE`** (bahasa Inggris), sementara seluruh UI lainnya menggunakan Bahasa Indonesia (*Tandai Selesai*, *Catatan pribadi*, *Diskusi materi*).
- **Perilaku yang Diharapkan:**
  - Tipe materi dipetakan ke Bahasa Indonesia (mis. `Artikel`, `Video`, `Kuis`, `Dokumen`).

---

### [BUG-05] Kursus `Kontrak Integrasi` berstatus `TERBIT` padahal checklist `BELUM LENGKAP`
- **Prioritas:** Rendah (Inkonsistensi Data / UX)
- **Halaman:** `/mentor/courses/1` (Course Builder)
- **Temuan:**
  - Kursus hasil seeder `Kontrak Integrasi` sudah berstatus **`TERBIT`** (tayang ke publik dan dapat didaftari siswa), tetapi panel *Kelengkapan Kursus* masih menampilkan **`BELUM LENGKAP — LENGKAPI ITEM DI ATAS`** (belum ada thumbnail, kuis, dan tugas/latihan).
- **Perilaku yang Diharapkan:**
  - Data seed memenuhi syarat kelengkapan minimum, atau status/penjelasan kelengkapan lebih jelas membedakan syarat publikasi dengan rekomendasi tambahan.

---

### [BUG-06] Pesan validasi checkbox wajib di `/hubungi-kami` masih berbahasa Inggris
- **Prioritas:** Rendah (UI / Lokalisasi)
- **Halaman:** `/hubungi-kami`
- **Temuan:**
  - Saat tombol kirim ditekan tanpa mencentang checkbox persetujuan, browser menampilkan tooltip native HTML berbahasa Inggris: `"Please check this box if you want to proceed."`.
- **Perilaku yang Diharapkan:**
  - Tampilkan pesan validasi kustom dalam Bahasa Indonesia (sejalan dengan seluruh antarmuka aplikasi).

---

### [NOTE-01] Beberapa input formulir tidak memiliki atribut `name`
- **Prioritas:** Rendah (Aksesibilitas / Autofill / Automasi)
- **Halaman:** `/hubungi-kami` dan `/profil`
- **Temuan:**
  - Input nama, email, organisasi, pesan di `/hubungi-kami` tidak memiliki atribut `name`.
  - Input nama dan email di `/profil` memiliki `name=""`.
- **Saran:**
  - Tambahkan atribut `name` yang deskriptif agar autofill browser, screen reader, dan pengujian E2E lebih andal.

---

### [NOTE-02] Catatan Skenario Pengujian (Bukan Bug)
- **Form `/hubungi-kami`:** Saat pengujian otomatis awal, submit tertahan oleh validasi native HTML (`"Please check this box if you want to proceed."`) karena checkbox persetujuan belum dicentang — perilaku ini valid.
- **Tab Course Builder (`/mentor/courses/1`):** Saat halaman dibuka, tab aktif default adalah **Detail Kursus**; daftar modul (`Pengantar`) berada di tab **Kurikulum & Kuis**.
- **Halaman `/admin/kategori`:** Tombol tambah berada di modal (`+ Tambah Kategori`), sehingga skrip awal tidak mengisi input modal.
- **Data uji lokal:** Selama pengujian E2E, akun `test@example.com` telah didaftarkan ke kursus `Kontrak Integrasi` (id `1`), 1 materi ditandai selesai, dan 1 catatan uji disimpan (`Catatan E2E Playwright - ...`).

