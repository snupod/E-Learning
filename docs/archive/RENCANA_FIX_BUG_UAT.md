# Panduan Teknis & Rencana Perbaikan Bug UAT — LMS Arjuna Insight

Sumber: [Laporan_A_UAT_Teknis_LMS_Arjuna_Insight.pdf](file:///c:/Users/zxmvz/AppData/Local/Temp/Laporan_A_UAT_Teknis_LMS_Arjuna_Insight.pdf) & [DAFTAR_TEMUAN_UAT.txt](file:///d:/medivista/DAFTAR_TEMUAN_UAT.txt)  
Tanggal Acuan UAT: Kamis, 19 November 2026  
Aturan Kerja: **Perbaikan dilakukan satu per satu (`1 bug = 1 commit`)** setelah verifikasi tipe TypeScript (`tsc`) dan pengujian terkait lulus.

---

## Ringkasan Peta Perbaikan

| ID | Prioritas | Area | Status Saat Ini | Target Commit |
| :--- | :--- | :--- | :--- | :--- |
| `BUG-01` | Critical (P0) | Public / Courses | **Dilewati** (ditangani moderasi Admin) | — |
| `BUG-02` | Critical (P0) | API / Enrollment & Certificate | **Selesai** (memerlukan semua materi, kuis lulus & tugas dinilai) | `fix(api): require all lectures, quizzes, and assignments before 100% completion and certificate issue (BUG-02)` |
| `BUG-03` | High (P0) | Student & Mentor / Learn | **Selesai** (tugas tampil di Learn & kuis bisa dibuat di kurikulum) | `feat(learn): render mentor quizzes and assignments in student learning room with submission and grading feedback (BUG-03)` |
| `BUG-04` | High (P1) | Mentor / Curriculum & Tugas MCQ | **Selesai** (`passScore` & `maxAttempts` di Tugas Pilihan Ganda + Panel Kuis) | `fix(quiz,mentor): add instructor passScore/maxAttempts controls and student quiz score summary with dynamic retries and Coba Lagi button (BUG-04, BUG-05, BUG-12)` |
| `BUG-05` | High (P1) | Student & API / Quiz & MCQ | **Selesai** (kunci disembunyikan selama ada percobaan + Tampilan Nilai & Coba Lagi) | `fix(quiz,mentor): add instructor passScore/maxAttempts controls and student quiz score summary with dynamic retries and Coba Lagi button (BUG-04, BUG-05, BUG-12)` |
| `BUG-06` | High (P1) | Auth & Web Session | Siap dikerjakan | `fix(auth): add refresh rotation grace window and keep login loading indicator active (BUG-06)` |
| `BUG-07` | Medium (P1) | API Performance & UI Skeleton | Sebagian di `d28e1a5`, siap diselesaikan | `perf(api,web): make non-critical emails non-blocking and add page loading skeletons (BUG-07)` |
| `BUG-08` | High (P1) | Mail & Branding | **Selesai** (template email OTP & pengirim default bermerek Arjuna Insight) | `fix(mail): rebrand email templates and default sender from MediVista to Arjuna Insight (BUG-08)` |
| `BUG-09` | High (P1) | Public Pages & Auth | **Selesai** (konten resmi default + tautan di form register) | `feat(pages): add default official content for Privasi, Ketentuan, and Tentang Kami and link from register form (BUG-09)` |
| `BUG-10` | High (P1) | Auth / Lupa Password | Siap dikerjakan | `feat(auth): add self-service forgot and reset password flow via email OTP (BUG-10)` |
| `BUG-13` | Medium (P1) | Landing & Public Catalog | Siap dikerjakan | `fix(landing): compute course count dynamically and deprioritize demo items on landing (BUG-13)` |
| `BUG-11` | Medium (P2) | Media Upload Validation | Siap dikerjakan | `fix(media): validate non-zero size and magic bytes for images and PDFs on client and server (BUG-11)` |
| `BUG-12` | Medium (P2) | Mentor & Student / File Material | **Selesai** (`materialDownloadable` & pembatasan toolbar PDF) | `fix(quiz,mentor): add instructor passScore/maxAttempts controls and student quiz score summary with dynamic retries and Coba Lagi button (BUG-04, BUG-05, BUG-12)` |
| `BUG-14` | Medium (P2) | Web Ecosystem Links | Siap dikerjakan | `fix(web): replace raw HTTP IP in ERM_URL with official HTTPS domain (BUG-14)` |
| `BUG-15` | Medium (P2) | Public Course Detail & Preview | **Sebagian selesai** (`Yang dipelajari` & `Prasyarat` di bawah `Deskripsi` pada pratinjau & detail; sisa durasi/jumlah modul publik) | `fix(learn,course-detail,mentor): display learnings and requirements below description in course preview and detail (BUG-15)` |
| `BUG-16` | Medium (P2) | Certificates & Verify | Siap dikerjakan | `fix(certificates): rebrand certificate PDF to Arjuna Insight with verify URL and auto-fill /verifikasi (BUG-16)` |
| `BUG-17` | Medium (P2) | Mentor Archive & Student Access | Siap dikerjakan | `fix(courses): preserve pre-archive status on unarchive and inform enrolled students cleanly (BUG-17)` |
| `BUG-18` | Medium (P2) | Admin / Users Form | Siap dikerjakan | `fix(admin): mask password field, update domain placeholder, and confirm role updates (BUG-18)` |
| `BUG-19` | Medium (P2) | Mentor / Tanya Jawab | Siap dikerjakan | `feat(mentor-qa): show lecture context links and answered history filter in mentor Q&A (BUG-19)` |
| `BUG-20` | Medium (P2) | Admin & Mentor Responsive | Siap dikerjakan | `fix(ui): fix mobile navigation drawer and responsive table overflow in Admin and Mentor panels (BUG-20)` |
| `BUG-21` | Medium (P2) | Accessibility (A11y) | Sebagian di `4b1ca90`, siap diselesaikan | `fix(a11y): add keyboard reorder controls, explicit form labels, and dropdown focus rings (BUG-21)` |
| `BUG-22` | Low (P3) | Konsistensi Label & Bahasa | Siap dikerjakan | `fix(i18n): standardize Indonesian status, role, and action labels across portal (BUG-22)` |
| `BUG-23` | Low (P3) | Admin / Moderation Feedback | Sebagian di `d28e1a5`, siap diselesaikan | `fix(admin): add approve/reject confirmation and toast and show rejectionNote on rejected tab (BUG-23)` |
| `BUG-24` | Low (P3) | Mentor / Editor 403/404 Handling | Siap dikerjakan | `fix(mentor): render access denied state instead of infinite skeleton on 403/404 course editor (BUG-24)` |
| `BUG-25` | Low (P3) | Belajar Saya & Avatar Dimension | Siap dikerjakan | `fix(student,profile): show course thumbnails in Belajar Saya and enforce minimum avatar dimensions (BUG-25)` |
| `TC-A08` | Requirement Gap | Admin / Laporan Peserta | Siap dikerjakan | `feat(admin): add per-student course progress report and CSV export in Admin panel (TC-A08)` |
| `TC-A07` | Requirement Gap | Admin / Cohort & Live Session | Menunggu konfirmasi scope PO | — |

---

## 1. Prioritas P0 — Blocker Peluncuran (Critical & High)

### `BUG-01` — Gambar kursus publik `[DEMO]` berisi screenshot halaman error Laravel yang membuka detail database
- **Status:** Dilewati (sesuai keputusan tim: thumbnail kursus akan diperiksa/dimoderasi langsung oleh Admin pada proses review & katalog).

---

### `BUG-02` — Kursus selesai 100% `"LULUS"` dan sertifikat terbit tanpa kuis/tugas
- **Akar Masalah:**
  - Di `apps/api/src/modules/enrollments/enrollments.service.ts` (`recompute` & `getProgress`), perhitungan `total` hanya menghitung `lectureModel.countDocuments({ courseId })` dan `done` hanya menghitung `progressModel.countDocuments({ completed: true })`.
  - Dokumen `Assignment` (koleksi `assignments`) dan `AssignmentSubmission` tidak masuk perhitungan kelulusan, dan `Lecture` bertipe `quiz` bisa ditandai selesai atau tidak diverifikasi status `passed: true` di `QuizAttempt`.
  - Di `apps/api/src/modules/certificates/certificates.service.ts` (`issue`), pengecekan hanya melihat `if (!enrollment.completedAt)`.
- **File yang Akan Diubah:**
  - `apps/api/src/modules/enrollments/enrollments.module.ts`
  - `apps/api/src/modules/enrollments/enrollments.service.ts`
  - `apps/api/src/modules/assignments/assignments.module.ts`
  - `apps/api/src/modules/assignments/assignments.service.ts`
  - `apps/api/src/modules/courses/courses.module.ts`
  - `apps/api/src/modules/courses/mentor-insights.service.ts`
  - `apps/api/src/modules/certificates/certificates.service.ts`
  - `apps/api/scripts/demo-data.mjs`
- **Cara Fix:**
  1. Daftarkan schema `Assignment` & `AssignmentSubmission` ke `EnrollmentsModule` dan `AssignmentSubmission` ke `CoursesModule`.
  2. Di `EnrollmentsService.markLectureComplete`, bila `lecture.type === 'quiz'`, wajibkan adanya `QuizAttempt` dengan `{ lectureId, userId, passed: true }` sebelum boleh selesai.
  3. Di `EnrollmentsService.recompute` dan `getProgress` (serta `MentorInsightsService.recomputeProgress`):
     - Hitung `lectures` (`id`, `type`) + `assignments` (`id`) untuk `courseId`.
     - Lecture non-quiz dianggap selesai bila ada di `LectureProgress` (`completed: true`); lecture `quiz` hanya dianggap selesai bila ada di `QuizAttempt` (`passed: true`); assignment dianggap selesai bila ada di `AssignmentSubmission` dengan `status: 'graded'`.
     - `total = lectures.length + assignments.length`; `done = completedLectures.length + gradedAssignments.length`; `percent = total === 0 ? 0 : Math.min(100, Math.floor((done / total) * 100))`.
     - Jika `percent < 100`, hapus/kosongkan `completedAt` (`$unset: { completedAt: 1 }`).
  4. Tambahkan `EnrollmentsService.recomputeByUserCourse(userId, courseId)` lalu panggil di `AssignmentsService.submit` (cabang MCQ otomatis) dan `AssignmentsService.gradeSubmission` (penilaian esai oleh mentor).
  5. Di `CertificatesService.issue`, panggil `const progress = await this.enrollmentsService.getProgress(userId, courseId)` dan tolak penerbitan bila `progress.total === 0 || progress.done < progress.total || progress.percent < 100`.
  6. Pada `apps/api/scripts/demo-data.mjs`, pastikan akun `'lulus'` memiliki submission `graded` pada seluruh tugas kursus agar data demo tetap konsisten.
- **Verifikasi:** `npx -w apps/api tsc --noEmit` + uji unit/E2E bahwa enrollment tidak bisa mencapai `100%` atau mengambil sertifikat selama masih ada kuis belum lulus atau tugas belum dinilai.
- **Commit:** `fix(api): require all lectures, quizzes, and assignments before 100% completion and certificate issue (BUG-02)`

---

### `BUG-03` — Kuis dan tugas buatan Mentor tidak tampil di halaman belajar; pengumpulan & penilaian tidak bisa diuji
- **Akar Masalah:**
  - Di `apps/api/src/modules/courses/curriculum.service.ts` (`createLecture`, L310), `if (dto.type === 'quiz')` masih melempar `BadRequestException('Kuis dibuat lewat endpoint quiz khusus')` sehingga pembuatan kuis baru via form Tambah Materi gagal.
  - Di `apps/web/src/pages/Learn.tsx`, halaman belajar siswa belum pernah memanggil `listStudentAssignments(courseId)` atau `submitAssignment`, sehingga tugas pilihan ganda dan esai yang dibuat Mentor tidak muncul di kurikulum maupun di kanvas belajar siswa.
- **File yang Akan Diubah:**
  - `apps/api/src/modules/courses/curriculum.service.ts`
  - `apps/web/src/pages/Learn.tsx`
  - `test/support/e2e-fixtures.ts`
- **Cara Fix:**
  1. Di `CurriculumService.createLecture`, hapus `BadRequestException` untuk `dto.type === 'quiz'` dan inisialisasi struktur `quiz` default (`passScore: 70`, `maxAttempts: 3`, `showAnswers: true`, 1 soal contoh) agar kuis langsung valid dan bisa diedit di `QuizPanel`.
  2. Di `Learn.tsx`:
     - Tambahkan query `listStudentAssignments(courseId!)`.
     - Perluas `SidebarLectures` dan `renderCurriculumAccordion` untuk menampilkan daftar tugas (`assignments`) di dalam unit (`subSectionId`), bab (`sectionId`), atau akhir kursus dengan indikator status (`Belum dikerjakan`, `Menunggu nilai`, `Dinilai`).
     - Perbarui `unitUnlocked(sub)` agar memperhitungkan tugas unit, dan sinkronkan hitungan total/progres item di header serta `Gambaran Umum`.
     - Buat komponen `<AssignmentRunner />` di dalam stage pemutar materi untuk menampilkan instruksi tugas, form Pilihan Ganda atau Esai (teks + upload lampiran file via `presignUpload`), dan menampilkan status terkirim, skor, serta umpan balik mentor setelah dinilai.
  3. Tambahkan mock endpoint `GET /api/assignments/course/:courseId` dan `POST /api/assignments/:id/submit` di `test/support/e2e-fixtures.ts`.
- **Verifikasi:** `npx -w apps/api tsc --noEmit`, `npx -w apps/web tsc -p tsconfig.app.json --noEmit`, dan uji E2E alur kirim tugas & lihat nilai setelah reload.
- **Commit:** `feat(learn): render mentor quizzes and assignments in student learning room with submission and grading feedback (BUG-03)`

---

## 2. Prioritas P1 — Alur Inti & Kepercayaan Publik

### `BUG-04` — Form kuis Mentor tidak punya batas nilai, jumlah percobaan, atau label jelas; error tombol simpan saat jenis `Kuis` / `Tugas`
- **Status:** Sebagian sudah dikerjakan di `d28e1a5`, sisa penyempurnaan di `Mentor.tsx`.
- **Akar Masalah:**
  - Di `apps/web/src/pages/Mentor.tsx` (`NewLectureForm`, L2797–2802), tombol `Simpan Materi` dinonaktifkan dengan syarat `(type !== 'article' && type !== 'tugas' && !file)` sehingga memilih jenis `Kuis` membuat tombol selalu terkunci (karena kuis tidak memerlukan upload file), dan memilih `Tugas` tetap meminta input `Judul materi`.
  - Di `QuizPanel` (L3062 & L3134–3147), input `passScore` dan `maxAttempts` hanya memakai atribut `title` tanpa `<label>` yang terlihat, dan `state` tetap `null` apabila `quizQuery.data` mengembalikan `null`.
- **File yang Akan Diubah:**
  - `apps/web/src/pages/Mentor.tsx`
- **Cara Fix:**
  1. Perbaiki kondisi `disabled` tombol `Simpan Materi` menjadi `((type !== 'tugas' && !title.trim()) || create.isPending || ((type === 'video' || type === 'file') && !file) || (type === 'tugas' && !pickedAssignment))`, dan sembunyikan kolom `Judul materi` saat `type === 'tugas'`.
  2. Di `QuizPanel`, tambahkan fallback `defaultQuiz` saat `quizQuery.isSuccess && !quizQuery.data` serta bungkus input `passScore` (`Batas nilai lulus (%)`) dan `maxAttempts` (`Maks. percobaan`) dengan label yang terlihat jelas.
- **Verifikasi:** `npx -w apps/web tsc -p tsconfig.app.json --noEmit` & `test/mentor/03-kurikulum-dan-materi.spec.ts`.
- **Commit:** `fix(mentor): enable quiz lecture creation in curriculum and clarify quiz pass score and attempt controls (BUG-04)`

---

### `BUG-05` — Kunci jawaban tampil setelah jawaban salah, padahal masih ada percobaan tersisa
- **Status:** Sebagian sudah dikerjakan di `d28e1a5`, sisa penyempurnaan API + UI.
- **Akar Masalah:**
  - `LearningService.attemptQuiz` (`apps/api/src/modules/learning/learning.service.ts` L278–294) tetap mengirimkan `correctIndex: q.answerIndex` di field `review` setiap kali `showAnswers === true`, walaupun siswa gagal (`!result.passed`) dan `attemptsLeft > 0`.
  - Komponen `QuizRunner` di `apps/web/src/pages/Learn.tsx` (L2321) selalu merender `✗ Salah · kunci: ...`.
- **File yang Akan Diubah:**
  - `apps/api/src/modules/learning/learning.service.ts`
  - `apps/web/src/pages/Learn.tsx`
  - `test/support/e2e-fixtures.ts`
  - `test/user/11-demo-perjalanan-lengkap-siswa.spec.ts`
- **Cara Fix:**
  1. Di `LearningService.attemptQuiz` (serta handler mock di `test/support/e2e-fixtures.ts`), hitung `revealAnswerKey = result.passed || attemptsLeft === 0`, lalu sertakan `correctIndex: q.answerIndex` hanya ketika `revealAnswerKey === true`.
  2. Di `QuizRunner` (`Learn.tsx`), tampilkan teks `· kunci: ...` hanya jika `typeof r.correctIndex === 'number' && (result.passed || result.attemptsLeft <= 0)`. Jika masih ada kesempatan mengulang, cukup tampilkan `✗ Salah`.
  3. Perbarui assertion pada percobaan ke-1 di `test/user/11-demo-perjalanan-lengkap-siswa.spec.ts` untuk memastikan teks `kunci:` tidak bocor sebelum percobaan habis/lulus.
- **Verifikasi:** `npx -w apps/api tsc --noEmit`, `npx -w apps/web tsc -p tsconfig.app.json --noEmit`, dan Playwright `10-sertifikat-dan-verifikasi.spec.ts` + `11-demo-perjalanan-lengkap-siswa.spec.ts`.
- **Commit:** `fix(quiz): hide answer key on failed quiz attempts while retries remain (BUG-05)`

---

### `BUG-06` — Sesi kadang hilang intermiten dan pengguna kembali ke Login; tombol Masuk tidak menampilkan loading
- **Akar Masalah:**
  - Di `apps/api/src/modules/auth/auth.service.ts` (`refresh`, L536), token refresh langsung dihapus (`await session.deleteOne()`) segera setelah dipakai. Bila 2 tab atau 2 proses paralel (mis. pratinjau + halaman utama) mengirim cookie refresh yang sama sebelum cookie baru tersimpan, permintaan kedua ditolak dengan `401 Sesi refresh tidak valid`, lalu interceptor frontend (`apps/web/src/lib/api.ts` L81) memanggil `onAuthFailed()` dan mengeluarkan user.
  - Di `apps/web/src/pages/Auth.tsx`, indikator loading tombol `Masuk` perlu bertahan selama mutasi + navigasi selesai.
- **File yang Akan Diubah:**
  - `apps/api/src/modules/users/refresh-sessions.schema.ts`
  - `apps/api/src/modules/auth/auth.service.ts`
  - `apps/web/src/lib/api.ts`
  - `apps/web/src/pages/Auth.tsx`
- **Cara Fix:**
  1. Tambahkan field grace window rotasi (`rotatedAt?: Date` / `replacedByTokens`) pada `RefreshSession` sehingga refresh token yang baru saja dirotasi dalam 15 detik terakhir tetap valid (grace period) untuk mencegah race condition antartab, alih-alih langsung dihapus detik itu juga.
  2. Di `apps/web/src/lib/api.ts`, pastikan `onAuthFailed` hanya dijalankan saat refresh gagal dengan status `401`/`403` (bukan error jaringan sementara) dan sinkronkan token antartab via event `storage` / `BroadcastChannel`.
  3. Di `Auth.tsx`, jaga tombol `Masuk` berstatus `disabled` dengan teks `"Memproses…"` sampai `finish()` selesai mengarahkan ke dashboard.
- **Verifikasi:** Uji unit `auth.service.spec.ts` (simulasi dua pemanggilan `refresh()` paralel dengan token lama yang sama berhasil dalam grace period) dan `npx -w apps/web tsc -p tsconfig.app.json --noEmit`.
- **Commit:** `fix(auth): add refresh rotation grace window and preserve login loading indicator (BUG-06)`

---

### `BUG-07` — Respons lambat pada aksi inti dan layar putih saat halaman dibuka
- **Status:** Sebagian skeleton Admin ditambahkan di `d28e1a5`.
- **Akar Masalah:**
  - Di `CertificatesService.issue` dan `EnrollmentsService.enroll` / `recompute`, pemanggilan `await this.mailerService.send(...)` dan notifikasi berjalan secara sinkron menahan response HTTP jika koneksi SMTP lambat (timeout di `MailerService` saat ini 15–30 detik).
  - Query database di beberapa endpoint (`MentorCoursesController.decorate`, `EnrollmentsService.recompute`) berjalan dalam loop sekuensial (`for ... await`) alih-alih batched/`Promise.all`.
- **File yang Akan Diubah:**
  - `apps/api/src/common/mail/mailer.service.ts`
  - `apps/api/src/modules/certificates/certificates.service.ts`
  - `apps/api/src/modules/enrollments/enrollments.service.ts`
  - `apps/api/src/modules/courses/mentor-courses.controller.ts`
  - `apps/web/src/pages/Admin.tsx`, `apps/web/src/pages/Mentor.tsx`, `apps/web/src/pages/Catalog.tsx`
- **Cara Fix:**
  1. Untuk pengiriman email/notifikasi non-kritis (`required = false` saat terbit sertifikat, welcome message, congrats message), jalankan secara asinkron non-blocking (`void this.mailerService.send(...).catch(...)`) agar endpoint tulis langsung mengembalikan hasil ke client.
  2. Ubah timeout default SMTP non-kritis agar tidak menggantung hingga 30 detik.
  3. Ubah loop `for (const row of rows) { await findById(...) }` di `MentorCoursesController.decorate` dan `EnrollmentsService.mentorParticipants` / `listMine` menjadi batch query `findByIds(...)` + `Map`.
  4. Pastikan halaman `/courses`, `/mentor`, dan `/admin/review` langsung merender skeleton card/tabel saat `isLoading`.
- **Verifikasi:** `npx -w apps/api tsc --noEmit` & `npx -w apps/web tsc -p tsconfig.app.json --noEmit`.
- **Commit:** `perf(api,web): make non-critical mail non-blocking, batch db lookups, and ensure loading skeletons (BUG-07)`

---

### `BUG-08` — Email verifikasi bermerek `"MediVista"` dan dikirim dari alamat fallback non-resmi
- **Akar Masalah:**
  - Pada `apps/api/src/modules/auth/auth.service.ts` (L415–456), HTML email OTP dan subjek masih menulis `"Pengguna MediVista"`, `"MediVista"`, dan `"Kode verifikasi email Medivista"`.
  - Pada `apps/api/src/common/mail/mailer.service.ts` L45, `apps/api/src/config/configuration.ts` L42, dan `.env.example` L61, fallback pengirim masih `'LMS <no-reply@lms.local>'`.
- **File yang Akan Diubah:**
  - `apps/api/src/modules/auth/auth.service.ts`
  - `apps/api/src/common/mail/mailer.service.ts`
  - `apps/api/src/config/configuration.ts`
  - `.env.example`
- **Cara Fix:**
  1. Ganti seluruh string `"MediVista"` / `"Medivista"` pada subjek & template email di `auth.service.ts` menjadi `"Arjuna Insight"`.
  2. Ubah default `mail.from` menjadi `'Arjuna Insight <no-reply@arjunainsight.id>'` di `configuration.ts`, `mailer.service.ts`, dan `.env.example`.
  3. *(Operasional server)* Set `MAIL_FROM`, `SMTP_HOST`, dan DNS SPF/DKIM/DMARC domain resmi pada server produksi.
- **Verifikasi:** `Select-String` tidak menemukan `"MediVista"` pada modul email & `npx -w apps/api tsc --noEmit`.
- **Commit:** `fix(mail): rebrand email templates and default sender from MediVista to Arjuna Insight (BUG-08)`

---

### `BUG-09` — Halaman Privasi, Ketentuan, dan Tentang Kami kosong (`"Konten halaman ini belum tersedia."`)
- **Akar Masalah:**
  - `PagesService.getBySlug` (`apps/api/src/modules/pages/pages.service.ts` L18–22) melempar `NotFoundException` jika dokumen `site_pages` di MongoDB belum dibuat, dan `SitePageView` (`apps/web/src/pages/SitePage.tsx` L29) menampilkan `"Konten halaman ini belum tersedia."`.
  - Form pendaftaran `/register` di `apps/web/src/pages/Auth.tsx` belum menautkan ke halaman `/ketentuan` dan `/privasi`.
- **File yang Akan Diubah:**
  - `apps/api/src/modules/pages/pages.service.ts`
  - `apps/web/src/pages/SitePage.tsx`
  - `apps/web/src/pages/Auth.tsx`
- **Cara Fix:**
  1. Tambahkan konten bawaan resmi (fallback default) untuk slug `privasi`, `ketentuan`, dan `tentang-kami` di `PagesService.getBySlug` dan `listAdmin` (bila koleksi DB belum memiliki entri tersebut), serta fallback serupa di `SitePageView`. Admin tetap dapat menimpanya kapan saja lewat menu Halaman Admin.
  2. Pada mode registrasi di `Auth.tsx`, tambahkan catatan persetujuan dengan tautan ke `/ketentuan` dan `/privasi`.
- **Verifikasi:** Buka `/privasi`, `/ketentuan`, `/tentang-kami`, dan `/register` via Playwright.
- **Commit:** `feat(pages): add default official content for Privasi, Ketentuan, and Tentang Kami and link from register form (BUG-09)`

---

### `BUG-10` — Tidak ada fitur `"Lupa password"`
- **Akar Masalah:**
  - Halaman `/login` di `apps/web/src/pages/Auth.tsx` belum memiliki opsi/tautan reset password, dan backend `AuthController`/`AuthService` belum memiliki endpoint lupa/reset password via OTP email.
- **File yang Akan Diubah:**
  - `apps/api/src/modules/auth/auth.schemas.ts`
  - `apps/api/src/modules/auth/auth.service.ts`
  - `apps/api/src/modules/auth/auth.controller.ts`
  - `apps/api/src/modules/auth/email-challenge.schema.ts`
  - `apps/web/src/lib/api.ts`
  - `apps/web/src/pages/Auth.tsx`
- **Cara Fix:**
  1. Tambahkan schema Zod `forgotPasswordSchema` (`{ email }`) dan `resetPasswordSchema` (`{ challengeId, code, newPassword }`) di `auth.schemas.ts`.
  2. Di `AuthService` & `AuthController`, tambahkan `@Public() @Post('forgot-password')` (membuat `EmailChallenge` dengan tujuan `'reset_password'`, mengirim kode OTP 6 digit ke email pengguna bila terdaftar tanpa membocorkan status akun ke pihak tak berwenang secara berlebihan) dan `@Public() @Post('reset-password')` (verifikasi OTP, hash `newPassword`, dan hapus semua sesi aktif user).
  3. Tambahkan fungsi `forgotPassword` & `resetPassword` di `apps/web/src/lib/api.ts`, serta tautan `"Lupa password?"` pada form `/login` di `Auth.tsx` yang menampilkan alur input email → verifikasi OTP + password baru.
- **Verifikasi:** Uji `auth.service.spec.ts` / `npx -w apps/api tsc --noEmit` & uji UI di `/login` via Playwright.
- **Commit:** `feat(auth): add self-service forgot and reset password flow via email OTP (BUG-10)`

---

### `BUG-13` — Konten publik belum siap: kursus `[DEMO]` sebagai unggulan, teks statis `"Saat ini tersedia satu program kursus"`
- **Akar Masalah:**
  - Di `apps/web/src/pages/Landing.tsx` L505 tertulis teks hardcoded `"Saat ini tersedia satu program kursus"` tanpa membaca jumlah aktual kursus terbit.
  - Query `featuredQ` di `Landing.tsx` L235–245 mencampur kursus `[DEMO]` dengan kursus produksi bila penandaan unggulan mencakup kursus demo.
- **File yang Akan Diubah:**
  - `apps/web/src/pages/Landing.tsx`
  - `apps/api/scripts/sanitize-public-media.mjs`
- **Cara Fix:**
  1. Di `Landing.tsx`, ambil total kursus terbit dari `listCatalog` agar teks `"Saat ini tersedia X program kursus..."` bersifat dinamis.
  2. Filter `featuredItems` agar jika ada kursus non-`[DEMO]` yang terbit/unggulan, kursus demo tidak menutupi program nyata di beranda publik.
  3. Tambahkan flag opsional `--archive-demo` pada `apps/api/scripts/sanitize-public-media.mjs` agar admin infrastruktur bisa mengarsipkan kursus/artikel berlabel `[DEMO]`/`Testing` sebelum peluncuran produksi.
- **Verifikasi:** `npx -w apps/web tsc -p tsconfig.app.json --noEmit` & uji landing Playwright.
- **Commit:** `fix(landing): make course count dynamic and prioritize non-demo courses on public landing (BUG-13)`

---

## 3. Prioritas P2 — Validasi, UX, Keamanan Form, & Aksesibilitas

### `BUG-11` — Validasi file lemah: file palsu `.jpg` diterima & merusak thumbnail; PDF `0 KB` diterima
- **Akar Masalah:**
  - `mediaUploadSchema` (`apps/api/src/modules/media/media.schemas.ts`) dan `Mentor.tsx` hanya membaca `file.type` / ekstensi tanpa mengecek header magic bytes, dan saat upload thumbnail gagal/rusak state tetap terpengaruh atau pesan error tidak informatif.
- **File yang Akan Diubah:**
  - `apps/web/src/lib/media.ts`
  - `apps/web/src/pages/Mentor.tsx`
  - `apps/web/src/components/ProfileForms.tsx`
  - `apps/api/src/modules/media/media.schemas.ts`
  - `apps/api/src/modules/media/media.service.ts`
- **Cara Fix:**
  1. Buat helper `validateUploadFile(file, kind)` di `apps/web/src/lib/media.ts` yang membaca 16 byte pertama file via `file.slice(0, 16).arrayBuffer()`, menolak file `size === 0` (`"File kosong (0 KB) tidak diperbolehkan"`), dan memeriksa magic bytes JPEG (`FF D8 FF`), PNG (`89 50 4E 47`), WebP (`RIFF...WEBP`), atau PDF (`%PDF-`) dengan pesan Bahasa Indonesia yang jelas.
  2. Panggil `validateUploadFile` sebelum memanggil `presignUpload` di `Mentor.tsx` dan `ProfileForms.tsx`; pastikan `thumbnailKey` lama dipertahankan jika validasi atau upload gagal.
  3. Di `apps/api/src/modules/media/media.schemas.ts` & `media.service.ts`, periksa ukuran minimum (`size >= 16`) serta validasi header bytes saat menerima buffer/verifikasi objek.
- **Verifikasi:** `npx -w apps/api tsc --noEmit`, `npx -w apps/web tsc -p tsconfig.app.json --noEmit`, & `apps/api/src/modules/media/media.service.spec.ts`.
- **Commit:** `fix(media): validate non-zero size and magic bytes for images and PDFs on client and server (BUG-11)`

---

### `BUG-12` — Opsi `"Izinkan siswa mengunduh file"` tidak tersimpan; larangan unduh tidak efektif
- **Akar Masalah:**
  - Di `apps/web/src/pages/Mentor.tsx` L2638–2645 (`NewLectureForm` cabang `type === 'file'`), `addLecture(...)` tidak mengirim `materialDownloadable: allowDownload` (malah tertulis di cabang `article` L2653).
  - Di `apps/api/src/modules/learning/learning.service.ts` L154–159 (`getLecture` cabang `type === 'file'` saat `lecture.materialKey` ada), nilai balik tidak menyertakan `materialDownloadable: Boolean(lecture.materialDownloadable)`.
  - Di `apps/web/src/pages/Learn.tsx`, viewer PDF `<iframe>` tidak menyembunyikan toolbar download ketika `!materialDownloadable`.
- **File yang Akan Diubah:**
  - `apps/web/src/pages/Mentor.tsx`
  - `apps/api/src/modules/learning/learning.service.ts`
  - `apps/web/src/pages/Learn.tsx`
- **Cara Fix:**
  1. Kirim `materialDownloadable: allowDownload` pada cabang `type === 'file'` di `NewLectureForm` (`Mentor.tsx`) dan pastikan sinkron juga pada `LectureEditor`.
  2. Tambahkan `materialDownloadable: Boolean(lecture.materialDownloadable)` pada objek return di `LearningService.getLecture` L154–159.
  3. Di `Learn.tsx`, ketika `!lecture.data.materialDownloadable`, tambahkan fragment `#toolbar=0&navpanes=0` pada `src` `<iframe>` PDF dan nonaktifkan klik kanan pada container pratinjau file.
- **Verifikasi:** `npx -w apps/api tsc --noEmit` & `npx -w apps/web tsc -p tsconfig.app.json --noEmit`.
- **Commit:** `fix(materials): persist materialDownloadable flag and restrict PDF viewer download controls (BUG-12)`

---

### `BUG-14` — Tautan e-RM menuju IP mentah lewat HTTP (`http://109.176.17.206:32200/`)
- **Akar Masalah:**
  - `apps/web/src/lib/constants.ts` L5 mendefinisikan `export const ERM_URL = 'http://109.176.17.206:32200/';` secara statis menggunakan protokol HTTP dan IP mentah.
- **File yang Akan Diubah:**
  - `apps/web/src/lib/constants.ts`
  - `.env.example`
- **Cara Fix:**
  1. Ubah `ERM_URL` menjadi `import.meta.env.VITE_ERM_URL ?? 'https://erm.arjunainsight.ai/'` dan `AI_TOOLS_URL` menjadi `import.meta.env.VITE_AI_TOOLS_URL ?? 'https://tools.arjunainsight.ai/'` (atau tetap dukung override HTTPS via env).
- **Verifikasi:** `npx -w apps/web tsc -p tsconfig.app.json --noEmit` & cek tautan di `Landing.tsx` + `Footer.tsx`.
- **Commit:** `fix(web): replace raw HTTP IP in ERM_URL with official HTTPS domain (BUG-14)`

---

### `BUG-15` — Detail kursus publik tidak menampilkan `"Yang dipelajari"` & `"Prasyarat"` Mentor; durasi/jumlah modul tidak akurat
- **Akar Masalah:**
  - `CoursesController.detail` (`apps/api/src/modules/courses/courses.controller.ts`) hanya menghitung/mengembalikan `lectures` tanpa mengikutsertakan `assignments` (tugas modul/akhir) dalam ringkasan kurikulum publik sehingga modul berisi tugas tampil `0 materi`.
  - Di `apps/web/src/pages/CourseDetail.tsx` (L107–108 & L305), bila materi bertipe artikel/kuis/tugas memiliki `durationSec === 0`, total menit menjadi `0` dan `"Estimasi belajar"` tampil `"—"`.
- **File yang Akan Diubah:**
  - `apps/api/src/modules/courses/courses.controller.ts`
  - `apps/web/src/pages/CourseDetail.tsx`
- **Cara Fix:**
  1. Di `CoursesController.detail`, sertakan jumlah/daftar ringkas tugas publik per modul & total tugas agar jumlah materi kurikulum akurat (materi + kuis + tugas).
  2. Di `CourseDetail.tsx`, tampilkan seluruh `learnings` & `requirements` asli kursus, hitung jumlah materi + evaluasi secara menyeluruh, dan gunakan estimasi durasi baca/latihan minimal per materi non-video saat `durationSec === 0` agar `"Estimasi belajar"` bermakna.
- **Verifikasi:** `npx -w apps/api tsc --noEmit` & `npx -w apps/web tsc -p tsconfig.app.json --noEmit`.
- **Commit:** `fix(course-detail): render mentor learnings/requirements and fix module count and study duration (BUG-15)`

---

### `BUG-16` — Klaim sertifikat tanpa umpan balik; desain sertifikat masih `"LMS Medroid"` tanpa URL verifikasi
- **Akar Masalah:**
  - `CertificatesService.issue` (`apps/api/src/modules/certificates/certificates.service.ts` L82) masih mengisi `platform: 'LMS Medroid'`.
  - `certificate-pdf.utils.ts` belum menampilkan URL verifikasi (`/verifikasi?code=...`) pada sertifikat PDF.
  - `Verify.tsx` belum membaca query string `?code=...` secara otomatis saat URL verifikasi dibuka.
- **File yang Akan Diubah:**
  - `apps/api/src/modules/certificates/certificates.service.ts`
  - `apps/api/src/modules/certificates/certificate-pdf.utils.ts`
  - `apps/web/src/pages/Learn.tsx`
  - `apps/web/src/pages/Verify.tsx`
- **Cara Fix:**
  1. Ganti `platform: 'LMS Medroid'` menjadi `'Arjuna Insight'` dan gunakan jabatan pembina/pelatih resmi pada template PDF di `certificate-pdf.utils.ts`, sekaligus mencetak URL verifikasi `${publicAppUrl}/verifikasi?code=${meta.code}` di footer sertifikat.
  2. Di `Learn.tsx` (`IssueButton`), tampilkan `toast.success` berisi nomor kode sertifikat + buka/unduh PDF dengan umpan balik jelas.
  3. Di `Verify.tsx`, inisialisasi state kode dari `useSearchParams()` (`?code=...`) dan otomatis verifikasi jika tersedia.
- **Verifikasi:** `npx -w apps/api tsc --noEmit`, `npx -w apps/api vitest run src/modules/certificates`, & Playwright `10-sertifikat-dan-verifikasi.spec.ts`.
- **Commit:** `fix(certificates): rebrand certificate PDF to Arjuna Insight with verify URL and auto-fill /verifikasi (BUG-16)`

---

### `BUG-17` — Arsip memutus akses peserta tanpa pesan; Batalkan Arsip mengembalikan kursus ke `DRAFT`
- **Akar Masalah:**
  - `CoursesService.archiveByMentor` (`apps/api/src/modules/courses/courses.service.ts` L477–503) mengubah status ke `'archived'` tanpa mencatat status sebelum arsip, dan `unarchiveByMentor` (L505–525) selalu mengembalikan ke `'draft'`.
  - Di `Belajar.tsx` / `Learn.tsx`, peserta yang sudah enroll tidak diberi banner info ketika kursus diarsipkan.
- **File yang Akan Diubah:**
  - `apps/api/src/modules/courses/course.schema.ts`
  - `apps/api/src/modules/courses/courses.service.ts`
  - `apps/api/src/modules/enrollments/enrollments.service.ts`
  - `apps/web/src/pages/Learn.tsx` & `apps/web/src/pages/Belajar.tsx`
- **Cara Fix:**
  1. Tambahkan field `archivedFromStatus?: CourseStatus` pada `Course` schema. Simpan status sebelum arsip di `archiveByMentor`, lalu pulihkan ke `archivedFromStatus ?? 'draft'` pada `unarchiveByMentor` (serta emit `'course.published'` jika kembali menjadi `'published'`).
  2. Sertakan status kursus pada daftar `enrollments/me` dan detail belajar sehingga peserta terdaftar tetap dapat meninjau materi dengan banner jelas `"Kursus ini sedang diarsipkan"`.
- **Verifikasi:** `npx -w apps/api tsc --noEmit` & `npx -w apps/web tsc -p tsconfig.app.json --noEmit`.
- **Commit:** `fix(courses): preserve pre-archive status on unarchive and inform enrolled students cleanly (BUG-17)`

---

### `BUG-18` — Password di form Tambah Pengguna terlihat (`type="text"`); placeholder MediVista; ubah role tanpa konfirmasi
- **Akar Masalah:**
  - Di `apps/web/src/pages/Admin.tsx` L511 tertulis `placeholder="budi@medivista.ac.id"`, L520 menggunakan `<Input type="text">` untuk password, dan L657 mengubah role user langsung tanpa konfirmasi.
- **File yang Akan Diubah:**
  - `apps/web/src/pages/Admin.tsx`
- **Cara Fix:**
  1. Ubah input password Admin di `Admin.tsx` menjadi `type={showPassword ? 'text' : 'password'}` dengan tombol toggle intip password.
  2. Ganti placeholder `"budi@medivista.ac.id"` menjadi `"budi@arjunainsight.id"`.
  3. Tambahkan `ConfirmDialog` sebelum menjalankan mutasi perubahan role (`patch.mutate`) pada tabel pengguna.
- **Verifikasi:** `npx -w apps/web tsc -p tsconfig.app.json --noEmit`.
- **Commit:** `fix(admin): mask password field, update domain placeholder, and confirm role updates (BUG-18)`

---

### `BUG-19` — Tanya Jawab Mentor tanpa konteks unit/materi dan tanpa riwayat jawaban
- **Akar Masalah:**
  - Halaman `/mentor/tanya-jawab` di `Mentor.tsx` hanya menampilkan daftar pertanyaan belum terjawab tanpa tautan/nama unit & materi serta tanpa filter untuk melihat pertanyaan yang sudah dijawab.
- **File yang Akan Diubah:**
  - `apps/api/src/modules/discussions/discussions.service.ts`
  - `apps/web/src/pages/Mentor.tsx`
- **Cara Fix:**
  1. Di `DiscussionsService`, perkaya response diskusi mentor dengan `lectureTitle`, `sectionTitle`, `subSectionTitle`, dan parameter filter status (`unanswered | answered | all`).
  2. Di `/mentor/tanya-jawab` (`Mentor.tsx`), tambahkan tab `Belum Dijawab`, `Sudah Dijawab`, `Semua`, dan tautan `"Buka Materi ↗"` ke `/belajar/:courseId?lectureId=:lectureId&preview=1`.
- **Verifikasi:** `npx -w apps/api tsc --noEmit` & `npx -w apps/web tsc -p tsconfig.app.json --noEmit`.
- **Commit:** `feat(mentor-qa): show lecture context links and answered history filter in mentor Q&A (BUG-19)`

---

### `BUG-20` — Menu panel Admin/Mentor tersembunyi & tabel Admin terpotong di mobile (`390 px` & `768 px`)
- **Akar Masalah:**
  - Pada layar sempit (`390px` / `768px`), menu sidebar/sub-tab panel Admin & Mentor belum cukup jelas aksesnya dan tabel pengguna/review di Admin masih menyebabkan kolom aksi terpotong tanpa indikasi scroll horizontal/tampilan adaptif.
- **File yang Akan Diubah:**
  - `apps/web/src/components/DashboardSidebar.tsx`
  - `apps/web/src/pages/Admin.tsx`
  - `apps/web/src/pages/Mentor.tsx`
- **Cara Fix:**
  1. Perbaiki tombol trigger drawer menu di `DashboardSidebar.tsx` agar jelas terlihat pada viewport `390px` dan `768px`, dan jadikan strip tab di `Admin.tsx` / `Mentor.tsx` wrap/scroll rapi tanpa memotong item.
  2. Bungkus tabel di `Admin.tsx` dengan `overflow-x-auto` dan kurangi lebar minimal yang memaksa overflow pada viewport mobile.
- **Verifikasi:** Uji viewport `390×844` dan `768×1024` (`document.documentElement.scrollWidth <= window.innerWidth`).
- **Commit:** `fix(ui): fix mobile navigation drawer and responsive table overflow in Admin and Mentor panels (BUG-20)`

---

### `BUG-21` — Aksesibilitas: label form belum terhubung, fokus dropdown kurang jelas, kontras teks, & urutan hanya drag
- **Status:** Sebagian perbaikan kontras & fokus sudah masuk di `4b1ca90`.
- **Akar Masalah:**
  - Label form di Tambah Pengguna (`Admin.tsx`) & Tambah Kursus (`Mentor.tsx`) memakai `<span>` tanpa `<label htmlFor>`/`id`.
  - Editor kurikulum `Mentor.tsx` hanya mengandalkan HTML5 drag-and-drop tanpa tombol keyboard naik/turun (`↑` / `↓`).
  - `DropdownMenu.tsx` perlu ring fokus `:focus-visible` yang tegas.
- **File yang Akan Diubah:**
  - `apps/web/src/pages/Mentor.tsx`
  - `apps/web/src/pages/Admin.tsx`
  - `apps/web/src/components/ui/DropdownMenu.tsx`
- **Cara Fix:**
  1. Hubungkan `<label htmlFor=...>` dengan `id=...` pada seluruh field form Tambah Kursus & Tambah Pengguna.
  2. Tambahkan tombol `"Geser naik"` (`↑`) dan `"Geser turun"` (`↓`) pada baris materi/tugas di editor kurikulum `Mentor.tsx`.
  3. Tambahkan kelas `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]` pada trigger & item `DropdownMenu.tsx`.
- **Verifikasi:** `npx -w apps/web tsc -p tsconfig.app.json --noEmit` & uji navigasi keyboard (`Tab` + `Enter`).
- **Commit:** `fix(a11y): add keyboard reorder controls, explicit form labels, and dropdown focus rings (BUG-21)`

---

## 4. Prioritas P3 — Konsistensi Label, Umpan Balik, Hal Kecil & Requirement Gap

### `BUG-22` — Bahasa & label tidak konsisten (`PENDING_REVIEW`, `Instructor` vs `Mentor`, `Login`, `Continue with Google`)
- **Akar Masalah:**
  - Beberapa file (`CourseDetail.tsx` L304 & L480, `Admin.tsx` L174 & L532, `GoogleSignIn.tsx`, `Header.tsx`, `Mentor.tsx`) masih memakai istilah Inggris `"Instructor"`, `"Pending Review"`, `"Login"`, atau teks tombol bawaan Google Inggris.
- **File yang Akan Diubah:**
  - `apps/web/src/lib/constants.ts`
  - `apps/web/src/pages/CourseDetail.tsx`
  - `apps/web/src/pages/Admin.tsx`
  - `apps/web/src/pages/Mentor.tsx`
  - `apps/web/src/pages/Learn.tsx`
  - `apps/web/src/components/GoogleSignIn.tsx`
- **Cara Fix:**
  1. Tambahkan kamus `courseStatusLabel()` & `roleLabel()` terpusat di `constants.ts` (`pending_review -> Menunggu Tinjauan`, `rejected -> Perlu Revisi`, `mentor -> Mentor`, `student -> Peserta`).
  2. Seragamkan seluruh teks `"Instructor"` -> `"Mentor"` dan label tombol autentikasi ke Bahasa Indonesia.
- **Verifikasi:** `npx -w apps/web tsc -p tsconfig.app.json --noEmit` & uji E2E terkait.
- **Commit:** `fix(i18n): standardize Indonesian status, role, and action labels across portal (BUG-22)`

---

### `BUG-23` — Umpan balik status kurang pada Setujui/Tolak Admin & catatan penolakan di tab DITOLAK
- **Status:** Checklist mentor tanpa reload sudah diperbaiki di `d28e1a5`.
- **Akar Masalah:**
  - Di `apps/web/src/pages/Admin.tsx` L318–350, tombol `Setujui` langsung mengeksekusi mutasi tanpa konfirmasi, `approve`/`reject` perlu toast jelas, dan kartu di tab `rejected` tidak menampilkan `c.rejectionNote`.
- **File yang Akan Diubah:**
  - `apps/web/src/pages/Admin.tsx`
- **Cara Fix:**
  1. Tambahkan konfirmasi dan `toast.success` saat admin menyetujui atau menolak kursus.
  2. Render blok `c.rejectionNote` di daftar kursus Admin saat status `rejected`.
- **Verifikasi:** `npx -w apps/web tsc -p tsconfig.app.json --noEmit`.
- **Commit:** `fix(admin): add approve/reject confirmation and toast and show rejectionNote on rejected tab (BUG-23)`

---

### `BUG-24` — Akses URL editor kursus milik mentor lain (`/mentor/courses/<id>`) menampilkan skeleton tanpa akhir
- **Akar Masalah:**
  - Komponen editor kursus di `apps/web/src/pages/Mentor.tsx` menunggu `courseQ.data` tetapi tidak menampilkan state error khusus saat `courseQ.isError` (`403 Forbidden` / `404 Not Found`), sehingga layar terus terjebak pada skeleton.
- **File yang Akan Diubah:**
  - `apps/web/src/pages/Mentor.tsx`
- **Cara Fix:**
  1. Periksa `if (courseQ.isError)` di komponen editor kursus `Mentor.tsx` sebelum kondisi loading/data, lalu tampilkan panel pesan `"Anda tidak memiliki akses ke kursus ini atau kursus tidak ditemukan."` beserta tombol `"← Kembali ke Kursus Saya"`.
- **Verifikasi:** `npx -w apps/web tsc -p tsconfig.app.json --noEmit` & uji navigasi `/mentor/courses/:otherMentorCourseId`.
- **Commit:** `fix(mentor): render access denied state instead of infinite skeleton on 403/404 course editor (BUG-24)`

---

### `BUG-25` — Hal kecil: thumbnail kartu Kursus Saya hanya teks `"[K"` / `"[T"`, foto profil `1×1 px` lolos, kebijakan durasi tonton & pesan registrasi
- **Akar Masalah:**
  - Di `apps/web/src/pages/Belajar.tsx` L79–90, `CourseRow` selalu merender kotak inisial 2 huruf (dan mengambil `"[K"` karena awalan `"[DEMO]"`), belum menampilkan `thumbnailUrl`.
  - `ProfileForms.tsx` mengizinkan unggah foto profil berdimensi `1×1 px`.
- **File yang Akan Diubah:**
  - `apps/api/src/modules/enrollments/enrollments.service.ts`
  - `apps/web/src/pages/Belajar.tsx`
  - `apps/web/src/components/ProfileForms.tsx`
- **Cara Fix:**
  1. Sertakan `thumbnailUrl` (presigned bila `course.thumbnailKey` valid) di `EnrollmentsService.listMine`, dan tampilkan thumbnail di `Belajar.tsx` (beserta fallback inisial yang membersihkan prefix `[DEMO]`).
  2. Validasi dimensi minimum foto profil di `ProfileForms.tsx` (`width >= 64 && height >= 64` menggunakan `Image` object di klien) sebelum upload.
  3. *(Catatan kebijakan produk)* Terkait pesan email ganda saat registrasi dan syarat durasi tonton video minimal sebelum tombol `Tandai Selesai`, konfigurasikan batas minimum persentase tonton (mis. opsional flag) serta pesan netral registrasi sesuai keputusan PO.
- **Verifikasi:** `npx -w apps/api tsc --noEmit` & `npx -w apps/web tsc -p tsconfig.app.json --noEmit`.
- **Commit:** `fix(student,profile): show course thumbnails in Belajar Saya and enforce minimum avatar dimensions (BUG-25)`

---

### `TC-A08` & `TC-A07` — Requirement Gap Matriks UAT
1. **`TC-A08` — Laporan Progres & Nilai per Peserta di Panel Admin:**
   - **Akar Masalah:** `MentorInsightsService.courseProgress` dan endpoint `GET /mentor/courses/:id/progress` (+ CSV export) sudah mendukung peran `admin` (`@Roles('mentor', 'admin')`), namun `apps/web/src/pages/Admin.tsx` belum memiliki tombol/tampilan untuk membuka laporan per peserta per kursus tersebut.
   - **Cara Fix:** Tambahkan tombol `"Progres Peserta"` pada daftar kursus di `Admin.tsx` yang membuka tabel rincian progres setiap peserta beserta tombol `"Unduh CSV"`.
   - **Commit:** `feat(admin): add per-student course progress report and CSV export in Admin panel (TC-A08)`
2. **`TC-A07` — Cohort, Jadwal, dan Tautan Live Session:**
   - **Catatan:** Memerlukan konfirmasi Product Owner apakah manajemen cohort & live session penuh masuk dalam scope rilis awal atau fase berikutnya.
