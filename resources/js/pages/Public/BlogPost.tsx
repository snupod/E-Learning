import { Link } from '@inertiajs/react';
import DOMPurify from 'dompurify';

import { Panel } from '../../components/ui/panel';
import type { ArticleSummary } from './Blog';

/**
 * Port BlogPost.tsx lama ke props Inertia. Konten HTML artikel
 * disanitasi DOMPurify (allowlist tag/atribut aman umum) sebelum tampil.
 */
const KONFIG_SANITASI = {
    ALLOWED_TAGS: [
        'a',
        'b',
        'blockquote',
        'br',
        'code',
        'div',
        'em',
        'h1',
        'h2',
        'h3',
        'h4',
        'h5',
        'h6',
        'hr',
        'i',
        'img',
        'li',
        'ol',
        'p',
        'pre',
        's',
        'small',
        'span',
        'strong',
        'sub',
        'sup',
        'table',
        'tbody',
        'td',
        'th',
        'thead',
        'tr',
        'u',
        'ul',
    ],
    ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'colspan', 'rowspan'],
    ALLOW_DATA_ATTR: false,
};

interface BlogPostProps {
    article: ArticleSummary;
    preview?: boolean;
}

function tanggalPanjang(value: string | null): string {
    if (!value) return '';
    return new Date(value).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function BlogPost({ article, preview = false }: BlogPostProps) {
    return (
        <main className="mx-auto max-w-4xl px-4 py-10 xl:px-6">
            <Link
                href="/artikel"
                className="mb-4 inline-block font-mono text-[11px] tracking-[0.14em] text-[#556475] uppercase transition hover:text-[#2f57ef]"
            >
                ← Semua artikel
            </Link>
            {preview && (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#e6e3f1] bg-[#ebeffa] px-4 py-3 font-mono text-[11px] font-bold tracking-widest text-[#2f57ef] uppercase">
                    <span>Pratinjau · Status: {article.status === 'published' ? 'Terbit' : 'Draf'}</span>
                    <Link href={`/admin/artikel/${article.id}`} className="hover:underline">
                        ← Kembali ke editor
                    </Link>
                </div>
            )}
            <Panel className="overflow-hidden">
                {article.coverUrl && (
                    <img src={article.coverUrl} alt={article.title} className="aspect-[21/9] w-full object-cover" />
                )}
                <div className="px-6 py-8 sm:px-8">
                    <p className="font-mono text-[10px] tracking-widest text-[#556475] uppercase">
                        {article.publishedAt
                            ? tanggalPanjang(article.publishedAt)
                            : preview
                              ? 'Belum dipublikasikan'
                              : ''}
                    </p>
                    <h1 className="mt-2 text-3xl font-extrabold tracking-tight">{article.title}</h1>
                    {article.excerpt && (
                        <p className="mt-3 text-base leading-relaxed text-[#556475]">{article.excerpt}</p>
                    )}
                    <div
                        className="article-html mt-6"
                        dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(article.content || '', KONFIG_SANITASI) }}
                    />
                </div>
            </Panel>
        </main>
    );
}
