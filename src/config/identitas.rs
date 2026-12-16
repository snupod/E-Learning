use laravel::config::Section;

/// Akun admin awal untuk seeder identitas.
#[derive(Debug, Clone, Section)]
pub struct Identitas {
    #[env("ADMIN_NAME")]
    pub admin_name: Option<String>,
    #[env("ADMIN_EMAIL")]
    pub admin_email: Option<String>,
    #[env("ADMIN_PASSWORD")]
    pub admin_password: Option<String>,
}
