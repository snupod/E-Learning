use laravel::container::singleton;
use laravel::cookie::EncryptCookies;
use laravel::foundation::ApplicationBuilder;
use laravel::session::StartSession;
use laravel::{Application, inertia, model};

use crate::adaptor::pemeriksa_tugas_kursus::TugasBelajar;
use crate::adaptor::pencatat_statistik_kursus::StatistikKatalog;
use crate::adaptor::pendaftar_media::PendaftarMediaModul;
use crate::adaptor::pengirim_notifikasi::PengirimSosial;
use crate::adaptor::penyedia_enrollment::EnrollmentBelajar;
use crate::adaptor::penyedia_transaksi::TransaksiPembayaran;
use crate::adaptor::penyedia_ulasan::UlasanSosial;
use crate::http::middleware::{HandleInertiaRequests, example_middleware};
use crate::kernel::kontrak::pemeriksa_tugas_kursus::PemeriksaTugasKursus;
use crate::kernel::kontrak::pencatat_statistik_kursus::PencatatStatistikKursus;
use crate::kernel::kontrak::pendaftar_media::PendaftarMedia;
use crate::kernel::kontrak::pengirim_notifikasi::PengirimNotifikasi;
use crate::kernel::kontrak::penyedia_enrollment::PenyediaEnrollment;
use crate::kernel::kontrak::penyedia_transaksi::PenyediaTransaksiPeserta;
use crate::kernel::kontrak::penyedia_ulasan::PenyediaUlasan;
use crate::modules::identitas::models::User;
use crate::routes;

/// Kontrak notifikasi lintas modul (`dyn PengirimNotifikasi`) dipasok adaptor
/// ke modul sosial; pemakai (belajar) hanya mengenal kontrak kernelnya.
#[singleton(as = dyn PengirimNotifikasi)]
async fn daftar_pengirim_notifikasi() -> laravel::Result<PengirimSosial> {
    Ok(PengirimSosial)
}

/// Kontrak pencatatan media terbitan server (`dyn PendaftarMedia`) dipasok
/// adaptor ke modul media; pemakai (belajar) hanya mengenal kontrak kernelnya.
#[singleton(as = dyn PendaftarMedia)]
async fn daftar_pendaftar_media() -> laravel::Result<PendaftarMediaModul> {
    Ok(PendaftarMediaModul)
}

/// Kontrak ulasan kursus (`dyn PenyediaUlasan`) dipasok adaptor ke modul
/// sosial; pemakai (halaman detail katalog) hanya mengenal kontrak kernelnya.
#[singleton(as = dyn PenyediaUlasan)]
async fn daftar_penyedia_ulasan() -> laravel::Result<UlasanSosial> {
    Ok(UlasanSosial)
}

/// Kontrak riwayat transaksi peserta (`dyn PenyediaTransaksiPeserta`) dipasok
/// adaptor ke modul pembayaran; pemakai (halaman belajar) hanya mengenal
/// kontrak kernelnya.
#[singleton(as = dyn PenyediaTransaksiPeserta)]
async fn daftar_penyedia_transaksi_peserta() -> laravel::Result<TransaksiPembayaran> {
    Ok(TransaksiPembayaran)
}

/// Kontrak counter kursus (`dyn PencatatStatistikKursus`) dipasok adaptor ke
/// modul katalog; pemakai (belajar, sosial) hanya mengenal kontrak kernelnya.
#[singleton(as = dyn PencatatStatistikKursus)]
async fn daftar_pencatat_statistik_kursus() -> laravel::Result<StatistikKatalog> {
    Ok(StatistikKatalog)
}

/// Kontrak tugas kursus (`dyn PemeriksaTugasKursus`) dipasok adaptor ke modul
/// belajar; pemakai (kelengkapan & duplikasi katalog) hanya mengenal kontrak
/// kernelnya.
#[singleton(as = dyn PemeriksaTugasKursus)]
async fn daftar_pemeriksa_tugas_kursus() -> laravel::Result<TugasBelajar> {
    Ok(TugasBelajar)
}

/// Kontrak status enrollment (`dyn PenyediaEnrollment`) dipasok adaptor ke
/// modul belajar; pemakai (halaman detail kursus katalog) hanya mengenal
/// kontrak kernelnya agar tidak memicu request 403 saat belum terdaftar.
#[singleton(as = dyn PenyediaEnrollment)]
async fn daftar_penyedia_enrollment() -> laravel::Result<EnrollmentBelajar> {
    Ok(EnrollmentBelajar)
}

laravel::db::migrations!(fn migrations = "database/migrations");

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_migrations(migrations())
        .with_schema(laravel::db::schema!("database/schema"))
        .with_auth(|auth, _| {
            auth.session::<model::Users<User>>();
        })
        .with_routing(|routing, _| {
            routing
                .web(routes::web::routes)
                .api(routes::api::routes)
                .channels(routes::channels::routes)
                .health("/up");
        })
        .with_middleware(|middleware, _| {
            // nginx lokal adalah satu-satunya proxy langsung: tanpa ini aplikasi
            // melihat 127.0.0.1 sebagai IP klien dan mengira permintaan selalu http.
            middleware.trust_proxies(["127.0.0.1"]);

            middleware.web(|web| {
                web.append(inertia::middleware(HandleInertiaRequests))
                    .append(example_middleware)
                    // Demo: sesudah POST /logout, data dikembalikan ke baseline.
                    .append(crate::http::middleware::setelah_keluar);
            });
            // API monolit ini terautentikasi sesi (SPA), bukan token stateless:
            // grup api bawaan tidak memulai sesi sehingga guard sesi modul
            // menolak. Tambahkan pasangan web-tanpa-CSRF (EncryptCookies lalu
            // StartSession, urutan sama seperti grup web) ke grup api agar
            // cookie sesi login identitas terbaca di semua rute /api.
            middleware.api(|api| {
                api.append(EncryptCookies::default()).append(StartSession);
            });
        })
}

pub fn create() -> Application {
    configure().create()
}
