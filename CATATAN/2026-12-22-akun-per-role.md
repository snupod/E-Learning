# Akun demo untuk tiap peran (2026-12-22)

Tujuan: `demo:akun` membuat satu akun untuk masing-masing peran (siswa, mentor,
admin) supaya instalasi demo bisa langsung dicoba dari sudut pandang tiap peran.

## Keputusan

- Akun tetap dibuat di `demo:akun` (bukan seeder umum), karena kredensial tetap
  hanya untuk instalasi demo dan tidak ikut `db:seed` di lingkungan lain.
- Satu daftar `DAFTAR_AKUN` di `src/demo/akun.rs` menjadi satu-satunya definisi
  akun demo; email admin tetap `demo@lms.test` agar tidak berubah, ditambah
  `mentor@lms.test` (mentor) dan `siswa@lms.test` (siswa).
- Sandi sama untuk semua akun demo: `demo-lms`.
- Idempoten lewat `first_or_create`: akun yang sudah ada tidak diubah, termasuk
  sandinya.

## Hasil

- `src/demo/akun.rs`, `src/console/demo.rs`, `tests/demo/akun.rs` diperbarui;
  baris TUGAS demo menyebut catatan ini.
- Akun dibuat di database lokal lewat `cargo run -- demo:akun`: `siswa@lms.test`,
  `mentor@lms.test`, `demo@lms.test` (admin) — sandi semua akun `demo-lms`.
- Verifikasi: `cargo test` seluruh suite hijau (0 gagal), di antaranya
  `cargo test --test demo` 10/10; `cargo clippy --all-targets -- -D warnings`
  bersih; rustfmt rapi.

## Lanjutan

- Baseline demo perlu disiapkan ulang (`demo:persiapan --force`) agar akun baru
  ikut tersimpan dan pulih setelah logout; deploy demo sudah menjalankannya.
