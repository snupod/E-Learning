import { Link, router } from '@inertiajs/react';

import { Button } from '../../components/ui/button';
import { confirmDialog } from '../../components/ui/confirm-dialog';
import { DataTable } from '../../components/ui/data-table';
import { Stamp, statusTone } from '../../components/ui/stamp';
import { formatTanggal } from '../../lib/utils';
import type { ArticleSummary } from '../Public/Blog';

/** Port TabArticles Admin lama ke props Inertia. */

interface ArtikelProps {
    articles: ArticleSummary[];
    total: number;
}

export default function Artikel({ articles, total }: ArtikelProps) {
    return (
        <main className="mx-auto w-full max-w-7xl px-4 py-8 xl:px-6">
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

            <div className="mt-6">
                <DataTable
                    columns={[
                        {
                            key: 'judul',
                            header: 'Judul',
                            sortValue: (a) => a.title,
                            searchValue: (a) => `${a.title} ${a.slug}`,
                            render: (a) => (
                                <>
                                    <span className="block max-w-xs truncate font-semibold">{a.title}</span>
                                    <span className="block truncate font-mono text-[10px] text-[#556475]">
                                        /artikel/{a.slug}
                                    </span>
                                </>
                            ),
                        },
                        {
                            key: 'status',
                            header: 'Status',
                            sortValue: (a) => a.status,
                            render: (a) => (
                                <Stamp tone={statusTone(a.status)}>
                                    {a.status === 'published' ? 'Terbit' : 'Draf'}
                                </Stamp>
                            ),
                        },
                        {
                            key: 'diperbarui',
                            header: 'Diperbarui',
                            sortValue: (a) => a.updatedAt ?? '',
                            render: (a) => (
                                <span className="font-mono text-[11px] text-[#556475]">
                                    {a.updatedAt ? formatTanggal(a.updatedAt) : '—'}
                                </span>
                            ),
                        },
                        {
                            key: 'aksi',
                            header: 'Aksi',
                            headerClassName: 'text-right',
                            render: (a) => (
                                <div className="flex justify-end gap-2 whitespace-nowrap">
                                    <Link href={`/admin/artikel/${a.id}`}>
                                        <Button variant="outline" size="sm" className="text-xs">
                                            Edit
                                        </Button>
                                    </Link>
                                    <a
                                        href={
                                            a.status === 'published'
                                                ? `/artikel/${a.slug}`
                                                : `/artikel/${a.slug}?preview=1`
                                        }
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
                                            void confirmDialog({
                                                title: 'Hapus artikel?',
                                                message: `Hapus artikel "${a.title}"?`,
                                                confirmText: 'Hapus',
                                                danger: true,
                                            }).then((ok) => {
                                                if (ok)
                                                    router.delete(`/admin/artikel/${a.id}`, {
                                                        preserveScroll: true,
                                                    });
                                            });
                                        }}
                                    >
                                        Hapus
                                    </Button>
                                </div>
                            ),
                        },
                    ]}
                    rows={articles}
                    rowKey={(a) => String(a.id)}
                    minW="min-w-[760px]"
                    searchable
                    searchPlaceholder="Cari artikel…"
                    sortable
                    emptyMessage='Belum ada artikel. Klik "Tulis Artikel Baru" untuk mulai.'
                />
            </div>
        </main>
    );
}
