//! Logika murni modul identitas: aturan OTP, challenge email, token SSO, akun, dan
//! keputusan Google — hanya std, jiff, dan kernel. Klaim atomik, hash sandi, dan
//! pengiriman email adalah urusan lapisan aksi.

pub mod akun;
pub mod challenge;
pub mod google;
pub mod otp;
pub mod sandi;
pub mod sso;
pub mod token_api;
