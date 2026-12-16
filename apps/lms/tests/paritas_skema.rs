use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::{Path, PathBuf};

use app::testing::paritas_skema::{Kolom, jenis_mariadb, kolom_lama, selisih};
use laravel::db;
use laravel::testing::prelude::*;

/// Perbedaan skema yang disengaja supaya lebih rapi. Setiap entri adalah `(tabel, kolom lama,
/// kolom baru)` dengan kolom ditulis `nama:jenis`; `-` berarti kolomnya dihapus atau ditambah,
/// bukan diganti. Alasannya ditulis di sini, dan daftar ini ikut dipakai saat memindahkan data
/// produksi nanti. Agen modul mengisi entri ini bersama migrasi domainnya.
///
/// Perbedaan batch 1 (16 Des 2026) yang tidak berbentuk pasangan kolom, karena itu dicatat di
/// sini sebagai komentar, bukan entri `PERUBAHAN`:
/// - `refresh_sessions` sengaja tidak dibuat ulang: diganti sesi framework (+remember cookie);
///   endpoint `auth/refresh` hilang dan respons tidak lagi membawa
///   `accessToken`/`refreshToken`. Field JSON kontrak lama camelCase kini snake_case.
/// - Indeks TTL Mongo (`expiresAt` pada `auth_otps`/`email_challenges`/`sso_tokens`) menjadi
///   kolom biasa; kedaluwarsa ditegakkan aplikasi dan baris mati dibersihkan saat terakses.
/// - Indeks `(email, purpose)` pada `auth_otps` yang lama tak unik kini unik (upsert atomik).
/// - `email_challenges` dan `sso_tokens` tanpa `created_at`/`updated_at` (paritas bentuk lama).
/// - `site_pages` (lama) berganti nama menjadi `pages`; `content` tanpa default DB (MariaDB
///   menolak default literal untuk TEXT), default `''` diganti di level model/aksi.
/// - `audit_logs`: sentinel lama `''` untuk actor/target menjadi NULL
///   (`actor_id`/`target_type`/`target_id` nullable); `actor_id` juga tanpa FK.
/// - Health tanpa tabel (sama seperti lama); cek `mongo` menjadi `mariadb`, dan basis env
///   localhost lama menjadi kosong berarti tidak dikonfigurasi.
/// - Slug kursus: suffix acak lama menjadi suffix numerik deterministik (perilaku, bukan skema).
/// - `learnings`/`requirements` tetap JSON; kolom JSON MariaDB terbaca sebagai jenis `lain`
///   oleh [`jenis_mariadb`].
///
/// Perbedaan batch 2 (belajar/sosial/media) yang tidak berbentuk pasangan kolom:
/// - `certificates.pdf_key` NULL selama `processing` (lama terisi sejak terbit);
///   kunci JSON meta sertifikat dan kunci JSON API snake_case (bukan camelCase);
///   presign diganti kunci storage sampai playback media mengonsumsinya.
/// - Sosial: `discussion_threads` (balasan tertanam) menjadi `discussions` +
///   `discussion_replies`; `ratings` menjadi `reviews` (agregat `ratingAvg/Count`
///   tetap di katalog, ditulis lewat `hitung_ulang_counter`); hapus balasan
///   `$pull` rekursif lama menjadi urutan domain + FK cascade; push SSE
///   in-memory lama menjadi polling `EventStream` framework; tandai-baca
///   notifikasi yang sudah dibaca tetap 404 (paritas, bukan perubahan).
/// - Media: tabel `media` baru tanpa padanan Mongo (metadata milik aplikasi
///   baru; otorisasi tetap dari katalog/belajar). `POST /media/complete`
///   baru (konfirmasi head; ukuran nyata menang atas klaim klien);
///   `complete-thumbnail` kini klaim antrean `thumbnail_queued` dengan batas
///   penuh 409 (dulu 429) dan mensyaratkan baris media ada; playback `image`
///   tetap hanya lewat raw; `course_id`/`attachment_ref` presign adalah input
///   opsional baru yang advisori.
/// - Pembayaran batch 3: `transactions` -> `payments`, `payment_invoices` ->
///   `invoices`, `payout_requests` -> `payouts`; `invoices.email_retry_at`
///   tanpa default DB (epoch diisi actions saat terbit, perilaku sama);
///   PDF buatan sendiri (Helvetica, tanpa logo/kompresi), tanggal PDF ISO
///   UTC bukan locale id-ID; kunci JSON API snake_case; ekspor pendapatan
///   dibatasi 5000 baris; email payout best-effort (kegagalan kirim tidak
///   menggagalkan baris+audit, perbaikan dari lama). `platform_fee_percent`
///   double (persen pecahan dari env tetap bisa disimpan).
/// - AI batch 3: `ai_sessions.messages[]` tertanam -> tabel `ai_messages`;
///   `topupProducts[]`/`subscriptionPlans[]` tertanam di settings -> tabel
///   `ai_topup_products`/`ai_subscription_plans` (+`urutan`);
///   `appliedOrderIds: string[]` -> kolom JSON `applied_order_ids`;
///   uang float (delta/costUsed) -> mikro-IDR `i64` (`delta_micro`,
///   `cost_used_micro`), nilai DTO rupiah tetap identik; `date` string ->
///   kolom DATE asli; reason ledger `refund-race` (nilai nyata lama di luar
///   enum skema) resmi masuk enum DB; env packs legacy dibuang (produk hanya
///   dari tabel pengaturan); estimasi token per bytea (lama per unit UTF-16
///   JS), judul otomatis per char — identik untuk ASCII; usage layanan
///   eksternal dipakai bila dilaporkan (lama selalu estimasi teks); klaim
///   kuota race satu UPDATE atomik bersyarat; kuota tamu di cache framework
///   per IP+tanggal UTC (lama in-memory per pod); tarif per 1M bilangan
///   bulat (lama number bebas), `tax_percent` tetap double; urutan pesan
///   deterministik `(created_at, id)`; flag mock checkout disimpulkan dari
///   `snap_token` kosong; dev-settle DTO status `"settlement"`.
/// - Pencarian batch 3: tanpa tabel baru. `source` fallback `"sql"` (lama
///   `"mongodb"`); nama mentor pada dokumen/kartu selalu `"Mentor"` (tidak
///   ada kontrak identitas nama mentor); parameter query snake_case dengan
///   alias camelCase lama, respons kartu tetap camelCase.
const PERUBAHAN: &[(&str, &str, &str)] = &[
    // Identitas: camelCase Mongo -> snake_case MariaDB; user_id FK sungguhan.
    ("users", "passwordHash:teks", "password:teks"),
    ("users", "googleSubject:teks", "google_subject:teks"),
    ("users", "passwordSet:boolean", "password_set:boolean"),
    ("users", "avatarUrl:teks", "avatar_url:teks"),
    ("users", "isActive:boolean", "is_active:boolean"),
    ("users", "emailVerifiedAt:timestamp", "email_verified_at:timestamp"),
    ("users", "-", "role:enum"),
    ("users", "-", "bio:teks"),
    ("auth_otps", "codeHash:teks", "code_hash:teks"),
    ("auth_otps", "expiresAt:timestamp", "expires_at:timestamp"),
    ("email_challenges", "tokenHash:teks", "token_hash:teks"),
    ("email_challenges", "codeHash:teks", "code_hash:teks"),
    ("email_challenges", "passwordHash:teks", "password_hash:teks"),
    ("email_challenges", "googleSubject:teks", "google_subject:teks"),
    ("email_challenges", "userId:teks", "user_id:integer"),
    (
        "email_challenges",
        "codeExpiresAt:timestamp",
        "code_expires_at:timestamp",
    ),
    (
        "email_challenges",
        "resendAvailableAt:timestamp",
        "resend_available_at:timestamp",
    ),
    ("email_challenges", "expiresAt:timestamp", "expires_at:timestamp"),
    ("email_challenges", "sendCount:integer", "send_count:integer"),
    ("sso_tokens", "tokenHash:teks", "token_hash:teks"),
    ("sso_tokens", "userId:teks", "user_id:integer"),
    ("sso_tokens", "appId:teks", "app_id:teks"),
    ("sso_tokens", "expiresAt:timestamp", "expires_at:timestamp"),
    ("sso_tokens", "usedAt:timestamp", "used_at:timestamp"),
    ("sso_tokens", "userAgent:teks", "user_agent:teks"),
    // Pengaturan: actor/target sentinel '' -> NULL; meta Object -> JSON.
    ("audit_logs", "actorId:teks", "actor_id:integer"),
    ("audit_logs", "actorRole:teks", "actor_role:teks"),
    ("audit_logs", "targetType:teks", "target_type:teks"),
    ("audit_logs", "targetId:teks", "target_id:teks"),
    ("audit_logs", "meta:teks_panjang", "meta:lain"),
    // Katalog: quiz tertanam -> quizzes+quiz_questions; coupon courseIds[] ->
    // coupon_courses; certificateTemplate objek -> kolom cert_*; enum string -> ENUM.
    ("courses", "categoryId:integer", "category_id:integer"),
    ("courses", "difficulty:teks", "difficulty:enum"),
    ("courses", "language:teks", "language:enum"),
    ("courses", "status:teks", "status:enum"),
    ("courses", "certificateTemplate:teks_panjang", "-"),
    ("courses", "-", "cert_image_key:teks"),
    ("courses", "-", "cert_name_x:lain"),
    ("courses", "-", "cert_name_y:lain"),
    ("courses", "-", "cert_code_x:lain"),
    ("courses", "-", "cert_code_y:lain"),
    ("courses", "-", "cert_name_font_size:lain"),
    ("courses", "-", "cert_code_font_size:lain"),
    ("lectures", "subSectionId:teks", "sub_section_id:integer"),
    ("lectures", "type:teks", "type:enum"),
    ("lectures", "quiz:teks_panjang", "-"),
    ("quizzes", "-", "lecture_id:integer"),
    ("quiz_questions", "-", "quiz_id:integer"),
    ("articles", "authorId:teks", "author_id:integer"),
    ("articles", "status:teks", "status:enum"),
    ("coupons", "courseIds:teks_panjang", "-"),
    ("coupons", "discountType:teks", "discount_type:enum"),
    ("coupon_courses", "-", "coupon_id:integer"),
    ("coupon_courses", "-", "course_id:integer"),
    // Belajar: id string Mongo -> FK integer; sentinel '' -> NULL; soal tugas
    // tertanam -> assignment_questions. Enum = kolom ENUM + konstanta domain.
    ("enrollments", "userId:teks", "user_id:integer"),
    ("enrollments", "courseId:teks", "course_id:integer"),
    ("enrollments", "lastLectureId:teks", "last_lecture_id:integer"),
    ("enrollments", "source:teks", "source:enum"),
    ("enrollments", "progressPercent:integer", "progress_percent:integer"),
    ("enrollments", "completedAt:timestamp", "completed_at:timestamp"),
    ("lecture_progress", "enrollmentId:teks", "enrollment_id:integer"),
    ("lecture_progress", "lectureId:teks", "lecture_id:integer"),
    ("lecture_progress", "courseId:teks", "course_id:integer"),
    ("lecture_progress", "positionSec:integer", "position_sec:integer"),
    (
        "lecture_progress",
        "videoStartedAt:timestamp",
        "video_started_at:timestamp",
    ),
    ("lecture_progress", "videoFinished:boolean", "video_finished:boolean"),
    (
        "lecture_progress",
        "lastWatchedAt:timestamp",
        "last_watched_at:timestamp",
    ),
    ("lecture_progress", "completedAt:timestamp", "completed_at:timestamp"),
    ("quiz_attempts", "enrollmentId:teks", "enrollment_id:integer"),
    ("quiz_attempts", "lectureId:teks", "lecture_id:integer"),
    ("quiz_attempts", "userId:teks", "user_id:integer"),
    ("quiz_attempts", "gradedBy:teks", "graded_by:integer"),
    ("quiz_attempts", "feedback:teks", "feedback:teks"),
    ("quiz_attempts", "status:teks", "status:enum"),
    ("quiz_attempts", "answers:teks_panjang", "answers:lain"),
    ("quiz_attempts", "essayAnswers:teks_panjang", "essay_answers:lain"),
    ("assignments", "courseId:teks", "course_id:integer"),
    ("assignments", "mentorId:teks", "mentor_id:integer"),
    ("assignments", "subSectionId:teks", "sub_section_id:integer"),
    ("assignments", "sectionId:teks", "section_id:integer"),
    ("assignments", "questions:teks_panjang", "-"),
    ("assignment_questions", "-", "assignment_id:integer"),
    ("assignment_questions", "-", "prompt:teks"),
    ("assignment_questions", "-", "options:lain"),
    ("assignment_questions", "-", "correct_index:integer"),
    ("assignment_questions", "-", "is_multi:boolean"),
    ("assignment_questions", "-", "correct_indexes:lain"),
    ("assignment_questions", "-", "order:integer"),
    ("assignments", "type:teks", "type:enum"),
    ("assignments", "isPreview:boolean", "is_preview:boolean"),
    ("assignments", "dueAt:timestamp", "due_at:timestamp"),
    ("assignments", "maxScore:integer", "max_score:integer"),
    ("assignments", "passScore:integer", "pass_score:integer"),
    ("assignments", "maxAttempts:integer", "max_attempts:integer"),
    ("assignments", "showAnswers:boolean", "show_answers:boolean"),
    ("assignment_submissions", "assignmentId:teks", "assignment_id:integer"),
    ("assignment_submissions", "courseId:teks", "course_id:integer"),
    ("assignment_submissions", "studentId:teks", "student_id:integer"),
    ("assignment_submissions", "fileKey:teks", "file_key:teks"),
    ("assignment_submissions", "fileName:teks", "file_name:teks"),
    ("assignment_submissions", "answers:teks_panjang", "answers:lain"),
    ("assignment_submissions", "status:teks", "status:enum"),
    (
        "assignment_submissions",
        "attemptsUsed:integer",
        "attempts_used:integer",
    ),
    (
        "assignment_submissions",
        "correctCount:integer",
        "correct_count:integer",
    ),
    (
        "assignment_submissions",
        "totalQuestions:integer",
        "total_questions:integer",
    ),
    ("assignment_submissions", "gradedBy:teks", "graded_by:integer"),
    ("assignment_submissions", "gradedAt:timestamp", "graded_at:timestamp"),
    ("notes", "userId:teks", "user_id:integer"),
    ("notes", "courseId:teks", "course_id:integer"),
    ("notes", "lectureId:teks", "lecture_id:integer"),
    ("certificates", "userId:teks", "user_id:integer"),
    ("certificates", "courseId:teks", "course_id:integer"),
    ("certificates", "mentorId:teks", "mentor_id:integer"),
    ("certificates", "pdfKey:teks", "pdf_key:teks"),
    ("certificates", "issuedAt:timestamp", "issued_at:timestamp"),
    ("certificates", "status:teks", "status:enum"),
    ("certificates", "leaseUntil:timestamp", "lease_until:timestamp"),
    ("certificates", "meta:teks_panjang", "meta:lain"),
    // Sosial: discussion_threads/ratings -> discussions+replies/reviews;
    // id string Mongo -> numerik; notifications.type bebas -> ENUM 7 nilai;
    // ref.courseId string -> numerik (serde JSON tetap courseId).
    ("discussions", "courseId:teks", "course_id:integer"),
    ("discussions", "lectureId:teks", "lecture_id:integer"),
    ("discussions", "userId:teks", "user_id:integer"),
    ("discussion_replies", "-", "thread_id:integer"),
    ("discussion_replies", "-", "parent_reply_id:integer"),
    ("discussion_replies", "-", "user_id:integer"),
    ("reviews", "courseId:teks", "course_id:integer"),
    ("reviews", "userId:teks", "user_id:integer"),
    ("reviews", "mentorReply:teks", "mentor_reply:teks"),
    ("reviews", "repliedAt:timestamp", "replied_at:timestamp"),
    ("announcements", "courseId:teks", "course_id:integer"),
    ("announcements", "authorId:teks", "author_id:integer"),
    ("notifications", "userId:teks", "user_id:integer"),
    ("notifications", "type:teks", "type:enum"),
    // Media: tabel baru tanpa padanan Mongo (lihat komentar di atas PERUBAHAN).
    ("media", "-", "key:teks"),
    ("media", "-", "kind:enum"),
    ("media", "-", "size_bytes:integer"),
    ("media", "-", "owner_user_id:integer"),
    ("media", "-", "course_id:integer"),
    ("media", "-", "status:enum"),
    // Pembayaran: collection Mongo transactions/earnings_ledger/
    // payment_invoices/payout_requests/ai_orders -> tabel relasional.
    ("payments", "userId:teks", "user_id:integer"),
    ("payments", "courseId:teks", "course_id:integer"),
    ("payments", "mentorId:teks", "mentor_id:integer"),
    ("payments", "orderId:teks", "order_id:teks"),
    ("payments", "grossAmount:integer", "gross_amount:integer"),
    ("payments", "couponCode:teks", "coupon_code:teks"),
    ("payments", "discountAmount:integer", "discount_amount:integer"),
    ("payments", "status:teks", "status:enum"),
    ("payments", "snapToken:teks", "snap_token:teks"),
    ("payments", "redirectUrl:teks", "redirect_url:teks"),
    ("payments", "paymentType:teks", "payment_type:teks"),
    ("payments", "webhookPayload:teks_panjang", "webhook_payload:lain"),
    ("payments", "settledAt:timestamp", "settled_at:timestamp"),
    ("payments", "fulfillmentPending:boolean", "fulfillment_pending:boolean"),
    ("payments", "fulfillmentLease:teks", "fulfillment_lease:teks"),
    (
        "payments",
        "fulfillmentLeaseUntil:timestamp",
        "fulfillment_lease_until:timestamp",
    ),
    ("payments", "lastSyncedAt:timestamp", "last_synced_at:timestamp"),
    ("earnings_ledger", "-", "id:integer"),
    ("earnings_ledger", "transactionId:teks", "transaction_id:integer"),
    ("earnings_ledger", "mentorId:teks", "mentor_id:integer"),
    ("earnings_ledger", "gross:integer", "gross:integer"),
    (
        "earnings_ledger",
        "platformFeePercent:float",
        "platform_fee_percent:float",
    ),
    ("earnings_ledger", "net:integer", "net:integer"),
    ("earnings_ledger", "settledAt:timestamp", "settled_at:timestamp"),
    ("invoices", "orderId:teks", "order_id:teks"),
    ("invoices", "number:teks", "number:teks"),
    ("invoices", "userId:teks", "user_id:integer"),
    ("invoices", "buyerName:teks", "buyer_name:teks"),
    ("invoices", "buyerEmail:teks", "buyer_email:teks"),
    ("invoices", "itemTitle:teks", "item_title:teks"),
    ("invoices", "amount:integer", "amount:integer"),
    ("invoices", "discountAmount:integer", "discount_amount:integer"),
    ("invoices", "paymentType:teks", "payment_type:teks"),
    ("invoices", "paidAt:timestamp", "paid_at:timestamp"),
    ("invoices", "mock:boolean", "mock:boolean"),
    ("invoices", "emailedAt:timestamp", "emailed_at:timestamp"),
    ("invoices", "emailRetryAt:timestamp", "email_retry_at:timestamp"),
    ("invoices", "emailLease:teks", "email_lease:teks"),
    ("payouts", "mentorId:teks", "mentor_id:integer"),
    ("payouts", "amount:integer", "amount:integer"),
    ("payouts", "status:teks", "status:enum"),
    ("payouts", "bankInfo:teks", "bank_info:teks"),
    ("payouts", "adminNote:teks", "admin_note:teks"),
    ("payouts", "processedBy:teks", "processed_by:integer"),
    ("payouts", "processedAt:timestamp", "processed_at:timestamp"),
    ("ai_orders", "userId:teks", "user_id:integer"),
    ("ai_orders", "productId:teks", "product_id:teks"),
    ("ai_orders", "productLabel:teks", "product_label:teks"),
    ("ai_orders", "productKind:teks", "product_kind:enum"),
    ("ai_orders", "productAmount:integer", "product_amount:integer"),
    ("ai_orders", "orderId:teks", "order_id:teks"),
    ("ai_orders", "grossAmount:integer", "gross_amount:integer"),
    ("ai_orders", "status:teks", "status:enum"),
    ("ai_orders", "snapToken:teks", "snap_token:teks"),
    ("ai_orders", "redirectUrl:teks", "redirect_url:teks"),
    ("ai_orders", "paymentType:teks", "payment_type:teks"),
    ("ai_orders", "webhookPayload:teks_panjang", "webhook_payload:lain"),
    ("ai_orders", "settledAt:timestamp", "settled_at:timestamp"),
    ("ai_orders", "fulfillmentPending:boolean", "fulfillment_pending:boolean"),
    ("ai_orders", "fulfillmentLease:teks", "fulfillment_lease:teks"),
    (
        "ai_orders",
        "fulfillmentLeaseUntil:timestamp",
        "fulfillment_lease_until:timestamp",
    ),
    // AI: pesan tertanam -> ai_messages; produk tertanam -> tabel produk;
    // uang float -> mikro-IDR; date string -> DATE; refund-race resmi enum.
    ("ai_sessions", "userId:teks", "user_id:integer"),
    ("ai_sessions", "tool:teks", "tool:enum"),
    ("ai_sessions", "messages:teks_panjang", "-"),
    ("ai_messages", "-", "session_id:integer"),
    ("ai_messages", "-", "role:enum"),
    ("ai_messages", "-", "text:teks_panjang"),
    ("ai_messages", "-", "attachments:lain"),
    ("ai_subscriptions", "userId:teks", "user_id:integer"),
    ("ai_subscriptions", "plan:teks", "plan:enum"),
    ("ai_subscriptions", "status:teks", "status:enum"),
    ("ai_subscriptions", "startedAt:timestamp", "started_at:timestamp"),
    ("ai_subscriptions", "expiresAt:timestamp", "expires_at:timestamp"),
    ("ai_subscriptions", "lastOrderId:teks", "last_order_id:teks"),
    ("ai_subscriptions", "appliedOrderIds:lain", "applied_order_ids:lain"),
    ("ai_credit_ledger", "userId:teks", "user_id:integer"),
    ("ai_credit_ledger", "delta:float", "delta_micro:integer"),
    ("ai_credit_ledger", "reason:teks", "reason:enum"),
    ("ai_credit_ledger", "orderId:teks", "order_id:teks"),
    ("ai_credit_ledger", "note:teks", "note:teks"),
    ("ai_usage_daily", "userId:teks", "user_id:integer"),
    ("ai_usage_daily", "date:teks", "date:date"),
    ("ai_usage_daily", "userMessages:integer", "user_messages:integer"),
    ("ai_usage_daily", "tokensUsed:integer", "tokens_used:integer"),
    ("ai_usage_daily", "inputTokens:integer", "input_tokens:integer"),
    ("ai_usage_daily", "outputTokens:integer", "output_tokens:integer"),
    ("ai_usage_daily", "cacheTokens:integer", "cache_tokens:integer"),
    ("ai_usage_daily", "costUsed:float", "cost_used_micro:integer"),
    ("ai_pricing_settings", "inputPer1M:integer", "input_per_1m:integer"),
    ("ai_pricing_settings", "outputPer1M:integer", "output_per_1m:integer"),
    ("ai_pricing_settings", "cachePer1M:integer", "cache_per_1m:integer"),
    ("ai_pricing_settings", "topupProducts:lain", "-"),
    (
        "ai_pricing_settings",
        "minTopupAmount:integer",
        "min_topup_amount:integer",
    ),
    ("ai_pricing_settings", "subscriptionPlans:lain", "-"),
    ("ai_pricing_settings", "taxPercent:float", "tax_percent:float"),
    ("ai_topup_products", "-", "settings_id:integer"),
    ("ai_topup_products", "-", "product_id:teks"),
    ("ai_topup_products", "-", "label:teks"),
    ("ai_topup_products", "-", "amount:integer"),
    ("ai_topup_products", "-", "price:integer"),
    ("ai_topup_products", "-", "urutan:integer"),
    ("ai_subscription_plans", "-", "settings_id:integer"),
    ("ai_subscription_plans", "-", "plan_id:teks"),
    ("ai_subscription_plans", "-", "label:teks"),
    ("ai_subscription_plans", "-", "duration_days:integer"),
    ("ai_subscription_plans", "-", "price:integer"),
    ("ai_subscription_plans", "-", "original_price:integer"),
    ("ai_subscription_plans", "-", "discount_label:teks"),
    ("ai_subscription_plans", "-", "urutan:integer"),
];

/// Skema baru dibandingkan dengan skema aplikasi lama. Setiap perbedaan harus tercatat di
/// [`PERUBAHAN`]. Dilewati bila sumber skema lama tidak ditemukan: sumber lama LMS adalah
/// collection Mongo di `apps/api`, yang belum punya pembaca di helper paritas; agen modul
/// pertama menyediakan sumber itu (atau mengganti pembaca `kolom_lama`) lalu test ini aktif.
#[laravel::test]
async fn paritas_skema_perbedaan_dari_aplikasi_lama_tercatat(_app: Application) -> laravel::Result<()> {
    let migrasi_lama = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../apps/api/database/migrations");
    if !migrasi_lama.exists() {
        eprintln!("dilewati: {} tidak ditemukan", migrasi_lama.display());
        return Ok(());
    }

    let kolom_baru = kolom_skema_baru().await?;
    let mut pelanggaran = Vec::new();
    let (mut dibandingkan, mut berubah) = (0, 0);
    for (tabel, baru) in &kolom_baru {
        // Tata letak tabel framework memang berbeda; tabel yang tidak ada di aplikasi lama bukan milik modul.
        if app::modul::TABEL_FRAMEWORK.contains(&tabel.as_str()) {
            continue;
        }
        let Some(lama) = kolom_lama(&migrasi_lama, tabel)? else {
            continue;
        };

        dibandingkan += 1;
        berubah += periksa_tabel(tabel, baru, &lama, &mut pelanggaran);
    }

    let jumlah_kolom: usize = kolom_baru.values().map(BTreeSet::len).sum();
    eprintln!("Paritas skema: {dibandingkan} tabel, {berubah} perubahan tercatat, {jumlah_kolom} kolom diperiksa");
    assert!(dibandingkan > 0, "tidak ada tabel yang dibandingkan");
    assert!(
        pelanggaran.is_empty(),
        "skema baru berbeda dari skema lama tanpa tercatat:\n{}",
        pelanggaran.join("\n")
    );

    Ok(())
}

/// Kolom tiap tabel pada database uji, dengan jenis data yang sudah diseragamkan.
async fn kolom_skema_baru() -> laravel::Result<BTreeMap<String, BTreeSet<Kolom>>> {
    let baris: Vec<(String, String, String, String)> = db::query!(
        "SELECT table_name, column_name, data_type, column_type
         FROM information_schema.columns WHERE table_schema = DATABASE()"
    )
    .select_as()
    .await?;

    let mut kolom: BTreeMap<String, BTreeSet<Kolom>> = BTreeMap::new();
    for (tabel, nama, data_type, column_type) in baris {
        kolom
            .entry(tabel)
            .or_default()
            .insert(format!("{nama}:{}", jenis_mariadb(&data_type, &column_type)));
    }
    Ok(kolom)
}

/// Catat pelanggaran paritas `tabel`; kembalikan banyaknya perubahan yang tercatat untuk tabel itu.
fn periksa_tabel(tabel: &str, baru: &BTreeSet<Kolom>, lama: &BTreeSet<Kolom>, pelanggaran: &mut Vec<String>) -> usize {
    let tercatat: Vec<(&str, &str)> = PERUBAHAN
        .iter()
        .filter(|(t, _, _)| *t == tabel)
        .map(|(_, lama, baru)| (*lama, *baru))
        .collect();

    pelanggaran.extend(
        selisih(lama, baru, &tercatat)
            .into_iter()
            .map(|p| format!("tabel `{tabel}`: {p}")),
    );
    tercatat.len()
}

#[test]
fn sukses_paritas_skema_skema_sama_tanpa_perubahan() {
    let (lama, baru) = (
        himpunan(&["id:integer", "nama:teks"]),
        himpunan(&["id:integer", "nama:teks"]),
    );

    assert!(selisih(&lama, &baru, &[]).is_empty());
}

#[test]
fn gagal_paritas_skema_perbedaan_tanpa_tercatat() {
    let (lama, baru) = (himpunan(&["users:integer"]), himpunan(&["user_id:integer"]));
    let pesan = selisih(&lama, &baru, &[]);

    assert!(
        pesan
            .iter()
            .any(|p| p.contains("`users:integer` dihapus tanpa tercatat")),
        "{pesan:#?}"
    );
    assert!(
        pesan
            .iter()
            .any(|p| p.contains("`user_id:integer` ditambah tanpa tercatat")),
        "{pesan:#?}"
    );
}

#[test]
fn sukses_paritas_skema_perbedaan_tercatat_diterima() {
    let (lama, baru) = (
        himpunan(&["users:integer", "tanggal_lahir:teks"]),
        himpunan(&["user_id:integer", "tanggal_lahir:date"]),
    );
    let tercatat = [
        ("users:integer", "user_id:integer"),
        ("tanggal_lahir:teks", "tanggal_lahir:date"),
    ];

    assert!(selisih(&lama, &baru, &tercatat).is_empty());
    assert!(selisih(&himpunan(&["a:teks"]), &himpunan(&[]), &[("a:teks", "-")]).is_empty());
    assert!(selisih(&himpunan(&[]), &himpunan(&["b:teks"]), &[("-", "b:teks")]).is_empty());
}

#[test]
fn gagal_paritas_skema_perubahan_tercatat_sudah_tidak_terjadi() {
    let skema = himpunan(&["nama:teks"]);
    let pesan = selisih(&skema, &skema, &[("lama:teks", "baru:teks")]);

    assert!(
        pesan.iter().any(|p| p.contains("`lama:teks` tidak ada di skema lama")),
        "{pesan:#?}"
    );
    assert!(
        pesan.iter().any(|p| p.contains("`baru:teks` tidak ada di skema baru")),
        "{pesan:#?}"
    );
}

#[test]
fn sukses_paritas_skema_membaca_kolom_dari_migrasi_php() {
    let dir = DirSementara::buat("create");
    fs::create_dir_all(&dir.0).expect("membuat direktori uji");
    fs::write(dir.0.join("a_create.php"), paket(UP)).expect("menulis berkas uji");

    let kolom = kolom_lama(&dir.0, "contoh").expect("membaca migrasi");

    assert_eq!(
        kolom,
        Some(himpunan(&[
            "id:integer",
            "induk_id:integer",
            "nama:teks",
            "created_at:timestamp",
            "updated_at:timestamp"
        ]))
    );
    assert_eq!(kolom_lama(&dir.0, "tak_ada").expect("membaca migrasi"), None);
}

#[test]
fn sukses_paritas_skema_perubahan_berikutnya_dibaca_tanpa_metode_down() {
    let dir = DirSementara::buat("ubah");
    fs::create_dir_all(&dir.0).expect("membuat direktori uji");
    fs::write(dir.0.join("a_create.php"), paket(UP)).expect("menulis berkas uji");
    fs::write(dir.0.join("b_ubah.php"), paket(UBAH)).expect("menulis berkas uji");

    let kolom = kolom_lama(&dir.0, "contoh").expect("membaca migrasi");

    assert_eq!(
        kolom,
        Some(himpunan(&[
            "id:integer",
            "telepon:teks",
            "nama_lengkap:teks",
            "created_at:timestamp",
            "updated_at:timestamp"
        ]))
    );
}

#[test]
fn sukses_paritas_skema_jenis_kolom_mariadb_diseragamkan() {
    let contoh = [
        ("tinyint", "tinyint(1)", "boolean"),
        ("tinyint", "tinyint(3) unsigned", "integer"),
        ("bigint", "bigint(20) unsigned", "integer"),
        ("varchar", "varchar(255)", "teks"),
        ("longtext", "longtext", "teks_panjang"),
        ("date", "date", "date"),
        ("datetime", "datetime", "timestamp"),
        ("enum", "enum('a','b')", "enum"),
        ("decimal", "decimal(15,2)", "decimal"),
    ];

    for (data_type, column_type, jenis) in contoh {
        assert_eq!(
            jenis_mariadb(data_type, column_type),
            jenis,
            "{data_type} {column_type}"
        );
    }
}

const UP: &str = r#"Schema::create('contoh', function (Blueprint $table) {
    $table->bigIncrements('id');
    $table->string("nama", 255);
    $table->foreignId('induk_id')->constrained()->cascadeOnDelete();
    $table->timestamps();
    $table->index(['a', 'b'], 'contoh_indeks');
    $table->foreign('induk_id')->references('id')->on('induk');
});"#;

const UBAH: &str = r#"Schema::table('contoh', function (Blueprint $table) {
    $table->string('telepon')->nullable();
    $table->renameColumn('nama', 'nama_lengkap');
    $table->dropColumn('induk_id');
});"#;

/// Bungkus isi dengan metode `up()`; isi juga diulang di `down()` dan tidak boleh terbaca.
fn paket(isi: &str) -> String {
    format!("public function up(): void {{\n    {isi}\n}}\npublic function down(): void {{\n    {isi}\n}}\n")
}

fn himpunan(kolom: &[&str]) -> BTreeSet<Kolom> {
    kolom.iter().map(|k| k.to_string()).collect()
}

/// Direktori sementara per test, yang dihapus setelah dipakai.
struct DirSementara(PathBuf);

impl DirSementara {
    fn buat(nama: &str) -> Self {
        Self(std::env::temp_dir().join(format!("lms-paritas-skema-{nama}-{}", std::process::id())))
    }
}

impl Drop for DirSementara {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}
