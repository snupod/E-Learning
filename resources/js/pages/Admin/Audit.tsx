import type { FormEvent } from 'react';
import { Link, router, useForm } from '@inertiajs/react';

import { Button } from '../../components/ui/button';
import { Input, Label } from '../../components/ui/input';
import { AdminNav } from './KursusModerasi';

interface AuditItem {
    id: number;
    actor_id: number | null;
    actor_role: string;
    action: string;
    target_type: string | null;
    target_id: string | null;
    meta: unknown;
    created_at: string;
}

interface AuditProps {
    audit: { items: AuditItem[]; total: number; page: number; limit: number };
    filters: { action: string | null; target_type: string | null };
}

function queryString(page: number, filters: AuditProps['filters']): string {
    const params = new URLSearchParams();
    if (filters.action) params.set('action', filters.action);
    if (filters.target_type) params.set('target_type', filters.target_type);
    if (page > 1) params.set('page', String(page));
    const qs = params.toString();
    return qs ? `?${qs}` : '';
}

/** Port TabAudit lama (Admin.tsx) dengan filter server (aksi & tipe target). */
export default function Audit({ audit, filters }: AuditProps) {
    const filter = useForm({ action: filters.action ?? '', target_type: filters.target_type ?? '' });

    const submitFilter = (event: FormEvent) => {
        event.preventDefault();
        router.get(
            '/admin/audit-logs',
            {
                action: filter.data.action || undefined,
                target_type: filter.data.target_type || undefined,
            },
            { preserveScroll: true },
        );
    };

    const { items, total, page, limit } = audit;
    const pages = Math.max(1, Math.ceil(total / limit));

    return (
        <div className="mx-auto w-full max-w-6xl px-4 py-10">
            <AdminNav active="audit" />
            <h1 className="text-3xl font-extrabold tracking-tight">Log Aktivitas (Audit)</h1>
            <p className="mt-2 text-sm text-[#556475]">{total} entri tercatat.</p>

            <section className="mt-6 overflow-x-auto rounded-2xl border border-[#e6e3f1] bg-white shadow-[0_10px_30px_-18px_rgba(25,35,53,0.25)]">
                <form
                    onSubmit={submitFilter}
                    className="flex flex-wrap items-end gap-3 border-b border-[#e6e3f1] px-6 py-4"
                >
                    <div className="min-w-44 flex-1">
                        <Label htmlFor="filter-aksi">Aksi</Label>
                        <Input
                            id="filter-aksi"
                            value={filter.data.action}
                            onChange={(event) => filter.setData('action', event.target.value)}
                            placeholder="cth. page.upsert"
                        />
                    </div>
                    <div className="min-w-44 flex-1">
                        <Label htmlFor="filter-target">Tipe target</Label>
                        <Input
                            id="filter-target"
                            value={filter.data.target_type}
                            onChange={(event) => filter.setData('target_type', event.target.value)}
                            placeholder="cth. page"
                        />
                    </div>
                    <Button type="submit" variant="outline">
                        Terapkan
                    </Button>
                </form>

                <table className="w-full min-w-[900px] text-left text-sm">
                    <thead>
                        <tr className="border-b border-[#e6e3f1] text-xs tracking-wide text-[#556475] uppercase">
                            <th className="px-6 py-3 font-bold">Waktu</th>
                            <th className="px-6 py-3 font-bold">Aktor</th>
                            <th className="px-6 py-3 font-bold">Aksi</th>
                            <th className="px-6 py-3 font-bold">Target</th>
                            <th className="px-6 py-3 font-bold">Detail</th>
                        </tr>
                    </thead>
                    <tbody>
                        {items.length === 0 && (
                            <tr>
                                <td colSpan={5} className="px-6 py-10 text-center text-[#556475]">
                                    Belum ada log aktivitas.
                                </td>
                            </tr>
                        )}
                        {items.map((r) => (
                            <tr key={r.id} className="border-b border-[#e6e3f1]/60 last:border-0">
                                <td className="px-6 py-3">
                                    <span className="font-mono text-[11px] text-[#556475]">
                                        {r.created_at ? new Date(r.created_at).toLocaleString('id-ID') : '—'}
                                    </span>
                                </td>
                                <td className="px-6 py-3">
                                    <span className="font-mono text-xs">
                                        {r.actor_role || '-'}
                                        {r.actor_id ? ` · ${String(r.actor_id).slice(-6)}` : ''}
                                    </span>
                                </td>
                                <td className="px-6 py-3">
                                    <span className="font-mono text-xs font-semibold">{r.action}</span>
                                </td>
                                <td className="px-6 py-3">
                                    <span className="font-mono text-xs">
                                        {r.target_type ?? '-'}
                                        {r.target_id ? ` · ${r.target_id.slice(-6)}` : ''}
                                    </span>
                                </td>
                                <td className="px-6 py-3">
                                    <span className="font-mono text-[10px] text-[#556475]">
                                        {r.meta ? JSON.stringify(r.meta).slice(0, 80) : '—'}
                                    </span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>

                {pages > 1 && (
                    <div className="flex items-center justify-between border-t border-[#e6e3f1] px-6 py-4 text-sm">
                        <span className="text-[#556475]">
                            Halaman {page} dari {pages}
                        </span>
                        <div className="flex gap-2">
                            {page > 1 && (
                                <Link
                                    href={`/admin/audit-logs${queryString(page - 1, filters)}`}
                                    className="rounded-lg border-2 border-[#d4dced] px-4 py-2 font-semibold hover:border-[#2f57ef] hover:text-[#2f57ef]"
                                >
                                    Sebelumnya
                                </Link>
                            )}
                            {page < pages && (
                                <Link
                                    href={`/admin/audit-logs${queryString(page + 1, filters)}`}
                                    className="rounded-lg border-2 border-[#d4dced] px-4 py-2 font-semibold hover:border-[#2f57ef] hover:text-[#2f57ef]"
                                >
                                    Berikutnya
                                </Link>
                            )}
                        </div>
                    </div>
                )}
            </section>
        </div>
    );
}
