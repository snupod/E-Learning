use laravel::config::Section;

/// Tujuan probe/penerusan modul pengaturan (health Mailpit, email kontak).
/// Node ES dan endpoint S3 untuk probe health dibaca modul dari section
/// [`Pencarian`](super::pencarian::Pencarian) dan
/// [`Penyimpanan`](super::penyimpanan::Penyimpanan).
#[derive(Debug, Clone, Section)]
pub struct Probe {
    #[env("MAILPIT_URL")]
    pub mailpit_url: Option<String>,
    /// Tujuan teruskan pesan kontak; kosong berarti tidak diteruskan.
    #[env("CONTACT_EMAIL_TO")]
    pub contact_email_to: Option<String>,
}
