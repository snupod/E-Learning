use crate::kernel::proses::Proses;

/// Tabel milik framework (dibuat migrasi dan makro bawaannya), bukan milik modul mana pun.
pub const TABEL_FRAMEWORK: &[&str] = &[
    "cache",
    "cache_locks",
    "failed_jobs",
    "job_batch_jobs",
    "job_batches",
    "jobs",
    "sessions",
];

/// Tabel aplikasi lama yang sengaja tidak ditulis ulang, beserta alasannya.
/// Kosong di fondasi; agen modul mengisi bila ada tabel lama yang dilewati.
pub const TABEL_TIDAK_DIBUAT_ULANG: &[(&str, &str)] = &[(
    "refresh_sessions",
    "diganti sesi framework (+remember cookie); tidak ada endpoint refresh",
)];

/// Satu modul bisnis.
pub struct Modul {
    /// Nama modul, sama dengan nama direktorinya di `src/modules/`.
    pub nama: &'static str,
    /// Tabel yang hanya boleh dibaca dan diubah lewat API publik modul ini.
    pub tabel: &'static [&'static str],
    /// Proses yang wajib diuji di seluruh kategori.
    pub proses: &'static [Proses],
}

/// Seluruh modul, diurutkan dari yang paling dasar. Modul hanya boleh memanggil modul yang lebih
/// dasar (berada lebih awal di daftar ini); aliran sebaliknya lewat event dan listener.
pub const DAFTAR: &[Modul] = &[
    Modul {
        nama: "identitas",
        tabel: &["api_tokens", "auth_otps", "email_challenges", "sso_tokens", "users"],
        proses: &[
            Proses {
                id: "identitas_otp",
                nama: "OTP pendaftaran & verifikasi kode sekali pakai",
            },
            Proses {
                id: "identitas_daftar",
                nama: "Pendaftaran akun publik",
            },
            Proses {
                id: "identitas_verifikasi_email",
                nama: "Verifikasi email challenge & kirim ulang kode",
            },
            Proses {
                id: "identitas_masuk",
                nama: "Masuk & keluar sesi",
            },
            Proses {
                id: "identitas_pemulihan_sandi",
                nama: "Pemulihan kata sandi via kode OTP",
            },
            Proses {
                id: "identitas_google",
                nama: "Masuk, daftar, dan taut akun Google",
            },
            Proses {
                id: "identitas_profil",
                nama: "Profil sendiri & ganti kata sandi",
            },
            Proses {
                id: "identitas_admin_pengguna",
                nama: "Kelola pengguna oleh admin",
            },
            Proses {
                id: "identitas_token_sso",
                nama: "Token SSO sekali pakai",
            },
            Proses {
                id: "identitas_token_api",
                nama: "Token API bearer untuk aplikasi eksternal (AI)",
            },
        ],
    },
    Modul {
        nama: "pengaturan",
        tabel: &["audit_logs", "contact_messages", "pages"],
        proses: &[
            Proses {
                id: "pengaturan_halaman_ambil",
                nama: "Ambil halaman publik",
            },
            Proses {
                id: "pengaturan_halaman_daftar_admin",
                nama: "Daftar halaman admin",
            },
            Proses {
                id: "pengaturan_halaman_simpan",
                nama: "Simpan halaman admin",
            },
            Proses {
                id: "pengaturan_audit_catat",
                nama: "Catat audit",
            },
            Proses {
                id: "pengaturan_audit_daftar",
                nama: "Daftar audit admin",
            },
            Proses {
                id: "pengaturan_kontak_kirim",
                nama: "Kirim pesan kontak",
            },
            Proses {
                id: "pengaturan_health_cek",
                nama: "Cek health agregat",
            },
        ],
    },
    Modul {
        nama: "katalog",
        tabel: &[
            "articles",
            "categories",
            "coupon_courses",
            "coupons",
            "courses",
            "lectures",
            "quiz_questions",
            "quizzes",
            "sections",
            "sub_sections",
        ],
        proses: &[
            Proses {
                id: "katalog_status_kursus",
                nama: "Mesin status kursus",
            },
            Proses {
                id: "katalog_slug",
                nama: "Slugify dan dedup slug",
            },
            Proses {
                id: "katalog_kelengkapan",
                nama: "Checklist kelengkapan kursus",
            },
            Proses {
                id: "katalog_kupon",
                nama: "Kupon: validasi dan diskon",
            },
            Proses {
                id: "katalog_kurikulum",
                nama: "Kurikulum: urutan, isi, dan kuis",
            },
            Proses {
                id: "katalog_kursus_daftar",
                nama: "Daftar kursus publik: filter, urutan, dan paginasi",
            },
        ],
    },
    Modul {
        nama: "belajar",
        tabel: &[
            "assignment_questions",
            "assignment_submissions",
            "assignments",
            "certificates",
            "enrollments",
            "lecture_progress",
            "notes",
            "quiz_attempts",
        ],
        proses: &[
            Proses {
                id: "belajar_enrollment",
                nama: "Enrollment: daftar, grant admin, peserta mentor",
            },
            Proses {
                id: "belajar_progres",
                nama: "Progres belajar: tandai selesai, posisi video, hitung ulang",
            },
            Proses {
                id: "belajar_kuis",
                nama: "Percobaan kuis & penilaian esai mentor",
            },
            Proses {
                id: "belajar_tugas",
                nama: "Tugas: CRUD mentor, kumpul siswa, nilai, rekap nilai",
            },
            Proses {
                id: "belajar_catatan",
                nama: "Catatan pribadi peserta per materi",
            },
            Proses {
                id: "belajar_sertifikat",
                nama: "Sertifikat: terbit, verifikasi, antrean render",
            },
        ],
    },
    Modul {
        nama: "sosial",
        tabel: &[
            "announcements",
            "discussion_replies",
            "discussions",
            "notifications",
            "reviews",
        ],
        proses: &[
            Proses {
                id: "sosial_diskusi",
                nama: "Diskusi course: thread, balasan, antrean mentor",
            },
            Proses {
                id: "sosial_ulasan",
                nama: "Ulasan course: rating, agregat, balasan mentor",
            },
            Proses {
                id: "sosial_pengumuman",
                nama: "Pengumuman mentor ke peserta course",
            },
            Proses {
                id: "sosial_notifikasi",
                nama: "Notifikasi pengguna: daftar, stream, baca, hapus",
            },
        ],
    },
    Modul {
        nama: "media",
        tabel: &["media"],
        proses: &[
            Proses {
                id: "media_presign",
                nama: "Presign unggah S3/MinIO dan konfirmasi complete",
            },
            Proses {
                id: "media_playback",
                nama: "Playback terotorisasi per jenis media",
            },
            Proses {
                id: "media_raw",
                nama: "Gambar publik raw dari penyimpanan",
            },
            Proses {
                id: "media_thumbnail",
                nama: "Klaim antrean thumbnail",
            },
        ],
    },
    Modul {
        nama: "pembayaran",
        tabel: &["ai_orders", "earnings_ledger", "invoices", "payments", "payouts"],
        proses: &[
            Proses {
                id: "pembayaran_checkout",
                nama: "Checkout pembayaran kursus: kupon, Snap/mock, settlement harga nol",
            },
            Proses {
                id: "pembayaran_webhook",
                nama: "Webhook gateway: tanda tangan SHA-512, mapping & transisi status, dispatch ai-",
            },
            Proses {
                id: "pembayaran_fulfillment",
                nama: "Fulfillment settlement: lease, enroll purchased, kupon, ledger, invoice",
            },
            Proses {
                id: "pembayaran_invoice",
                nama: "Invoice: nomor deterministik, PDF minimal, antrean email",
            },
            Proses {
                id: "pembayaran_payout",
                nama: "Payout admin: catat paid, daftar, ekspor, bayar/tolak + audit + email",
            },
            Proses {
                id: "pembayaran_rekonsiliasi",
                nama: "Rekonsiliasi: sinkron ke gateway, expire paksa, pindai pending",
            },
            Proses {
                id: "pembayaran_ai_checkout",
                nama: "Checkout AI: mulai_checkout_ai, dev-settle, fulfillment kontrak",
            },
        ],
    },
    Modul {
        nama: "ai",
        tabel: &[
            "ai_credit_ledger",
            "ai_messages",
            "ai_pricing_settings",
            "ai_sessions",
            "ai_subscriptions",
            "ai_subscription_plans",
            "ai_topup_products",
            "ai_usage_daily",
        ],
        proses: &[
            Proses {
                id: "ai_sesi",
                nama: "Sesi AI: CRUD milik sendiri dan relay pesan",
            },
            Proses {
                id: "ai_relay",
                nama: "Relay pesan ke layanan AI eksternal per tool",
            },
            Proses {
                id: "ai_tamu",
                nama: "Pesan tamu publik dengan kuota per IP",
            },
            Proses {
                id: "ai_konsumsi",
                nama: "Konsumsi billing pesan: keputusan pro/gratis/debit",
            },
            Proses {
                id: "ai_token",
                nama: "Estimasi token dan biaya pesan per 1M token",
            },
            Proses {
                id: "ai_harga",
                nama: "Pengaturan harga dan produk AI (admin)",
            },
            Proses {
                id: "ai_pemenuhan",
                nama: "Pemenuhan order AI: langganan & top-up idempoten",
            },
        ],
    },
    Modul {
        nama: "pencarian",
        tabel: &[],
        proses: &[
            Proses {
                id: "pencarian_kursus",
                nama: "Cari kursus: ES + pemutus + fallback SQL",
            },
            Proses {
                id: "pencarian_reindex",
                nama: "Reindex versi + alias + sinkron berkala",
            },
        ],
    },
];

/// Seluruh proses terdaftar, seurutan dengan [`DAFTAR`].
pub fn semua_proses() -> impl Iterator<Item = &'static Proses> + use<> {
    DAFTAR.iter().flat_map(|modul| modul.proses.iter())
}
