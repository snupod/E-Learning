import { Link, router } from '@inertiajs/react';

import { Button } from '../../components/ui/button';
import { formatTanggal } from '../../lib/utils';
import type { ArticleSummary } from '../Public/Blog';
import { AdminNav } from './KursusModerasi';

/** Port TabArticles Admin lama ke props Inertia. */

interface ArtikelProps {
    articles: ArticleSummary[];
    total: number;
}

export default function Artikel({ articles, total }: ArtikelProps) {
    return (
        <main className="mx-auto w-full max-w-7xl px-4 py-8 xl:px-6">
            <AdminNav active="artikel" />
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-extrabold tracking-tight">Daftar Artikel</h1>
                    <p className="mt-1 font-mono text-[11px] tracking-widest text-[#556475] uppercase">
                        {total} artikel
                    </p>
                </div>
                <Link href="/admin/artikel/baru">
                    <Button className="text-xs">+ Tulis Artikel Baru</Button>
                </Link>
            </div>

            <div className="mt-6 overflow-x-auto rounded-[12px] border border-[#e6e3f1] bg-white shadow-sm">
                <table className="w-full min-w-[760px] text-sm">
                    <thead>
                        <tr className="border-b border-[#e6e3f1] text-left font-mono text-[10px] tracking-[0.14em] text-[#556475] uppercase">
                            <th className="px-4 py-3">Judul</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3">Diperbarui</th>
                            <th className="px-4 py-3 text-right">Aksi</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e6e3f1]">
                        {articles.length === 0 ? (
                            <tr>
                                <td colSpan={4} className="px-4 py-10 text-center text-[#556475]">
                                    Belum ada artikel. Klik &quot;Tulis Artikel Baru&quot; untuk mulai.
                                </td>
                            </tr>
                        ) : (
                            articles.map((a) => (
                                <tr key={a.id}>
                                    <td className="px-4 py-3">
                                        <span className="block max-w-xs truncate font-semibold">{a.title}</span>
                                        <span className="block truncate font-mono text-[10px] text-[#556475]">
                                            /artikel/{a.slug}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3">
                                        <span
                                            className={
                                                a.status === 'published'
                                                    ? 'inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-600'
                                                    : 'inline-flex rounded-full bg-[#ebeffa] px-2.5 py-1 text-[11px] font-semibold text-[#556475]'
                                            }
                                        >
                                            {a.status === 'published' ? 'Terbit' : 'Draf'}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3 font-mono text-[11px] text-[#556475]">
                                        {a.updatedAt ? formatTanggal(a.updatedAt) : '—'}
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="flex justify-end gap-2 whitespace-nowrap">
                                            <Link href={`/admin/artikel/${a.id}`}>
                                                <Button variant="outline" size="sm" className="text-xs">
                                                    Edit
                                                </Button>
                                            </Link>
                                            <a
                                                href={`/artikel/${a.slug}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex h-9 items-center rounded-lg border border-[#d4dced] px-3 text-xs font-semibold hover:border-[#2f57ef] hover:text-[#2f57ef]"
                                            >
                                                {a.status === 'published' ? 'Lihat' : 'Pratinjau'}
                                            </a>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="text-xs text-rose-600"
                                                onClick={() => {
                                                    if (window.confirm(`Hapus artikel "${a.title}"?`)) {
                                                        router.delete(`/admin/artikel/${a.id}`, {
                                                            preserveScroll: true,
                                                        });
                                                    }
                                                }}
                                            >
                                                Hapus
                                            </Button>
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
        </main>
    );
}
