//! Pembantu CSV untuk ekspor pendapatan mentor.

/// Escape satu sel CSV: selalu dikutip, tanda kutip digandakan (paritas lama).
pub fn escape_csv(nilai: &str) -> String {
    format!("\"{}\"", nilai.replace('"', "\"\""))
}

/// Satu baris CSV dari sel-selnya.
pub fn baris_csv(sel: &[String]) -> String {
    sel.iter().map(|s| escape_csv(s)).collect::<Vec<_>>().join(",")
}
