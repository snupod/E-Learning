import { Link } from '@inertiajs/react';

/**
 * Port Footer.tsx lama: hanya rute Inertia internal yang dipertahankan.
 * Tautan ekosistem eksternal (AI Tools, Web RME, HelpDesk) belum punya URL
 * di aplikasi ini sehingga tidak ditampilkan.
 */
const COLUMNS: Array<{
    title: string;
    links: Array<{ label: string; to: string }>;
}> = [
    {
        title: 'Produk & Layanan',
        links: [
            { label: 'Katalog Kursus', to: '/courses' },
            { label: 'Bootcamp', to: '/bootcamp' },
        ],
    },
    {
        title: 'Dukungan',
        links: [
            { label: 'Cek Validasi Sertifikat', to: '/verifikasi-sertifikat' },
            { label: 'Hubungi Kami', to: '/hubungi-kami' },
        ],
    },
    {
        title: 'Lainnya',
        links: [
            { label: 'Privasi', to: '/privasi' },
            { label: 'Ketentuan', to: '/ketentuan' },
            { label: 'Tentang Kami', to: '/tentang-kami' },
        ],
    },
];

export function Footer() {
    const year = new Date().getFullYear();

    return (
        <footer className="mt-2 bg-[#192335] text-[#dbe2f0]">
            <div className="grid gap-8 px-4 py-10 sm:grid-cols-2 sm:px-10 sm:py-14 lg:grid-cols-[1.3fr_1fr_1fr_1fr] lg:gap-10 lg:px-16 xl:px-20">
                <div>
                    <div className="flex items-center gap-2.5">
                        <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 font-mono text-sm font-bold text-white">
                            AI
                        </span>
                        <span className="text-xl font-extrabold tracking-tight text-white">
                            Arjuna <span className="text-[#8ea4ff]">Insight</span>
                        </span>
                    </div>
                    <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#aab6cf]">
                        Platform pembelajaran Arjuna Insight — materi video, kuis berbobot penilaian otomatis, dan
                        sertifikat berkode unik yang dapat diverifikasi publik kapan pun.
                    </p>
                    <div className="mt-5 flex flex-wrap gap-2 font-mono text-[11px] text-[#8ea4ff]">
                        <span className="rounded-full bg-white/5 px-2.5 py-1">Arjuna Insight</span>
                        <span className="rounded-full bg-white/5 px-2.5 py-1">#SertifikatTerverifikasi</span>
                    </div>
                </div>
                {COLUMNS.map((col) => (
                    <div key={col.title}>
                        <h4 className="mb-4 text-sm font-bold tracking-[0.12em] text-white uppercase">{col.title}</h4>
                        <ul className="space-y-2.5">
                            {col.links.map((l) => (
                                <li key={l.label}>
                                    <Link href={l.to} className="text-sm text-[#aab6cf] transition hover:text-white">
                                        {l.label}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </div>
            <div className="border-t border-white/10 py-5 text-center text-xs text-[#8b98b5]">
                © {year} Arjuna Insight · Dibangun untuk pembelajaran Indonesia
            </div>
        </footer>
    );
}
