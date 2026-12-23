use app::modules::sosial::domain::{JenisNotifikasi, dedup_penerima, jatuh_tempo_ping, target_balasan_diskusi};

#[test]
fn alur_sosial_notifikasi() {
    let tujuan = dedup_penerima(&[3, 1, 3, 0, 2]);
    assert_eq!(tujuan, vec![3, 1, 2]);
    assert_eq!(
        JenisNotifikasi::dari_str_atau_system("review_reply"),
        JenisNotifikasi::ReviewReply
    );
}

#[test]
fn sukses_sosial_notifikasi_jenis_resmi() {
    let teks: Vec<&str> = JenisNotifikasi::SEMUA.iter().map(|j| j.as_str()).collect();
    assert_eq!(
        teks,
        vec![
            "course_welcome",
            "course_congrats",
            "announcement",
            "discussion_question",
            "discussion_reply",
            "review_reply",
            "system",
        ]
    );
    for jenis in JenisNotifikasi::SEMUA {
        assert_eq!(JenisNotifikasi::dari_str_atau_system(jenis.as_str()), jenis);
    }
}

#[test]
fn gagal_sosial_notifikasi_jenis_tak_dikenal_jadi_system() {
    assert_eq!(
        JenisNotifikasi::dari_str_atau_system("tidak_dikenal"),
        JenisNotifikasi::System
    );
    assert_eq!(JenisNotifikasi::dari_str_atau_system(""), JenisNotifikasi::System);
    assert_eq!(dedup_penerima(&[0, 0]), Vec::<u64>::new());
}

#[test]
fn sukses_sosial_notifikasi_target_balasan() {
    // Penulis thread + mentor, selain pelaku, tanpa ganda.
    assert_eq!(target_balasan_diskusi(9, 1, Some(2)), vec![1, 2]);
    assert_eq!(target_balasan_diskusi(1, 1, Some(2)), vec![2]);
    assert_eq!(target_balasan_diskusi(9, 2, Some(2)), vec![2]);
    assert_eq!(target_balasan_diskusi(9, 1, None), vec![1]);
    assert_eq!(target_balasan_diskusi(1, 1, Some(1)), Vec::<u64>::new());
}

#[test]
fn peringatan_sosial_notifikasi_tanpa_peringatan() {
    assert!(!jatuh_tempo_ping(24));
    assert!(jatuh_tempo_ping(25), "ping stream tiap 25 detik diam");
}
