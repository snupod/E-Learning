//! Paritas skema: skema baru dibandingkan dengan skema aplikasi lama. Skema baru tidak harus
//! identik, boleh lebih rapi, tetapi setiap perbedaan harus tercatat. Dengan begitu jaraknya
//! tetap terkendali dan setiap perbedaan disengaja.

use std::collections::BTreeSet;
use std::fs;
use std::io;
use std::path::Path;

/// Satu kolom beserta jenis datanya yang sudah diseragamkan, ditulis `nama:jenis`.
pub type Kolom = String;

/// Metode Blueprint yang menyebut kolom, tetapi tidak menambah kolom.
const BUKAN_KOLOM: [&str; 10] = [
    "primary",
    "unique",
    "index",
    "fullText",
    "foreign",
    "dropIndex",
    "dropUnique",
    "dropForeign",
    "dropPrimary",
    "after",
];

/// Kolom `tabel` menurut migrasi aplikasi lama di `akar` (folder `database/migrations`).
/// `None` bila tabelnya tidak dibuat di sana. Hanya metode `up()` yang dibaca.
pub fn kolom_lama(akar: &Path, tabel: &str) -> io::Result<Option<BTreeSet<Kolom>>> {
    let mut kolom = BTreeSet::new();
    let mut ditemukan = false;

    for berkas in fs::read_dir(akar)? {
        let isi = fs::read_to_string(berkas?.path())?;
        let (mut dalam_up, mut dalam_blok) = (false, false);

        for baris in isi.lines() {
            if baris.contains("function up(") {
                dalam_up = true;
            } else if baris.contains("function down(") {
                (dalam_up, dalam_blok) = (false, false);
            } else if let Some(dibuat) = tabel_schema(baris) {
                dalam_blok = dibuat == tabel;
                ditemukan |= dalam_blok;
            } else if dalam_blok && baris.trim_start().starts_with("});") {
                dalam_blok = false;
            }

            if dalam_up && dalam_blok {
                olah_baris(baris, &mut kolom);
            }
        }
    }
    Ok(ditemukan.then_some(kolom))
}

/// Nama tabel bila barisnya membuka blok `Schema::create` atau `Schema::table`.
fn tabel_schema(baris: &str) -> Option<&str> {
    let sisa = baris
        .split("Schema::create('")
        .nth(1)
        .or_else(|| baris.split("Schema::table('").nth(1))?;

    sisa.split('\'').next()
}

/// Jenis data yang seragam untuk kolom MariaDB, dari `data_type` dan `column_type` di
/// `information_schema.columns`.
pub fn jenis_mariadb(data_type: &str, column_type: &str) -> &'static str {
    match data_type {
        "varchar" | "char" => "teks",
        "tinytext" | "text" | "mediumtext" | "longtext" => "teks_panjang",
        "tinyint" if column_type.starts_with("tinyint(1") => "boolean",
        "tinyint" | "smallint" | "mediumint" | "int" | "bigint" => "integer",
        "date" => "date",
        "datetime" | "timestamp" => "timestamp",
        "time" => "time",
        "year" => "year",
        "enum" => "enum",
        "set" => "set",
        "decimal" | "numeric" => "decimal",
        "float" | "double" => "float",
        "binary" | "varbinary" | "blob" | "tinyblob" | "mediumblob" | "longblob" => "binary",
        _ => "lain",
    }
}

/// Perbedaan `lama` dan `baru` yang belum tercatat. `tercatat` berisi perubahan yang disengaja
/// untuk tabelnya sebagai `(kolom lama, kolom baru)`; `-` berarti kolomnya dihapus atau ditambah,
/// bukan diganti. Perubahan tercatat yang ternyata tidak terjadi juga dilaporkan.
pub fn selisih(lama: &BTreeSet<Kolom>, baru: &BTreeSet<Kolom>, tercatat: &[(&str, &str)]) -> Vec<String> {
    let (mut kurang, mut lebih, mut pesan) = (
        lama.difference(baru).collect::<Vec<_>>(),
        baru.difference(lama).collect::<Vec<_>>(),
        Vec::new(),
    );

    for (lama, baru) in tercatat {
        if *lama != "-" && !buang(&mut kurang, lama) {
            pesan.push(format!("perubahan tercatat `{lama}` tidak ada di skema lama"));
        }
        if *baru != "-" && !buang(&mut lebih, baru) {
            pesan.push(format!("perubahan tercatat `{baru}` tidak ada di skema baru"));
        }
    }

    pesan.extend(
        kurang
            .into_iter()
            .map(|k| format!("kolom `{k}` dihapus tanpa tercatat")),
    );
    pesan.extend(
        lebih
            .into_iter()
            .map(|k| format!("kolom `{k}` ditambah tanpa tercatat")),
    );
    pesan
}

/// Buang `kolom` dari `daftar`; kembalikan apakah ada yang terbuang.
fn buang(daftar: &mut Vec<&Kolom>, kolom: &str) -> bool {
    let sebelum = daftar.len();
    daftar.retain(|k| k.as_str() != kolom);

    sebelum != daftar.len()
}

/// Olah satu baris Blueprint: tambah, ganti nama, atau buang kolom sesuai metodenya.
fn olah_baris(baris: &str, kolom: &mut BTreeSet<Kolom>) {
    let Some((metode, argumen)) = baris.split("$table->").nth(1).and_then(|s| s.split_once('(')) else {
        return;
    };

    match metode {
        "id" => {
            kolom.insert("id:integer".to_owned());
        }
        "timestamps" => {
            kolom.insert("created_at:timestamp".to_owned());
            kolom.insert("updated_at:timestamp".to_owned());
        }
        "dropTimestamps" => {
            buang_kolom(kolom, "created_at");
            buang_kolom(kolom, "updated_at");
        }
        "dropColumn" => semua_nama(argumen).for_each(|nama| buang_kolom(kolom, nama)),
        "renameColumn" => ganti_nama(kolom, argumen),
        "morphs" | "nullableMorphs" | "uuidMorphs" | "nullableUuidMorphs" => {
            let jenis = if metode.starts_with("uuid") { "uuid" } else { "integer" };

            if let Some(nama) = semua_nama(argumen).next() {
                kolom.insert(format!("{nama}_type:teks"));
                kolom.insert(format!("{nama}_id:{jenis}"));
            }
        }
        m if BUKAN_KOLOM.contains(&m) => {}
        _ => {
            if let (Some(jenis), Some(nama)) = (jenis_blueprint(metode), semua_nama(argumen).next()) {
                kolom.insert(format!("{nama}:{jenis}"));
            }
        }
    }
}

/// Buang kolom bernama `nama` berapapun jenisnya.
fn buang_kolom(kolom: &mut BTreeSet<Kolom>, nama: &str) {
    let awalan = format!("{nama}:");
    kolom.retain(|k| !k.starts_with(&awalan));
}

/// Ganti nama kolom pertama pada `argumen` menjadi nama kolom kedua; jenisnya tetap.
fn ganti_nama(kolom: &mut BTreeSet<Kolom>, argumen: &str) {
    let mut nama = semua_nama(argumen);
    let (Some(lama), Some(baru)) = (nama.next(), nama.next()) else {
        return;
    };
    let awalan = format!("{lama}:");

    if let Some(yang_lama) = kolom.iter().find(|k| k.starts_with(&awalan)).cloned() {
        let jenis = yang_lama.split_once(':').map_or("", |(_, jenis)| jenis);

        kolom.remove(&yang_lama);
        kolom.insert(format!("{baru}:{jenis}"));
    }
}

/// Jenis data seragam untuk metode Blueprint yang menambah kolom.
fn jenis_blueprint(metode: &str) -> Option<&'static str> {
    Some(match metode {
        "id"
        | "bigIncrements"
        | "increments"
        | "mediumIncrements"
        | "smallIncrements"
        | "tinyIncrements"
        | "integer"
        | "bigInteger"
        | "mediumInteger"
        | "smallInteger"
        | "tinyInteger"
        | "unsignedBigInteger"
        | "unsignedInteger"
        | "unsignedMediumInteger"
        | "unsignedSmallInteger"
        | "unsignedTinyInteger"
        | "foreignId" => "integer",
        "foreignUuid" | "uuid" => "uuid",
        "string" | "char" | "rememberToken" | "ipAddress" | "macAddress" => "teks",
        "text" | "tinyText" | "mediumText" | "longText" | "json" | "jsonb" => "teks_panjang",
        "boolean" => "boolean",
        "date" => "date",
        "dateTime" | "dateTimeTz" | "timestamp" | "timestampTz" | "softDeletes" | "softDeletesTz" => "timestamp",
        "time" | "timeTz" => "time",
        "year" => "year",
        "enum" => "enum",
        "set" => "set",
        "decimal" | "unsignedDecimal" => "decimal",
        "float" | "double" => "float",
        "binary" => "binary",
        _ => return None,
    })
}

/// Semua nama yang dikutip pada `argumen`, dengan tanda kutip tunggal atau ganda.
fn semua_nama(argumen: &str) -> impl Iterator<Item = &str> {
    argumen.split(['\'', '"']).skip(1).step_by(2)
}
