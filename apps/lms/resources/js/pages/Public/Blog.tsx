import { Link } from '@inertiajs/react';

/** Port Blog.tsx lama ke props Inertia (`articles` dari handler katalog). */

export interface ArticleSummary {
    id: number;
    title: string;
    slug: string;
    excerpt: string;
    content: string;
    coverUrl: string | null;
    status: string;
    publishedAt: string | null;
    createdAt: string;
    updatedAt: string;
}

interface BlogProps {
    articles: ArticleSummary[];
    total: number;
}

function tanggalPanjang(value: string | null): string {
    if (!value) return '';
    return new Date(value).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function Blog({ articles }: BlogProps) {
    return (
        <main className="mx-auto max-w-7xl px-4 py-10 xl:px-6">
            <div className="mb-8">
                <p className="font-mono text-[11px] font-bold tracking-[0.2em] text-[#2f57ef] uppercase">Artikel</p>
                <h1 className="mt-2 text-3xl font-extrabold tracking-tight md:text-4xl">Artikel &amp; Blog</h1>
                <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#556475]">
                    Baca artikel, wawasan, dan pembaruan terbaru seputar pembelajaran dan pengembangan kompetensi.
                </p>
            </div>

            {articles.length === 0 ? (
                <div className="rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-12 text-center shadow-sm">
                    <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-xl bg-[#eef2ff] text-2xl">
                        📝
                    </div>
                    <p className="text-lg font-extrabold">Belum ada artikel</p>
                    <p className="mt-1.5 text-sm text-[#556475]">
                        Artikel dan tulisan blog akan segera hadir di sini. Nantikan pembaruan dari tim Arjuna Insight.
                    </p>
                </div>
            ) : (
                <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                    {articles.map((a) => (
                        <Link key={a.id} href={`/artikel/${a.slug}`} className="group">
                            <article className="h-full overflow-hidden rounded-[12px] border border-[#e6e3f1] bg-white shadow-sm transition group-hover:-translate-y-1 hover:shadow-md">
                                {a.coverUrl ? (
                                    <img src={a.coverUrl} alt={a.title} className="aspect-[16/9] w-full object-cover" />
                                ) : (
                                    <div className="aspect-[16/9] w-full bg-gradient-to-r from-[#2443c8] to-[#7c2e9d] opacity-80" />
                                )}
                                <div className="p-5">
                                    <p className="font-mono text-[10px] tracking-widest text-[#556475] uppercase">
                                        {tanggalPanjang(a.publishedAt)}
                                    </p>
                                    <h2 className="mt-2 text-lg leading-snug font-extrabold transition group-hover:text-[#2f57ef]">
                                        {a.title}
                                    </h2>
                                    {a.excerpt && (
                                        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[#556475]">
                                            {a.excerpt}
                                        </p>
                                    )}
                                    <span className="mt-4 inline-block text-sm font-semibold text-[#2f57ef]">
                                        Baca selengkapnya →
                                    </span>
                                </div>
                            </article>
                        </Link>
                    ))}
                </div>
            )}
        </main>
    );
}
