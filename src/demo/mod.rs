//! Mode demo: salinan keadaan awal database, dan pemulihannya saat sesi demo berakhir.
//!
//! Salinan disimpan sebagai tabel `demo_baseline_<tabel>` di database demo yang sama.
//! Sebelum mengubah apa pun, pemulihan memastikan database yang tersambung memang database
//! demo yang dikonfigurasi (`DEMO_DATABASE`), sehingga database lain tidak mungkin tersentuh.
//!
//! Alurnya sama dengan aplikasi medical di server demo: `demo:persiapan` menyimpan
//! baseline, logout memicu pemulihan lewat middleware, dan deploy menjalankan ulang
//! seluruh rangkaiannya.

use laravel::db::{self, AssertSqlSafe};

use crate::config::demo::Demo;
use crate::modul::TABEL_FRAMEWORK;

pub mod akun;

/// Awalan tabel salinan baseline.
const AWALAN: &str = "demo_baseline_";

/// Konfigurasi mode demo yang sedang berlaku.
fn konfigurasi() -> Demo {
    laravel::config().section::<Demo>().clone()
}

/// Nama database yang sedang dipakai koneksi bawaan; `None` bila koneksi tidak memilih database.
pub async fn nama_database() -> laravel::Result<Option<String>> {
    db::query!("SELECT DATABASE() AS nama").scalar::<String>().await
}

/// Pastikan mode demo aktif dan tersambung ke database demo; kembalikan nama databasenya.
pub async fn pastikan_demo() -> laravel::Result<String> {
    let pengaturan = konfigurasi();

    if !pengaturan.aktif {
        return Err(laravel::Error::msg("Mode demo tidak aktif (DEMO_MODE)."));
    }

    let Some(diharapkan) = pengaturan.database.as_deref().filter(|nama| !nama.is_empty()) else {
        return Err(laravel::Error::msg(
            "DEMO_DATABASE belum diisi; pemulihan demo ditutup.",
        ));
    };

    let nama = nama_database().await?.unwrap_or_default();
    if !cocok(&nama, diharapkan) {
        return Err(laravel::Error::msg(format!(
            "Database aktif `{nama}` bukan database demo `{diharapkan}`; pemulihan dibatalkan."
        )));
    }

    Ok(nama)
}

/// Nama database cocok bila sama dengan yang dikonfigurasi, atau salinan test bersuffix
/// `_<angka>` (test paralel memakai `lms_test_1`, `_2`, dan seterusnya).
fn cocok(nama: &str, diharapkan: &str) -> bool {
    nama == diharapkan
        || nama
            .strip_prefix(diharapkan)
            .and_then(|sisa| sisa.strip_prefix('_'))
            .is_some_and(|nomor| !nomor.is_empty() && nomor.chars().all(|c| c.is_ascii_digit()))
}

/// Seluruh tabel dasar pada database aktif.
async fn tabel_dasar() -> laravel::Result<Vec<String>> {
    let baris = db::query!(
        "SELECT table_name AS nama FROM information_schema.tables \
         WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE' ORDER BY table_name"
    )
    .select()
    .await?;

    let mut tabel = Vec::with_capacity(baris.len());
    for baris in baris {
        let nama: String = baris.try_get("nama")?;
        tabel.push(nama);
    }

    Ok(tabel)
}

/// Tabel salinan baseline yang ada sekarang.
fn tabel_baseline(semua: &[String]) -> Vec<String> {
    semua.iter().filter(|nama| nama.starts_with(AWALAN)).cloned().collect()
}

/// Tabel aplikasi: bukan tabel runtime framework dan bukan tabel salinan.
fn tabel_aplikasi(semua: &[String]) -> Vec<String> {
    semua
        .iter()
        .filter(|nama| !nama.starts_with(AWALAN) && !TABEL_FRAMEWORK.contains(&nama.as_str()))
        .cloned()
        .collect()
}

/// Nama tabel dari katalog skema hanya boleh huruf, angka, dan garis bawah sebelum masuk ke SQL.
fn pastikan_nama(nama: &str) -> laravel::Result<()> {
    let aman = !nama.is_empty() && nama.chars().all(|c| c.is_ascii_alphanumeric() || c == '_');

    if aman {
        Ok(())
    } else {
        Err(laravel::Error::msg(format!(
            "Nama tabel `{nama}` tidak aman dipakai SQL."
        )))
    }
}

/// Jalankan satu rangkaian pernyataan SQL pada satu koneksi yang sama.
async fn jalankan(sql: String) -> laravel::Result<()> {
    if sql.trim().is_empty() {
        return Ok(());
    }

    let koneksi = db::default_connection()?;

    match koneksi.query(AssertSqlSafe(sql)).unprepared().await {
        Ok(_) => Ok(()),
        Err(galat) => {
            // Pemeriksaan kunci asing tidak boleh tertinggal mati di koneksi itu.
            let _ = koneksi
                .query(AssertSqlSafe("SET FOREIGN_KEY_CHECKS=1"))
                .unprepared()
                .await;

            Err(galat)
        }
    }
}

/// Salin seluruh tabel aplikasi sebagai baseline demo; `paksa` membuat ulang bila sudah ada.
pub async fn siapkan(paksa: bool) -> laravel::Result<usize> {
    pastikan_demo().await?;

    let semua = tabel_dasar().await?;
    let lama = tabel_baseline(&semua);
    if !lama.is_empty() {
        if !paksa {
            return Err(laravel::Error::msg(format!(
                "Baseline demo sudah ada ({} tabel); jalankan ulang dengan --force untuk menggantinya.",
                lama.len()
            )));
        }

        let mut sql = String::new();
        for nama in &lama {
            pastikan_nama(nama)?;
            sql.push_str(&format!("DROP TABLE IF EXISTS `{nama}`;"));
        }
        jalankan(sql).await?;
    }

    let tabel = tabel_aplikasi(&semua);
    let mut sql = String::new();
    for nama in &tabel {
        pastikan_nama(nama)?;
        sql.push_str(&format!(
            "CREATE TABLE `{AWALAN}{nama}` LIKE `{nama}`;\
             INSERT INTO `{AWALAN}{nama}` SELECT * FROM `{nama}`;"
        ));
    }
    jalankan(sql).await?;

    Ok(tabel.len())
}

/// Pulihkan seluruh data aplikasi ke baseline demo, lalu kosongkan tabel runtime.
pub async fn pulihkan() -> laravel::Result<()> {
    pastikan_demo().await?;

    let semua = tabel_dasar().await?;
    let baseline = tabel_baseline(&semua);
    if baseline.is_empty() {
        return Err(laravel::Error::msg(
            "Baseline demo belum ada; jalankan `demo:persiapan` lebih dulu.",
        ));
    }

    let mut sql = String::from("SET FOREIGN_KEY_CHECKS=0;");
    for nama in TABEL_FRAMEWORK
        .iter()
        .filter(|nama| semua.iter().any(|t| t.as_str() == **nama))
    {
        pastikan_nama(nama)?;
        sql.push_str(&format!("TRUNCATE TABLE `{nama}`;"));
    }
    for salinan in &baseline {
        let nama = salinan.strip_prefix(AWALAN).unwrap_or_default();
        pastikan_nama(nama)?;
        pastikan_nama(salinan)?;
        sql.push_str(&format!(
            // DELETE, bukan TRUNCATE: MariaDB lokal gagal TRUNCATE pada induk
            // kunci asing (users) dengan error 194 "Tablespace is missing".
            // Id eksplisit tetap dipulihkan; penghitung auto-increment menyesuaikan.
            "DELETE FROM `{nama}`;INSERT INTO `{nama}` SELECT * FROM `{salinan}`;"
        ));
    }
    sql.push_str("SET FOREIGN_KEY_CHECKS=1;");

    jalankan(sql).await
}

#[cfg(test)]
mod tests {
    use super::cocok;

    #[test]
    fn guard_database_demo_hanya_menerima_database_demo() {
        assert!(cocok("lms_demo", "lms_demo"));
        assert!(cocok("lms_demo_1", "lms_demo"));
        assert!(!cocok("lms_demo_lain", "lms_demo"));
        assert!(!cocok("lms_demo_", "lms_demo"));
        assert!(!cocok("lms", "lms_demo"));
        assert!(!cocok("", "lms_demo"));
    }
}
