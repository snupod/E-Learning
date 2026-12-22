/**
 * Port `VideoWatch` dari apps/web lama: lacak pemutaran normal berurutan;
 * lompatan waktu (seek) tidak pernah menaikkan checkpoint.
 *
 * Checkpoint hanya boleh maju sebesar waktu nyata yang benar-benar berjalan
 * selama pemutaran (`advancing`), dengan toleransi 0.4 detik untuk jitter
 * `timeupdate`. Pemeriksaan otoritatif tetap di server (anti-cheat posisi
 * video); kelas ini hanya menjaga pemutar klien tidak mengirim lompatan.
 */
export class VideoWatch {
    position = 0;
    private checkedAt = performance.now();

    /** Dipanggil saat pemutaran mulai/berlanjut: jam checkpoint ikut berjalan. */
    playing() {
        this.checkedAt = performance.now();
    }

    /** Terima posisi baru bila wajar; kembalikan false bila posisi melompat. */
    update(position: number, advancing: boolean): boolean {
        const now = performance.now();
        const elapsed = Math.max(0, (now - this.checkedAt) / 1000);
        this.checkedAt = now;
        if (
            !Number.isFinite(position) ||
            position < this.position - 0.4 ||
            position > this.position + (advancing ? elapsed : 0) + 0.4
        ) {
            return false;
        }
        this.position = position;
        return true;
    }

    finished(duration: number) {
        return Number.isFinite(duration) && duration > 0 && this.position >= duration - 0.4;
    }
}

/**
 * Antrean penyimpanan posisi tonton: throttle 10 detik (kecuali klaim selesai),
 * permintaan diserialkan agar posisi tidak datang tidak berurutan, dan galat
 * jaringan diabaikan (posisi berikutnya menyusul). Pengiriman tetap ke endpoint
 * posisi yang sama; server yang memutuskan boleh/tidaknya posisi itu.
 */
export class PenyimpanPosisi {
    private posisi = -1;
    private antrean: Promise<unknown> = Promise.resolve();

    constructor(private readonly kirim: (posisi: number, durasi: number, selesai: boolean) => Promise<unknown>) {}

    /** Setel checkpoint awal (mis. posisi tonton tersimpan) atau -1 untuk mulai baru. */
    reset(posisi = -1) {
        this.posisi = posisi;
    }

    simpan(posisiDetik: number, durasiDetik: number, selesai = false) {
        const posisi = selesai ? Math.ceil(posisiDetik) : Math.floor(posisiDetik);
        if (!selesai && posisi === this.posisi) return;
        if (!selesai && posisi > 0 && posisi - this.posisi < 10) return;
        this.posisi = posisi;
        this.antrean = this.antrean
            .catch(() => undefined)
            .then(() => this.kirim(posisi, Math.floor(durasiDetik || 0), selesai))
            .catch(() => undefined);
    }
}
