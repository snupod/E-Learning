use app::kernel::galat::JenisGalat;
use app::modules::belajar::domain::{
    FaktaPosisiVideo, TransisiSelesaiKursus, boleh_tandai_selesai, item_dihitung_selesai, periksa_posisi_video,
    persen_selesai, transisi_selesai_kursus, tugas_dihitung_selesai,
};

#[test]
fn alur_belajar_progres() {
    // Item video selesai -> kuis percobaan habis -> total persen mencapai 100.
    assert!(item_dihitung_selesai("video", true, false, 0, 0));
    assert!(item_dihitung_selesai("quiz", false, false, 3, 3));
    assert_eq!(persen_selesai(2, 2), 100);
    assert_eq!(
        transisi_selesai_kursus(100, 2, false),
        TransisiSelesaiKursus::BaruSelesai
    );
}

#[test]
fn sukses_belajar_progres_persen_dan_transisi() {
    assert_eq!(persen_selesai(1, 3), 33); // lantai, bukan bulat
    assert_eq!(persen_selesai(0, 0), 0);
    assert_eq!(persen_selesai(5, 4), 100); // dijepit
    assert_eq!(transisi_selesai_kursus(100, 3, true), TransisiSelesaiKursus::Tetap);
    assert_eq!(
        transisi_selesai_kursus(50, 3, true),
        TransisiSelesaiKursus::BatalSelesai
    );
    assert_eq!(transisi_selesai_kursus(0, 0, false), TransisiSelesaiKursus::Tetap);
}

#[test]
fn sukses_belajar_progres_tugas_dihitung_selesai() {
    // Esai yang sudah dinilai selalu terhitung walau lulus=false.
    assert!(tugas_dihitung_selesai("essay", true, false, 10, 70, 1, 3));
    // MCQ: lulus, atau nilai mencapai batas, atau percobaan habis.
    assert!(tugas_dihitung_selesai("mcq", true, true, 0, 70, 1, 3));
    assert!(tugas_dihitung_selesai("mcq", true, false, 80, 70, 1, 3));
    assert!(tugas_dihitung_selesai("mcq", true, false, 10, 70, 3, 3));
    // Belum dinilai tidak pernah terhitung; maks 0 bukan "habis".
    assert!(!tugas_dihitung_selesai("essay", false, true, 100, 70, 9, 0));
    assert!(!tugas_dihitung_selesai("mcq", true, false, 10, 70, 9, 0));
}

#[test]
fn sukses_belajar_progres_posisi_video_berurutan() {
    let mulai = FaktaPosisiVideo {
        position_sec: 30,
        elapsed_sec: 31,
        ada_mulai: true,
        sudah_tuntas: false,
        finished_flag: false,
        duration_sec: Some(120),
    };
    assert!(periksa_posisi_video(&mulai).is_ok());
    let tuntas = FaktaPosisiVideo {
        finished_flag: true,
        position_sec: 119,
        elapsed_sec: 121,
        ..mulai
    };
    assert!(periksa_posisi_video(&tuntas).is_ok());
}

#[test]
fn gagal_belajar_progres_tandai_video_belum_tuntas() {
    let err = boleh_tandai_selesai("video", false, false, false).unwrap_err();
    assert_eq!(err.pesan, "Tonton video dari awal sampai akhir terlebih dahulu");
    assert!(boleh_tandai_selesai("video", true, false, false).is_ok());
    assert!(boleh_tandai_selesai("article", false, false, false).is_ok());
}

#[test]
fn gagal_belajar_progres_tandai_kuis_belum_lulus() {
    let err = boleh_tandai_selesai("quiz", false, false, false).unwrap_err();
    assert_eq!(err.jenis, JenisGalat::TidakValid);
    assert_eq!(err.pesan, "Selesaikan dan lulus kuis terlebih dahulu");
    // Percobaan habis boleh menandai selesai walau tidak lulus.
    assert!(boleh_tandai_selesai("quiz", false, false, true).is_ok());
}

#[test]
fn gagal_belajar_progres_posisi_melompat() {
    let fakta = FaktaPosisiVideo {
        position_sec: 90,
        elapsed_sec: 10,
        ada_mulai: true,
        sudah_tuntas: false,
        finished_flag: false,
        duration_sec: Some(300),
    };
    let err = periksa_posisi_video(&fakta).unwrap_err();
    assert_eq!(err.pesan, "Video harus diputar berurutan dengan kecepatan normal");
    let tanpa_mulai = FaktaPosisiVideo {
        ada_mulai: false,
        ..fakta
    };
    assert!(periksa_posisi_video(&tanpa_mulai).is_err());
}

#[test]
fn gagal_belajar_progres_posisi_klaim_selesai_dini() {
    let fakta = FaktaPosisiVideo {
        position_sec: 50,
        elapsed_sec: 50,
        ada_mulai: true,
        sudah_tuntas: false,
        finished_flag: true,
        duration_sec: Some(300),
    };
    let err = periksa_posisi_video(&fakta).unwrap_err();
    assert_eq!(err.pesan, "Tonton video sampai akhir terlebih dahulu");
}

#[test]
fn peringatan_belajar_progres_tanpa_peringatan() {
    // Item yang sudah tuntas dilewati dari semua pemeriksaan posisi.
    let fakta = FaktaPosisiVideo {
        position_sec: 9999,
        elapsed_sec: 0,
        ada_mulai: false,
        sudah_tuntas: true,
        finished_flag: true,
        duration_sec: None,
    };
    assert!(periksa_posisi_video(&fakta).is_ok());
}
