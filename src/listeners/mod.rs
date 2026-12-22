use laravel::event::{Event, listener};
use laravel::model::Created;

use crate::adaptor::galat::ke_galat_framework;
use crate::events::{KursusBerubah, KursusDiikuti, PenggunaDikelolaAdmin};
use crate::modules::belajar::models::Enrollment;
use crate::modules::identitas::models::User;
use crate::modules::pencarian::actions::sinkronkan_satu_kursus;
use crate::modules::pengaturan::actions as pengaturan_actions;
use crate::modules::pengaturan::domain::audit::AuditMasuk;

/// Sinkronkan satu kursus ke indeks pencarian setiap kali kursus berubah.
/// Kegagalan dikembalikan agar pemanggil background mencatatnya; reindex
/// berkala tetap menjadi jaring pengaman.
#[listener]
pub async fn sinkron_kursus_pencarian(event: Event<KursusBerubah>) -> laravel::Result<()> {
    sinkronkan_satu_kursus(event.course_id)
        .await
        .map_err(ke_galat_framework)
}

/// Teruskan setiap baris enrollment yang baru dibuat menjadi
/// [`KursusDiikuti`]. Event model ini tidak pernah berjalan untuk duplikat
/// (grant yang menemukan baris lama tidak membuat baris baru), jadi peserta
/// yang sudah terdaftar tidak mengirim event lagi.
#[listener]
pub async fn teruskan_enrollment_baru(event: Event<Created<Enrollment>>) -> laravel::Result<()> {
    let enrollment = &event.model;
    // Kegagalan pendengar turunan tidak boleh menggagalkan pembuatan
    // enrollment yang sudah tersimpan (event model memakai Failure::Propagate).
    let _ = KursusDiikuti {
        enrollment_id: enrollment.id,
        user_id: enrollment.user_id,
        course_id: enrollment.course_id,
        source: enrollment.source.clone(),
    }
    .dispatch()
    .await;
    Ok(())
}

/// Catat audit pendaftaran kursus. Aplikasi lama memakai `course.enrolled`
/// untuk reindex pencarian; di sini counter kursus sudah mengabari
/// `KursusBerubah`, jadi pendengar ini mengisi jejak audit yang belum ada.
#[listener]
pub async fn catat_audit_kursus_diikuti(event: Event<KursusDiikuti>) {
    // Peran aktor dibaca dari identitas; kegagalan baca tidak menggagalkan audit.
    let peran = match User::find(event.user_id).await {
        Ok(Some(user)) => user.role.sebagai_str().to_owned(),
        _ => String::new(),
    };
    pengaturan_actions::catat_audit(
        AuditMasuk {
            aktor_id: event.user_id.to_string(),
            peran,
            aksi: "course.enrolled".to_owned(),
            tipe_target: "enrollment".to_owned(),
            id_target: event.enrollment_id.to_string(),
        },
        serde_json::json!({
            "userId": event.user_id,
            "courseId": event.course_id,
            "source": event.source,
        }),
    )
    .await;
}

/// Catat audit aksi admin pada akun pengguna (`user.create`/`user.update`).
#[listener]
pub async fn catat_audit_pengguna_admin(event: Event<PenggunaDikelolaAdmin>) {
    pengaturan_actions::catat_audit(
        AuditMasuk {
            aktor_id: event.aktor_id.to_string(),
            peran: event.aktor_peran.clone(),
            aksi: event.aksi.sebagai_str().to_owned(),
            tipe_target: "user".to_owned(),
            id_target: event.target_id.to_string(),
        },
        event.meta.clone(),
    )
    .await;
}
