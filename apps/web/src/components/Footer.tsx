import { Link } from 'react-router';
import type { MouseEvent } from 'react';
import { AI_TOOLS_URL, ERM_URL, HELPDESK_URL } from '../lib/constants.js';
import { openWithSso } from '../lib/sso.js';
import { useAuthStore } from '../lib/auth-store.js';

const YEAR = new Date().getFullYear();

const COLUMNS: Array<{
  title: string;
  links: Array<{ label: string; to: string; external?: boolean }>;
}> = [
  {
    title: 'Produk & Layanan',
    links: [
      { label: 'Katalog Kursus', to: '/courses' },
      { label: 'Arjuna Insight AI', to: AI_TOOLS_URL, external: true },
      { label: 'Web RME', to: ERM_URL },
    ],
  },
  {
    title: 'Dukungan',
    links: [
      { label: 'Cek Validasi Sertifikat', to: '/verifikasi' },
      { label: 'Hubungi Kami', to: '/hubungi-kami' },
      // Aplikasi HelpDesk terpisah: buat tiket keluhan & pantau statusnya di sana.
      { label: 'Bantuan & Tiket (HelpDesk)', to: HELPDESK_URL, external: true },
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
  const user = useAuthStore((s) => s.user);

  /** Link ekosistem: bila sudah masuk, pindah dengan token SSO (satu tab). */
  const onExternalClick = async (e: MouseEvent<HTMLAnchorElement>, url: string) => {
    if (!user || url !== AI_TOOLS_URL) return;
    e.preventDefault();
    const ok = await openWithSso(url);
    if (!ok) window.open(url, '_blank', 'noopener');
  };

  return (
    <footer className="mt-2 bg-[var(--color-heading)] text-[#dbe2f0] dark:bg-[#0a101d]">
      <div className="grid gap-8 px-4 py-10 sm:grid-cols-2 sm:px-10 sm:py-14 lg:grid-cols-[1.3fr_1fr_1fr_1fr] lg:gap-10 lg:px-16 xl:px-20">
        <div>
          <div className="flex items-center gap-2.5">
            <img
              src="/logo.png"
              alt="Arjuna Insight"
              className="h-10 w-10 rounded-xl object-contain"
            />
            <span className="text-xl font-extrabold tracking-tight text-white">
              Arjuna <span className="text-[#8ea4ff]">Insight</span>
            </span>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#aab6cf]">
            Platform pembelajaran Arjuna Insight — materi video, kuis berbobot penilaian otomatis,
            dan sertifikat berkode unik yang dapat diverifikasi publik kapan pun.
          </p>
          <div className="mt-5 flex flex-wrap gap-2 font-mono text-[11px] text-[#8ea4ff]">
            <span className="rounded-full bg-white/5 px-2.5 py-1">Arjuna Insight</span>
            <span className="rounded-full bg-white/5 px-2.5 py-1">#SertifikatTerverifikasi</span>
          </div>
        </div>
        {COLUMNS.map((col) => (
          <div key={col.title}>
            <h4 className="mb-4 text-sm font-bold uppercase tracking-[0.12em] text-white">
              {col.title}
            </h4>
            <ul className="space-y-2.5">
              {col.links.map((l) => (
                <li key={l.label}>
                  {l.external ? (
                    <a
                      href={l.to}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => void onExternalClick(e, l.to)}
                      className="text-sm text-[#aab6cf] transition hover:text-white"
                    >
                      {l.label}
                    </a>
                  ) : (
                    <Link to={l.to} className="text-sm text-[#aab6cf] transition hover:text-white">
                      {l.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-[#8b98b5]">
        © {YEAR} Arjuna Insight · Dibangun untuk pembelajaran Indonesia
      </div>
    </footer>
  );
}
