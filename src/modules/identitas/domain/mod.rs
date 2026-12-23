//! Logika murni modul identitas: aturan OTP, challenge email, token SSO, akun,
//! keputusan Google, dan TOTP 2FA (RFC 6238) — hanya std, jiff, kernel, dan crate
//! kripto murni `hmac`/`sha1` untuk TOTP. Klaim atomik, hash sandi, dan pengiriman
//! email adalah urusan lapisan aksi.

pub mod akun;
pub mod challenge;
pub mod dua_faktor;
pub mod google;
pub mod otp;
pub mod sandi;
pub mod sso;
pub mod token_api;
pub mod totp;
