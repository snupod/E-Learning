# Catatan — Integrasi token API untuk web AI (16 Des 2026)

## Yang dikerjakan
- Migrasi `2026_12_16_190001_create_api_tokens_table` dijalankan terpusat (`laravel migrate`, 1 file).
- Proses `identitas_token_api` didaftarkan di DAFTAR + TUGAS (Berjalan; kategori sukses/gagal ada, alur/peringatan/performa belum).
- Nama test token_auth diselaraskan konvensi: `sukses_/gagal_identitas_token_api_*`.
- Server restart dengan kode token: `dev:server` kini `cargo run -- serve --port=8123` (package.json).
- App AI (Projects/AI): login sendiri via form → POST /api/auth/token → Bearer; SSO dicabut (agen AI, repo AI).

## Keputusan
- Bearer token: hash HMAC-SHA256 di DB, plaintext sekali tampil, dicabut via DELETE /api/auth/token.
- Guard ApiTokens: bearer dulu, tanpa bearer delegasi ke guard sesi (fallback) — sesi web/api tetap jalan.
- Port LMS 8123 permanen di script dev (8000 = Landing pengguna, tak disentuh).

## Verifikasi (server nyata 8123, kurator)
- POST /api/auth/token password salah → 401 `Email atau password salah`.
- Benar → token 64 hex, user student.
- GET /api/ai/sessions Bearer → 200; GET /api/auth/me Bearer → 200.
- DELETE /api/auth/token → 200; sesudahnya Bearer → 401.
- User uji dihapus sesudah smoke (cascade token ikut).
- cargo test matriks_uji 16 lulus; token_auth 6 lulus.

## Insiden ICE incremental
- rustc ICE dep-graph korup akibat build paralel berbagi target/debug incremental.
- Obat dipakai: hapus target/debug/incremental + CARGO_INCREMENTAL=0 untuk start server.
- Rekomendasi: satu penulis target pada satu waktu; bila ICE muncul lagi, hapus incremental lalu build ulang.

## Lanjutan
- App AI perlu GOOGLE_CLIENT_ID diisi pengguna untuk login Google LMS (fitur sama: 503 jujur bila kosong).
- THROTTLE_CONTACT_LIMIT & ES_SYNC_INTERVAL_MS masih Env::from_process (residu config-section).
- Performa 44 proses tersisa; job thumbnail/PDF sertifikat; guard peran per-record di CoursePolicy dkk.
