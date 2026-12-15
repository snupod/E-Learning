import { sanitizeHtml } from '../lib/sanitize.js';
import { useQuery } from '@tanstack/react-query';
import { Header } from '../components/Header.js';
import { ChartCard } from '../components/ui/ChartCard.js';
import { getPage, type SitePageSlug } from '../lib/api.js';
import { cn } from '../lib/utils.js';

const TITLES: Record<SitePageSlug, string> = {
  privasi: 'Kebijakan Privasi',
  ketentuan: 'Syarat dan Ketentuan',
  'tentang-kami': 'Tentang Kami',
};

const DEFAULT_CONTENT: Record<SitePageSlug, string> = {
  privasi: `
    <h2>1. Informasi yang Kami Kumpulkan</h2>
    <p>Arjuna Insight mengumpulkan data identitas dasar akun, riwayat pendaftaran kursus, progres belajar, catatan pribadi, serta hasil evaluasi kuis dan tugas untuk menyelenggarakan layanan pembelajaran daring secara andal.</p>
    <h2>2. Perlindungan Data &amp; Larangan Data Pasien Nyata</h2>
    <p>Pengguna dilarang mengunggah informasi rekam medis pasien yang memuat identitas pribadi nyata ke forum diskusi, tugas, catatan belajar, maupun asisten AI.</p>
    <h2>3. Keamanan Sesi &amp; Kontak</h2>
    <p>Untuk pertanyaan terkait privasi atau pembaruan data akun, silakan hubungi tim kami melalui halaman <a href="/hubungi-kami">Hubungi Kami</a>.</p>
  `.trim(),
  ketentuan: `
    <h2>1. Ketentuan Umum Penggunaan</h2>
    <p>Dengan mendaftar dan menggunakan layanan Arjuna Insight, Anda menyetujui ketentuan penggunaan akun, integritas akademik dalam kuis dan penugasan, serta etika berkomunikasi di ruang diskusi.</p>
    <h2>2. Kelulusan &amp; Sertifikat</h2>
    <p>Sertifikat kelulusan diterbitkan setelah peserta menyelesaikan seluruh materi wajib, lulus evaluasi kuis, dan menyelesaikan tugas yang ditentukan mentor.</p>
  `.trim(),
  'tentang-kami': `
    <h2>Tentang Arjuna Insight</h2>
    <p>Arjuna Insight adalah platform pembelajaran terstruktur untuk profesional dan pengelola fasilitas kesehatan dalam memahami penerapan AI secara bertanggung jawab untuk peningkatan mutu dan tata kelola layanan kesehatan.</p>
  `.trim(),
};

export function SitePageView({ slug }: { slug: SitePageSlug }) {
  const page = useQuery({
    queryKey: ['site-page', slug],
    queryFn: () => getPage(slug),
    retry: false,
  });
  /* Hanya Tentang Kami yang full width; Privasi & Ketentuan tetap sempit agar nyaman dibaca. */
  const full = slug === 'tentang-kami';

  const resolvedTitle = page.data?.title?.trim() || TITLES[slug];
  const resolvedContent = page.data?.content?.trim() || DEFAULT_CONTENT[slug];

  return (
    <div className="min-h-screen">
      <Header />
      <main
        className={cn(
          'py-10',
          full ? 'w-full px-4 sm:px-6 md:px-8' : 'mx-auto max-w-4xl px-4 xl:px-6',
        )}
      >
        {page.isLoading ? (
          <div className="h-40 animate-pulse rounded-xl bg-[var(--bg-soft)]" />
        ) : (
          <ChartCard className="px-6 py-8 sm:px-8">
            <h1 className="text-3xl font-extrabold tracking-tight">{resolvedTitle}</h1>
            {page.data?.updatedAt && (
              <p className="mt-2 font-mono text-[11px] uppercase tracking-widest text-[var(--fg-soft)]">
                Diperbarui:{' '}
                {new Date(page.data.updatedAt).toLocaleDateString('id-ID', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </p>
            )}
            <div
              className="article-html mt-6"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(resolvedContent) || '' }}
            />
          </ChartCard>
        )}
      </main>
    </div>
  );
}
