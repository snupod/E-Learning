//! Model pengguna milik modul identitas (tabel `users`).
//!
//! Model auth inilah yang kelak didaftarkan sebagai model guard sesi di `src/app.rs`
//! menggantikan model scaffold `src/models/user.rs` (lihat CATATAN integrasi).
//! Kolom `password` dan `remember_token` tidak pernah ter-serialize.

use laravel::auth::{Authenticatable, MustVerifyEmail, RememberToken, policy};
use laravel::hash::PasswordHash;
use laravel::mail::Address;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

/// Peran pengguna. Teks serialisasi wajib sama dengan konstanta di `domain::akun`.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum Role {
    /// Siswa — peran bawaan semua akun baru.
    #[default]
    Student,
    /// Mentor/pengajar — dibuat oleh admin atau seeder.
    Mentor,
    /// Pembuat kursus — setara mentor untuk panel kursus.
    Creator,
    /// Penulis artikel — hanya panel artikel.
    Writer,
    /// Pengelola — dibuat lewat seeder, bukan formulir.
    Admin,
}

impl Role {
    /// Teks peran di basis data/API (`"student"`, `"mentor"`, `"creator"`, `"writer"`, `"admin"`).
    pub fn sebagai_str(&self) -> &'static str {
        match self {
            Self::Student => super::super::domain::akun::PERAN_SISWA,
            Self::Mentor => super::super::domain::akun::PERAN_MENTOR,
            Self::Creator => super::super::domain::akun::PERAN_PEMBUAT,
            Self::Writer => super::super::domain::akun::PERAN_PENULIS,
            Self::Admin => super::super::domain::akun::PERAN_ADMIN,
        }
    }

    /// Peran dari teksnya; teks tak dikenal menjadi `None`.
    pub fn dari_str(teks: &str) -> Option<Self> {
        match teks {
            super::super::domain::akun::PERAN_SISWA => Some(Self::Student),
            super::super::domain::akun::PERAN_MENTOR => Some(Self::Mentor),
            super::super::domain::akun::PERAN_PEMBUAT => Some(Self::Creator),
            super::super::domain::akun::PERAN_PENULIS => Some(Self::Writer),
            super::super::domain::akun::PERAN_ADMIN => Some(Self::Admin),
            _ => None,
        }
    }
}

#[model]
#[derive(Authenticatable, MustVerifyEmail)]
pub struct User {
    pub id: u64,
    pub name: String,
    pub email: String,
    pub email_verified_at: Option<Timestamp>,
    /// Hash sandi bcrypt. Akun Google murni menyimpan hash acak tak dikenal siapa pun
    /// dan `password_set=false` menandai sandi belum diatur pengguna sendiri.
    #[serde(skip)]
    pub password: PasswordHash,
    /// Subject (id) Google tertaut, unik bila terisi.
    pub google_subject: Option<String>,
    /// True bila sandi pernah diatur pengguna sendiri.
    #[default]
    pub password_set: bool,
    #[default]
    pub role: Role,
    #[default]
    pub bio: String,
    #[default]
    pub avatar_url: String,
    #[default]
    pub is_active: bool,
    #[serde(skip)]
    pub remember_token: Option<RememberToken>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

/// Alamat email untuk pengiriman mail framework (otp/link memakai alamat mentah).
impl From<&User> for Address {
    fn from(user: &User) -> Self {
        Address::new(&user.email).with_name(&user.name)
    }
}

/// Kebijakan pengguna: kelola oleh admin; profil diubah pemiliknya atau admin.
pub struct UserPolicy;

#[policy]
impl UserPolicy {
    /// Hanya admin yang mengelola akun lain (daftar/buat/ekspor/ubah peran & status).
    pub fn manage(user: &User, _target: &User) -> bool {
        user.role == Role::Admin
    }

    /// Profil boleh diubah pemiliknya sendiri atau admin.
    pub fn update_profile(user: &User, target: &User) -> bool {
        user.id == target.id || user.role == Role::Admin
    }
}

#[factory(User)]
pub struct UserFactory;

impl UserFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<User> {
        create!(User {
            name: fake.name(),
            email: fake.unique().email(),
            email_verified_at: laravel::now(),
            password: "password",
        })
    }

    /// Akun belum terverifikasi emailnya.
    pub fn unverified(self) -> Self {
        self.state(|user, _| user.email_verified_at(None::<Timestamp>))
    }

    /// Akun mentor.
    pub fn mentor(self) -> Self {
        self.state(|user, _| user.role(Role::Mentor))
    }

    /// Akun admin.
    pub fn admin(self) -> Self {
        self.state(|user, _| user.role(Role::Admin))
    }

    /// Akun yang dinonaktifkan (tidak bisa masuk).
    pub fn nonaktif(self) -> Self {
        self.state(|user, _| user.is_active(false))
    }

    /// Akun Google murni: sandi belum diatur pengguna, subject Google terisi.
    pub fn pengguna_google(self) -> Self {
        self.state(|user, _| {
            user.password_set(false)
                .google_subject(Some("subject-google-uji".to_owned()))
        })
    }
}
