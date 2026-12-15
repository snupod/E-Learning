import { sanitizeHtml } from '../lib/sanitize.js';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router';
import { Header } from '../components/Header.js';
import { ChartCard } from '../components/ui/ChartCard.js';
import { adminGetArticleBySlug, getArticle } from '../lib/api.js';
import { useAuthStore } from '../lib/auth-store.js';

export function BlogPost() {
  const { slug } = useParams();
  const [sp] = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const preview = sp.get('preview') === '1' && user?.role === 'admin';

  const q = useQuery({
    queryKey: ['article', slug, preview ? 'preview' : 'public'],
    queryFn: () => (preview ? adminGetArticleBySlug(slug!) : getArticle(slug!)),
    enabled: !!slug,
    retry: false,
  });

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-4xl px-4 py-10 xl:px-6">
        <Link
          to="/artikel"
          className="mb-4 inline-block font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--fg-soft)] transition hover:text-[var(--accent)]"
        >
          ← Semua artikel
        </Link>
        {q.isLoading ? (
          <div className="h-40 animate-pulse rounded-xl bg-[var(--bg-soft)]" />
        ) : q.isError || !q.data ? (
          <ChartCard className="px-6 py-10 text-center">
            <p className="text-lg font-extrabold">Artikel tidak ditemukan</p>
            <p className="mt-2 text-sm text-[var(--fg-soft)]">
              Artikel yang Anda cari tidak tersedia atau belum dipublikasikan.
            </p>
          </ChartCard>
        ) : (
          <ChartCard className="overflow-hidden">
            {preview && (
              <div className="border-b border-[var(--line)] bg-[var(--bg-soft)] px-6 py-3 font-mono text-[11px] font-bold uppercase tracking-widest text-[var(--accent)]">
                Mode Pratinjau · Status: {q.data.status === 'published' ? 'Published' : 'Draft'}
              </div>
            )}
            {q.data.coverUrl && (
              <img
                src={q.data.coverUrl}
                alt={q.data.title}
                className="aspect-[21/9] w-full object-cover"
              />
            )}
            <div className="px-6 py-8 sm:px-8">
              <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--fg-soft)]">
                {q.data.publishedAt
                  ? new Date(q.data.publishedAt).toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })
                  : preview
                    ? 'Belum dipublikasikan'
                    : ''}
              </p>
              <h1 className="mt-2 text-3xl font-extrabold tracking-tight">{q.data.title}</h1>
              {q.data.excerpt && (
                <p className="mt-3 text-base leading-relaxed text-[var(--fg-soft)]">
                  {q.data.excerpt}
                </p>
              )}
              <div
                className="article-html mt-6"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(q.data.content) || '' }}
              />
            </div>
          </ChartCard>
        )}
      </main>
    </div>
  );
}
