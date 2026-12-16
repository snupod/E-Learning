use app::modules::pencarian::domain::{
    ANALYZER_PENCARIAN, FILTER_ANALISIS, INTERVAL_AWAL_MS, PROPERTI_INDEKS, definisi_indeks, interval_valid_ms,
    nama_indeks_versi,
};

#[test]
fn sukses_pencarian_reindex_nama_versi() {
    let nama = nama_indeks_versi("lms-courses", 1_700_000_000_123, "abcdef12");
    assert_eq!(nama, "lms-courses-v-1700000000123-abcdef12");
    // Bentuk ini yang dikenali pembersih indeks versi lama.
    assert!(nama.starts_with("lms-courses-v-"));
}

#[test]
fn sukses_pencarian_reindex_definisi_indeks() {
    let bawaan = definisi_indeks(None, None, None);
    assert_eq!(bawaan.shards, 1);
    assert_eq!(bawaan.replicas, 0);
    assert_eq!(bawaan.refresh_interval, "1s");

    let khusus = definisi_indeks(Some(3), Some(1), Some("5s"));
    assert_eq!(khusus.shards, 3);
    assert_eq!(khusus.replicas, 1);
    assert_eq!(khusus.refresh_interval, "5s");

    assert_eq!(interval_valid_ms(None), INTERVAL_AWAL_MS);
    assert_eq!(interval_valid_ms(Some(60_000)), 60_000);
    assert_eq!(interval_valid_ms(Some(500)), INTERVAL_AWAL_MS);
}

#[test]
fn sukses_pencarian_reindex_properti_indeks() {
    assert_eq!(PROPERTI_INDEKS.len(), 20);

    let judul = PROPERTI_INDEKS
        .iter()
        .find(|properti| properti.nama == "title")
        .expect("properti title ada");
    assert_eq!(judul.jenis, "text");
    assert_eq!(judul.analyzer, Some("indonesian"));
    assert_eq!(judul.search_analyzer, Some(ANALYZER_PENCARIAN));

    let thumbnail = PROPERTI_INDEKS
        .iter()
        .find(|properti| properti.nama == "thumbnailKey")
        .expect("properti thumbnailKey ada");
    assert_eq!(thumbnail.jenis, "keyword");
    assert_eq!(thumbnail.terindeks, Some(false));

    let dibuat = PROPERTI_INDEKS
        .iter()
        .find(|properti| properti.nama == "createdAt")
        .expect("properti createdAt ada");
    assert_eq!(dibuat.jenis, "date");

    assert_eq!(
        FILTER_ANALISIS,
        &["lowercase", "indonesian_stop", "indonesian_stemmer", "course_synonyms"]
    );
}

#[test]
fn peringatan_pencarian_reindex_tanpa_peringatan() {
    // Refresh kosong dianggap tidak dipasok (bawaan), bukan galat.
    let definisi = definisi_indeks(None, None, Some(""));
    assert_eq!(definisi.refresh_interval, "1s");
}
