//! Mode demo: memulihkan data ke baseline setiap pengunjung logout.
//!
//! Baseline disimpan sebagai tabel bayangan `demo_snapshot_<tabel>` di database
//! yang sama, diambil `demo:snapshot` setelah data default demo siap. Saat
//! logout dengan `DEMO_MODE` aktif, isi seluruh tabel modul dikembalikan dari
//! bayangan secara sinkron. Tabel framework (sesi, cache, antrean,
//! `migrations`) tidak ikut, jadi sesi tidak tersentuh.
//!
//! Asumsi: demo dipakai satu pengunjung pada satu waktu; dua pengunjung
//! bersamaan bisa saling menimpa saat pemulihan.

use laravel::db::{self, AssertSqlSafe, Connection};

use crate::config::demo::Demo;

/// Awalan tabel bayangan baseline demo.
const AWALAN_SNAPSHOT: &str = "demo_snapshot_";

/// Pola LIKE menemukan tabel bayangan (garis bawah di-escape agar literal).
const POLA_SNAPSHOT: &str = "demo\\_snapshot\\_%";

/// Penanda snapshot lengkap; dibuat terakhir sehingga snapshot parsial
/// (proses terhenti di tengah) tidak pernah dipulihkan.
const TABEL_PENANDA: &str = "demo_snapshot_meta";

/// Mode demo aktif dari section config `Demo` (`DEMO_MODE`).
pub fn aktif() -> bool {
    let config = laravel::config();
    let demo: &Demo = config.section();
    demo.aktif
}

/// Tabel milik modul, urut dependensi seperti `src/modul.rs`.
fn tabel_modul() -> impl Iterator<Item = &'static str> {
    crate::modul::DAFTAR
        .iter()
        .flat_map(|modul| modul.tabel.iter().copied())
}

fn nama_snapshot(tabel: &str) -> String {
    format!("{AWALAN_SNAPSHOT}{tabel}")
}

/// Jalankan SQL tanpa parameter; identitas tabel berasal dari daftar modul,
/// bukan input pengguna.
async fn jalankan(koneksi: &Connection, sql: &str) -> laravel::Result<()> {
    koneksi.query(AssertSqlSafe(sql.to_owned())).statement().await?;
    Ok(())
}

/// Tabel bayangan yang ada sekarang.
async fn tabel_bayangan(koneksi: &Connection) -> laravel::Result<Vec<String>> {
    let sql = format!(
        "SELECT table_name FROM information_schema.tables \
         WHERE table_schema = DATABASE() AND table_name LIKE '{POLA_SNAPSHOT}' \
         ORDER BY table_name"
    );
    let baris = koneksi.query(AssertSqlSafe(sql)).select().await?;
    let mut tabel = Vec::with_capacity(baris.len());
    for baris in baris {
        let nama: String = baris.try_get(0)?;
        tabel.push(nama);
    }
    Ok(tabel)
}

/// Hapus semua tabel bayangan (termasuk penanda) bila ada.
async fn buang_snapshot(koneksi: &Connection) -> laravel::Result<()> {
    for tabel in tabel_bayangan(koneksi).await? {
        jalankan(koneksi, &format!("DROP TABLE IF EXISTS `{tabel}`")).await?;
    }
    Ok(())
}

/// Ambil baseline dari isi database sekarang: salin seluruh tabel modul ke
/// tabel bayangan. Mengganti snapshot lama; aman dijalankan ulang. Jalankan
/// setelah data default demo siap dan sebelum demo dibuka ke pengunjung.
pub async fn ambil_snapshot() -> laravel::Result<()> {
    let koneksi = db::default_connection()?;
    buang_snapshot(&koneksi).await?;
    for tabel in tabel_modul() {
        let bayangan = nama_snapshot(tabel);
        jalankan(&koneksi, &format!("CREATE TABLE `{bayangan}` LIKE `{tabel}`")).await?;
        jalankan(&koneksi, &format!("INSERT INTO `{bayangan}` SELECT * FROM `{tabel}`")).await?;
    }
    jalankan(
        &koneksi,
        &format!("CREATE TABLE `{TABEL_PENANDA}` (`diambil_pada` DATETIME NOT NULL) ENGINE=InnoDB"),
    )
    .await?;
    jalankan(
        &koneksi,
        &format!("INSERT INTO `{TABEL_PENANDA}` VALUES (CURRENT_TIMESTAMP)"),
    )
    .await?;
    Ok(())
}

/// Ada snapshot lengkap (penanda + bayangan tiap tabel modul)?
async fn snapshot_lengkap(koneksi: &Connection) -> laravel::Result<bool> {
    let bayangan = tabel_bayangan(koneksi).await?;
    if !bayangan.iter().any(|tabel| tabel == TABEL_PENANDA) {
        return Ok(false);
    }
    Ok(tabel_modul().all(|tabel| bayangan.iter().any(|b| b == &nama_snapshot(tabel))))
}

/// Pulihkan seluruh tabel modul dari baseline. Seluruh perubahan data terjadi
/// dalam satu transaksi: gagal di tengah berarti data lama utuh.
pub async fn pulihkan() -> laravel::Result<()> {
    let koneksi = db::default_connection()?;
    if !snapshot_lengkap(&koneksi).await? {
        return Err(laravel::Error::msg(
            "baseline demo belum ada atau tidak lengkap; jalankan `demo:snapshot` dulu",
        ));
    }
    let tabel: Vec<&str> = tabel_modul().collect();
    let mut transaksi = koneksi.begin().await?;
    // Foreign key dimatikan pada koneksi transaksi ini: skema punya
    // self-reference (mis. `discussion_replies.parent_reply_id`) sehingga
    // urutan hapus/sisip per baris tidak bisa dijamin dari urutan tabel.
    transaksi
        .query(AssertSqlSafe("SET FOREIGN_KEY_CHECKS=0".to_owned()))
        .statement()
        .await?;
    let hasil = async {
        for tabel in tabel.iter().rev() {
            transaksi
                .query(AssertSqlSafe(format!("DELETE FROM `{tabel}`")))
                .statement()
                .await?;
        }
        for tabel in &tabel {
            transaksi
                .query(AssertSqlSafe(format!(
                    "INSERT INTO `{tabel}` SELECT * FROM `{}`",
                    nama_snapshot(tabel)
                )))
                .statement()
                .await?;
        }
        Ok(())
    }
    .await;
    // Selalu kembalikan pengaturan sesi sebelum koneksi kembali ke pool.
    transaksi
        .query(AssertSqlSafe("SET FOREIGN_KEY_CHECKS=1".to_owned()))
        .statement()
        .await?;
    match hasil {
        Ok(()) => transaksi.commit().await?,
        Err(galat) => {
            let _ = transaksi.rollback().await;
            return Err(galat);
        }
    }
    Ok(())
}

/// Dipanggil handler logout: pulihkan bila `DEMO_MODE` aktif. Kegagalan
/// dicatat dan tidak menggagalkan logout.
pub async fn pulihkan_setelah_logout() {
    if !aktif() {
        return;
    }
    if let Err(galat) = pulihkan().await {
        tracing::error!(error = %galat, "pemulihan data demo gagal");
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeSet;

    #[test]
    fn tabel_modul_unik_dan_snapshot_muat_nama_kolom() {
        let tabel: Vec<&str> = tabel_modul().collect();
        let unik: BTreeSet<&str> = tabel.iter().copied().collect();
        assert_eq!(unik.len(), tabel.len(), "ada tabel modul ganda di src/modul.rs");
        assert!(!tabel.is_empty());
        // Batas identifier MariaDB 64 karakter.
        for tabel in tabel {
            assert!(nama_snapshot(tabel).len() <= 64, "{tabel}");
        }
    }

    #[test]
    fn tabel_modul_urut_dependensi_pemilik_lebih_dasar_dulu() {
        // `users` (identitas) harus muncul sebelum tabel modul lain yang
        // merujuknya, supaya urutan hapus terbalik aman bila FK dimatikan.
        let tabel: Vec<&str> = tabel_modul().collect();
        let posisi = |nama: &str| tabel.iter().position(|t| *t == nama).unwrap();
        assert!(posisi("users") < posisi("courses"));
        assert!(posisi("courses") < posisi("enrollments"));
    }
}
