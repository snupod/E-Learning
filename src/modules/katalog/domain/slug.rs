//! Slugify dan dedup slug. Meniru perilaku lama: huruf kecil, aksen dibuang,
//! runtutan non-alfanumerik menjadi satu tanda hubung, maksimal 90 karakter.

/// Huruf Latin beraksen menjadi huruf dasar (pengganti normalisasi NFKD lama).
fn huruf_dasar(c: char) -> Option<&'static str> {
    Some(match c {
        'à' | 'á' | 'â' | 'ã' | 'ä' | 'å' | 'ā' | 'ă' | 'ą' => "a",
        'æ' => "ae",
        'ç' | 'ć' | 'ĉ' | 'ċ' | 'č' => "c",
        'ď' | 'đ' => "d",
        'è' | 'é' | 'ê' | 'ë' | 'ē' | 'ĕ' | 'ė' | 'ę' | 'ě' => "e",
        'ĝ' | 'ğ' | 'ġ' | 'ģ' => "g",
        'ĥ' | 'ħ' => "h",
        'ì' | 'í' | 'î' | 'ï' | 'ĩ' | 'ī' | 'ĭ' | 'į' | 'ı' => "i",
        'ĵ' => "j",
        'ķ' => "k",
        'ł' => "l",
        'ñ' | 'ń' | 'ņ' | 'ň' => "n",
        'ò' | 'ó' | 'ô' | 'õ' | 'ö' | 'ø' | 'ō' | 'ŏ' | 'ő' => "o",
        'œ' => "oe",
        'ŕ' | 'ŗ' | 'ř' => "r",
        'ś' | 'ŝ' | 'ş' | 'š' => "s",
        'ß' => "ss",
        'ţ' | 'ť' | 'ŧ' => "t",
        'ù' | 'ú' | 'û' | 'ü' | 'ũ' | 'ū' | 'ŭ' | 'ů' | 'ű' | 'ų' => "u",
        'ý' | 'ÿ' | 'ŷ' => "y",
        'ź' | 'ż' | 'ž' => "z",
        _ => return None,
    })
}

pub fn slugify(teks: &str) -> String {
    let mut hasil = String::new();
    let mut pemisah = false;
    for c in teks.chars() {
        for huruf in c.to_lowercase() {
            if huruf.is_ascii_alphanumeric() {
                if pemisah && !hasil.is_empty() {
                    hasil.push('-');
                }
                pemisah = false;
                hasil.push(huruf);
            } else if let Some(dasar) = huruf_dasar(huruf) {
                if pemisah && !hasil.is_empty() {
                    hasil.push('-');
                }
                pemisah = false;
                hasil.push_str(dasar);
            } else {
                pemisah = true;
            }
        }
    }
    let potong: String = hasil.chars().take(90).collect();
    potong.trim_end_matches('-').to_owned()
}

/// Kandidat ke-`n` (1 = basis, 2 = basis-2, dst).
pub fn kandidat_slug(basis: &str, n: u32) -> String {
    if n <= 1 {
        basis.to_owned()
    } else {
        format!("{basis}-{n}")
    }
}

/// Slug pertama yang belum terpakai dari basis, berurutan numerik.
pub fn slug_unik<F: Fn(&str) -> bool>(basis: &str, terpakai: F) -> String {
    let mut n = 1u32;
    loop {
        let kandidat = kandidat_slug(basis, n);
        if !terpakai(&kandidat) {
            return kandidat;
        }
        n += 1;
    }
}
