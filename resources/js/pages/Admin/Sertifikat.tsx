import { Link } from '@inertiajs/react';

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

            <div className="mt-6 overflow-x-auto rounded-[12px] border border-[#e6e3f1] bg-white shadow-sm">
                <table className="w-full min-w-[900px] text-sm">
                    <thead>
                        <tr className="border-b border-[#e6e3f1] text-left font-mono text-[10px] tracking-[0.14em] text-[#556475] uppercase">
                            <th className="px-4 py-3">Kode</th>
                            <th className="px-4 py-3">Pemilik</th>
                            <th className="px-4 py-3">Kursus</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3">Terbit</th>
                            <th className="px-4 py-3">Platform</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e6e3f1]">
                        {items.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="px-4 py-10 text-center text-[#556475]">
                                    Belum ada sertifikat.
                                </td>
                            </tr>
                        ) : (
                            items.map((s) => (
                                <tr key={s.id}>
                                    <td className="px-4 py-3 font-mono text-xs font-bold text-[#2f57ef]">{s.code}</td>
                                    <td className="px-4 py-3">
                                        <span className="block font-semibold">{s.holder_name ?? `#${s.user_id}`}</span>
                                        {s.holder_email && (
                                            <span className="block font-mono text-[10px] text-[#556475]">
                                                {s.holder_email}
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3">{s.course_title ?? `Kursus #${s.course_id}`}</td>
                                    <td className="px-4 py-3">
                                        <span className="inline-flex rounded-full bg-[#ebeffa] px-2.5 py-1 text-[11px] font-semibold text-[#2f57ef]">
                                            {s.status}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3 font-mono text-xs">{formatTanggal(s.issued_at)}</td>
                                    <td className="px-4 py-3 text-xs">{s.platform}</td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            <nav aria-label="Paginasi sertifikat" className="mt-4 flex items-center justify-end gap-2 text-sm">
                {page > 1 && (
                    <Link
                        href={`/admin/sertifikat?page=${page - 1}`}
                        className="rounded-lg border border-[#d4dced] px-3 py-1.5 font-semibold hover:border-[#2f57ef]"
                    >
                        Sebelumnya
                    </Link>
                )}
                <span className="font-mono text-xs text-[#556475]">
                    {page} / {pages}
                </span>
                {page < pages && (
                    <Link
                        href={`/admin/sertifikat?page=${page + 1}`}
                        className="rounded-lg border border-[#d4dced] px-3 py-1.5 font-semibold hover:border-[#2f57ef]"
                    >
                        Berikutnya
                    </Link>
                )}
            </nav>
        </main>
    );
}
