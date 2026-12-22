import { router } from '@inertiajs/react';

import { DataTable } from '../../components/ui/data-table';
import { Stamp, statusTone } from '../../components/ui/stamp';
import { formatTanggal } from '../../lib/utils';
import { AdminNav } from './KursusModerasi';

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
        <main className="mx-auto w-full max-w-7xl px-4 py-8 xl:px-6">
            <AdminNav active="sertifikat" />
            <h1 className="text-2xl font-extrabold tracking-tight text-[#192335]">Sertifikat</h1>
            <p className="mt-1 text-sm text-[#556475]">{total} sertifikat terbit.</p>

            <div className="mt-6">
                <DataTable
                    columns={[
                        {
                            key: 'kode',
                            header: 'Kode',
                            render: (s) => <span className="font-mono text-xs font-bold text-[#2f57ef]">{s.code}</span>,
                        },
                        {
                            key: 'pemilik',
                            header: 'Pemilik',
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
                            render: (s) => s.course_title ?? `Kursus #${s.course_id}`,
                        },
                        {
                            key: 'status',
                            header: 'Status',
                            render: (s) => <Stamp tone={statusTone(s.status)}>{s.status}</Stamp>,
                        },
                        {
                            key: 'terbit',
                            header: 'Terbit',
                            render: (s) => <span className="font-mono text-xs">{formatTanggal(s.issued_at)}</span>,
                        },
                        {
                            key: 'platform',
                            header: 'Platform',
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
