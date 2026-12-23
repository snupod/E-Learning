import { router } from '@inertiajs/react';

import { DataTable } from '../../components/ui/data-table';
import { Stamp, statusTone } from '../../components/ui/stamp';
import { formatTanggal } from '../../lib/utils';

/**
 * Port TabCertificates Admin lama: daftar semua sertifikat terbit beserta
 * pemiliknya, dengan paginasi server (`GET /admin/sertifikat?page=`).
 */

interface SertifikatAdmin {
    id: number;
    code: string;
    user_id: number;
    course_id: number;
    mentor_id: number;
    pdf_key: string | null;
    status: string;
    issued_at: string;
    platform: string;
    course_title: string | null;
    holder_name: string | null;
    holder_email: string | null;
}

interface Props {
    daftar: { items: SertifikatAdmin[]; total: number; page: number; limit: number };
}

export default function Sertifikat({ daftar }: Props) {
    const { items, total, page, limit } = daftar;
    const pages = Math.max(1, Math.ceil(total / limit));

    return (
        <main className="w-full px-4 py-8 xl:px-6">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#192335]">Sertifikat</h1>
            <p className="mt-1 text-sm text-[#556475]">{total} sertifikat terbit.</p>

            <div className="mt-6">
                <DataTable
                    title="Daftar Sertifikat"
                    headerExtra={`${total} sertifikat`}
                    sortable
                    columns={[
                        {
                            key: 'kode',
                            header: 'Kode',
                            sortValue: (s) => s.code,
                            render: (s) => <span className="font-mono text-xs font-bold text-[#2f57ef]">{s.code}</span>,
                        },
                        {
                            key: 'pemilik',
                            header: 'Pemilik',
                            sortValue: (s) => s.holder_name ?? '',
                            render: (s) => (
                                <>
                                    <span className="block font-semibold">{s.holder_name ?? `#${s.user_id}`}</span>
                                    {s.holder_email && (
                                        <span className="block font-mono text-[10px] text-[#556475]">
                                            {s.holder_email}
                                        </span>
                                    )}
                                </>
                            ),
                        },
                        {
                            key: 'kursus',
                            header: 'Kursus',
                            sortValue: (s) => s.course_title ?? '',
                            render: (s) => s.course_title ?? `Kursus #${s.course_id}`,
                        },
                        {
                            key: 'status',
                            header: 'Status',
                            sortValue: (s) => s.status,
                            render: (s) => <Stamp tone={statusTone(s.status)}>{s.status}</Stamp>,
                        },
                        {
                            key: 'terbit',
                            header: 'Terbit',
                            sortValue: (s) => s.issued_at,
                            render: (s) => <span className="font-mono text-xs">{formatTanggal(s.issued_at)}</span>,
                        },
                        {
                            key: 'platform',
                            header: 'Platform',
                            sortValue: (s) => s.platform,
                            render: (s) => <span className="text-xs">{s.platform}</span>,
                        },
                    ]}
                    rows={items}
                    rowKey={(s) => String(s.id)}
                    minW="min-w-[900px]"
                    emptyMessage="Belum ada sertifikat."
                    serverPagination={{
                        page,
                        totalPages: pages,
                        totalRows: total,
                        pageSize: limit,
                        onPageChange: (p) =>
                            router.get('/admin/sertifikat', p > 1 ? { page: p } : {}, {
                                preserveScroll: true,
                                preserveState: true,
                            }),
                    }}
                />
            </div>
        </main>
    );
}
