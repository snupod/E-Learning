//! Pemutus sirkuit pencarian: keputusan murni dari hitungan kegagalan
//! beruntun dan cap waktu (milidetik epoch dipasok pemanggil).
//! Perilaku lama: 3 kegagalan beruntun membuka pemutus selama 30 detik,
//! selama itu pencarian langsung memakai fallback; kesuksesan mereset.

/// Jumlah kegagalan beruntun yang membuka pemutus (perilaku lama).
pub const AMBANG_GAGAL: u32 = 3;
/// Lama pemutus terbuka dalam milidetik (perilaku lama).
pub const DURASI_TERBUKA_MS: u64 = 30_000;

/// Keadaan pemutus sirkuit: kegagalan beruntun terakhir dan batas waktu
/// terbukanya (0 = tertutup).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Pemutus {
    pub gagal_beruntun: u32,
    pub terbuka_sampai_ms: u64,
}

impl Pemutus {
    /// Pemutus baru yang tertutup.
    pub fn baru() -> Self {
        Pemutus::default()
    }

    /// Benarkah fallback harus melayani pada saat `sekarang_ms`?
    pub fn fallback_aktif(&self, sekarang_ms: u64) -> bool {
        self.terbuka_sampai_ms > 0 && sekarang_ms < self.terbuka_sampai_ms
    }

    /// Catat satu kesuksesan: hitungan dan jendela terbuka direset.
    pub fn catat_sukses(&mut self) {
        self.gagal_beruntun = 0;
        self.terbuka_sampai_ms = 0;
    }

    /// Catat satu kegagalan pada `sekarang_ms`; mencapai ambang membuka
    /// pemutus sampai `sekarang_ms + DURASI_TERBUKA_MS`. Kegagalan setelah
    /// jendela lewat membuka lagi jendela baru (perilaku lama).
    pub fn catat_gagal(&mut self, sekarang_ms: u64) {
        self.gagal_beruntun += 1;
        if self.gagal_beruntun >= AMBANG_GAGAL {
            self.terbuka_sampai_ms = sekarang_ms + DURASI_TERBUKA_MS;
        }
    }
}
