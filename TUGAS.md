# TUGAS — Migrasi LMS ke Laravel for Rust

Status proses migrasi. Satu baris per proses. Buka/tutup catatan per pengerjaan di `CATATAN/`.
Rencana lengkap: `../../MIGRATION.md`. Tata cara: `AGENTS.md`.

| Proses | Modul | Status | Catatan |
|---|---|---|---|
| Scaffold aplikasi `apps/lms` | — | Selesai | laravel new lms --rust; build OK; heap corruption pertama = transient |
| Konfigurasi MariaDB + migrate framework | — | Selesai | DB `lms` @ Mariadb container; users/cache/jobs |
| Salin aturan + skill dari medisarva-v2 | — | Selesai | 8 skill di .agents/skills/, AGENTS.md, clippy.toml |
| Fondasi modular monolith | semua | Selesai | src/modul.rs 9 modul, kernel/adaptor, stub 9 modul, 4 test penjaga hijau |
| Skema + migrasi domain (30 tabel) | semua | Berjalan | batch 1 termigrasi (identitas+pengaturan+katalog, 17 berkas); sisa modul menyusul |
| Model + policy + factory | semua | Berjalan | batch 1 selesai (identitas/pengaturan/katalog) |
| Auth parity (register/OTP/login/role) | identitas | Berjalan | parity dgn apps/api/src/modules/auth; Google masih stub 503 |
| Modul katalog | katalog | Berjalan | courses/sections/lectures/quizzes; guard peran halus menyusul |
| Modul belajar | belajar | Berjalan | enrollments/progress/assignments/certificates |
| Modul sosial | sosial | Berjalan | discussions/reviews/notifications |
| Modul media | media | Berjalan | MinIO presign/playback |
| Modul pembayaran | pembayaran | Berjalan | Midtrans sandbox; mock bila key kosong; integrasi batch 3 |
| Modul ai | ai | Berjalan | relay eksternal; integrasi batch 3 |
| Modul pencarian | pencarian | Berjalan | ES + fallback SQL; integrasi batch 3 |
| Web → Inertia port | semua | Selesai | integrasi final web.rs 8 modul + dompurify + kontrak ulasan; CATATAN/2026-12-16-web-integrasi.md |
| Beranda `/` (Public/Home) | katalog | Selesai | ganti redirect `/` jadi beranda aplikasi + hapus scaffold Welcome; CATATAN/2026-12-16-home.md |
| Demo mode (reset data saat logout) | semua | Selesai | CATATAN/2026-12-21-demo.md; pola medical; CI hijau; deploy pipeline menunggu secret DEPLOY_SSH_KEY; akun demo tiap peran: CATATAN/2026-12-22-akun-per-role.md |
| Paritas panel admin web (indeks `/admin`, nav, Kupon, Halaman) | semua | Selesai | `resources/js/pages/Admin/*`; `tests/guard_peran.rs`, `tests/katalog_web.rs`, `tests/pengaturan_web.rs`; CATATAN/2026-12-22-lanjutan-migrasi.md |
| Paritas web lanjutan (posisi video, notifikasi+toast, nama mentor, sinkron pencarian, UI kit, sidebar panel) | semua | Berjalan | CATATAN/2026-12-22-lanjutan-migrasi.md; sisa: uji manual browser, posisi YouTube |
| Sertifikat end-to-end (render PDF, baris media, email, jadwal + command) | belajar/media | Selesai | commit `a1b8e64`; suite penuh worktree 428 lulus |
| Tab transaksi siswa + unduh invoice | belajar/pembayaran | Selesai | commit `b6178db`; kontrak `PenyediaTransaksiPeserta` |
| Kontrak `PencatatStatistikKursus` (counter tanpa race) | katalog/belajar/sosial | Selesai | commit `de21764`; `tests/kontrak_statistik.rs` |
| Putaran 2 agen paralel (media presign, kontrak tugas katalog, config cleanup, frontend lanjutan) | semua | Selesai | CATATAN/2026-12-22-lanjutan-migrasi.md; suite penuh final 445 lulus, 0 gagal |
| Putaran 3 agen paralel (policy/audit/event, cakupan test HTTP, suite performa) | semua | Selesai | commit `2ba3d27`, `58941e3`, `3685f8d`; catatan sesi |
| Suite performa seluruh proses terdaftar | semua | Selesai | 53 test performa lulus release; matriks uji 16/16 |
| Data contoh kursus di seeder katalog | katalog | Selesai | 3 kursus + 6 materi, termasuk slug `kontrak-integrasi`; idempoten |
| Alur siswa di detail kursus (daftar, beli + kupon, ulasan, pratinjau, promo video) | katalog | Selesai | commit `826cd71`; test katalog_web/katalog_http hijau |
| Penyimpanan: S3 bila dikonfigurasi, selain itu disk bawaan | media | Selesai | commit `dac419f`; unit test keputusan S3 |
| Konversi data Mongo → MariaDB | semua | Belum | dry-run dulu |
| Switch total (retire Node) | — | Belum | matikan lms-api/lms-web Node |

## Daftar proses per modul

| ID | Proses | Status | Alur | Sukses | Gagal | Peringatan | Performa | Catatan |
|---|---|---|---|---|---|---|---|---|
| identitas_otp | OTP pendaftaran & verifikasi kode sekali pakai | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-identitas.md |
| identitas_daftar | Pendaftaran akun publik | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-identitas.md |
| identitas_verifikasi_email | Verifikasi email challenge & kirim ulang kode | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-identitas.md |
| identitas_masuk | Masuk & keluar sesi | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-identitas.md |
| identitas_pemulihan_sandi | Pemulihan kata sandi via kode OTP | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-identitas.md |
| identitas_google | Masuk, daftar, dan taut akun Google | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-identitas.md; verifikasi credential masih stub |
| identitas_profil | Profil sendiri & ganti kata sandi | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-identitas.md |
| identitas_admin_pengguna | Kelola pengguna oleh admin | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-identitas.md |
| identitas_token_sso | Token SSO sekali pakai | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-identitas.md |
| identitas_token_api | Token API bearer untuk aplikasi eksternal (AI) | Berjalan | - | ✓ | ✓ | - | ✓ | CATATAN/2026-12-16-token-auth.md |
| pengaturan_halaman_ambil | Ambil halaman publik | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-pengaturan.md |
| pengaturan_halaman_daftar_admin | Daftar halaman admin | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-pengaturan.md |
| pengaturan_halaman_simpan | Simpan halaman admin | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-pengaturan.md |
| pengaturan_audit_catat | Catat audit | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-pengaturan.md |
| pengaturan_audit_daftar | Daftar audit admin | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-pengaturan.md |
| pengaturan_kontak_kirim | Kirim pesan kontak | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-pengaturan.md |
| pengaturan_health_cek | Cek health agregat | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-pengaturan.md |
| katalog_status_kursus | Mesin status kursus | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-katalog.md; CATATAN/2026-12-16-performa.md (performa di tests/performa) |
| katalog_slug | Slugify dan dedup slug | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-katalog.md; CATATAN/2026-12-16-performa.md (performa di tests/performa) |
| katalog_kelengkapan | Checklist kelengkapan kursus | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-katalog.md; CATATAN/2026-12-16-performa.md (performa di tests/performa) |
| katalog_kupon | Kupon: validasi dan diskon | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-katalog.md; CATATAN/2026-12-16-performa.md (performa di tests/performa) |
| katalog_kurikulum | Kurikulum: urutan, isi, dan kuis | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-katalog.md; CATATAN/2026-12-16-performa.md (performa di tests/performa) |
| belajar_enrollment | Enrollment: daftar, grant admin, peserta mentor | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-belajar.md; CATATAN/2026-12-16-integrasi-batch2.md |
| belajar_progres | Progres belajar: tandai selesai, posisi video, hitung ulang | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-belajar.md; CATATAN/2026-12-16-integrasi-batch2.md; CATATAN/2026-12-16-performa.md |
| belajar_kuis | Percobaan kuis & penilaian esai mentor | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-belajar.md; CATATAN/2026-12-16-integrasi-batch2.md |
| belajar_tugas | Tugas: CRUD mentor, kumpul siswa, nilai, rekap nilai | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-belajar.md; CATATAN/2026-12-16-integrasi-batch2.md |
| belajar_catatan | Catatan pribadi peserta per materi | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-belajar.md; CATATAN/2026-12-16-integrasi-batch2.md |
| belajar_sertifikat | Sertifikat: terbit, verifikasi, antrean render | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-belajar.md; CATATAN/2026-12-16-integrasi-batch2.md |
| sosial_diskusi | Diskusi course: thread, balasan, antrean mentor | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-sosial.md; CATATAN/2026-12-16-integrasi-batch2.md |
| sosial_ulasan | Ulasan course: rating, agregat, balasan mentor | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-sosial.md; CATATAN/2026-12-16-integrasi-batch2.md |
| sosial_pengumuman | Pengumuman mentor ke peserta course | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-sosial.md; CATATAN/2026-12-16-integrasi-batch2.md |
| sosial_notifikasi | Notifikasi pengguna: daftar, stream, baca, hapus | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-sosial.md; CATATAN/2026-12-16-integrasi-batch2.md |
| media_presign | Presign unggah S3/MinIO dan konfirmasi complete | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-media.md; adaptor MinIO nyata di integrasi batch 2 |
| media_playback | Playback terotorisasi per jenis media | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-media.md; konteks relasi playback menyusul |
| media_raw | Gambar publik raw dari penyimpanan | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-media.md |
| media_thumbnail | Klaim antrean thumbnail | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-media.md; eksekusi job thumbnail menyusul |
| pembayaran_checkout | Checkout pembayaran kursus: kupon, Snap/mock, settlement harga nol | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-pembayaran.md; CATATAN/2026-12-16-integrasi-batch3.md |
| pembayaran_webhook | Webhook gateway: tanda tangan SHA-512, mapping & transisi status, dispatch ai- | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-pembayaran.md; CATATAN/2026-12-16-integrasi-batch3.md |
| pembayaran_fulfillment | Fulfillment settlement: lease, enroll purchased, kupon, ledger, invoice | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-pembayaran.md; CATATAN/2026-12-16-integrasi-batch3.md |
| pembayaran_invoice | Invoice: nomor deterministik, PDF minimal, antrean email | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-pembayaran.md; CATATAN/2026-12-16-integrasi-batch3.md |
| pembayaran_payout | Payout admin: catat paid, daftar, ekspor, bayar/tolak + audit + email | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-pembayaran.md; CATATAN/2026-12-16-integrasi-batch3.md |
| pembayaran_rekonsiliasi | Rekonsiliasi: sinkron ke gateway, expire paksa, pindai pending | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-pembayaran.md; CATATAN/2026-12-16-integrasi-batch3.md |
| pembayaran_ai_checkout | Checkout AI: mulai_checkout_ai, dev-settle, fulfillment kontrak | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-pembayaran.md; CATATAN/2026-12-16-ai.md; CATATAN/2026-12-16-integrasi-batch3.md |
| ai_sesi | Sesi AI: CRUD milik sendiri dan relay pesan | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-ai.md; CATATAN/2026-12-16-integrasi-batch3.md |
| ai_relay | Relay pesan ke layanan AI eksternal per tool | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-ai.md; CATATAN/2026-12-16-integrasi-batch3.md |
| ai_tamu | Pesan tamu publik dengan kuota per IP | Berjalan | ✓ | - | ✓ | ✓ | ✓ | CATATAN/2026-12-16-ai.md; CATATAN/2026-12-16-integrasi-batch3.md |
| ai_konsumsi | Konsumsi billing pesan: keputusan pro/gratis/debit | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-ai.md; CATATAN/2026-12-16-integrasi-batch3.md |
| ai_token | Estimasi token dan biaya pesan per 1M token | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-ai.md; CATATAN/2026-12-16-integrasi-batch3.md |
| ai_harga | Pengaturan harga dan produk AI (admin) | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-ai.md; CATATAN/2026-12-16-integrasi-batch3.md |
| ai_pemenuhan | Pemenuhan order AI: langganan & top-up idempoten | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-ai.md; CATATAN/2026-12-16-integrasi-batch3.md |
| pencarian_kursus | Cari kursus: ES + pemutus + fallback SQL | Berjalan | ✓ | ✓ | ✓ | ✓ | ✓ | CATATAN/2026-12-16-pencarian.md; CATATAN/2026-12-16-integrasi-batch3.md; CATATAN/2026-12-16-performa.md |
| pencarian_reindex | Reindex versi + alias + sinkron berkala | Berjalan | - | ✓ | - | ✓ | ✓ | CATATAN/2026-12-16-pencarian.md; CATATAN/2026-12-16-integrasi-batch3.md |
| katalog_kursus_daftar | Daftar kursus publik: filter, urutan, dan paginasi | Berjalan | - | - | - | - | ✓ | CATATAN/2026-12-22-lanjutan-migrasi.md |
