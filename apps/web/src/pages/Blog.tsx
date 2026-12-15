import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Header } from '../components/Header.js';
import { ChartCard } from '../components/ui/ChartCard.js';
import { listArticles } from '../lib/api.js';

export function Blog() {
  const q = useQuery({ queryKey: ['articles'], queryFn: () => listArticles(1, 20) });

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-7xl px-4 py-10 xl:px-6">
        <div className="mb-8">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
            Artikel
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight md:text-4xl">
            Artikel & Blog
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[var(--fg-soft)]">
            Baca artikel, wawasan, dan pembaruan terbaru seputar pembelajaran dan pengembangan
            kompetensi.
          </p>
        </div>

        {q.isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-48 animate-pulse rounded-xl bg-[var(--bg-soft)]" />
            ))}
          </div>
        ) : (q.data?.items.length ?? 0) === 0 ? (
          <ChartCard className="px-6 py-12 text-center">
            <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-xl bg-[var(--chip)] text-2xl">
              📝
            </div>
            <p className="text-lg font-extrabold">Belum ada artikel</p>
            <p className="mt-1.5 text-sm text-[var(--fg-soft)]">
              Artikel dan tulisan blog akan segera hadir di sini. Nantikan pembaruan dari tim Arjuna
              Insight.
            </p>
          </ChartCard>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {q.data!.items.map((a) => (
              <Link key={a.id} to={`/artikel/${a.slug}`} className="group">
                <article className="h-full overflow-hidden rounded-[12px] border border-[var(--line)] bg-[var(--card)] shadow-[var(--shadow-card)] transition hover:-translate-y-1 hover:shadow-[var(--shadow-lift)]">
                  {a.coverUrl ? (
                    <img
                      src={a.coverUrl}
                      alt={a.title}
                      className="aspect-[16/9] w-full object-cover"
                    />
                  ) : (
                    <div className="aspect-[16/9] w-full bg-[image:var(--grad)] opacity-80" />
                  )}
                  <div className="p-5">
                    <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--fg-soft)]">
                      {a.publishedAt
                        ? new Date(a.publishedAt).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric',
                          })
                        : ''}
                    </p>
                    <h2 className="mt-2 text-lg font-extrabold leading-snug transition group-hover:text-[var(--accent)]">
                      {a.title}
                    </h2>
                    {a.excerpt && (
                      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[var(--fg-soft)]">
                        {a.excerpt}
                      </p>
                    )}
                    <span className="mt-4 inline-block text-sm font-semibold text-[var(--accent)]">
                      Baca selengkapnya →
                    </span>
                  </div>
                </article>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
