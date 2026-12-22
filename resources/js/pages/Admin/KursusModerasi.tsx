import { Link, router, usePage } from '@inertiajs/react';
import { Star } from 'lucide-react';
import { useState } from 'react';

import { Button } from '../../components/ui/button';
import { confirmDialog } from '../../components/ui/confirm-dialog';
import { Input } from '../../components/ui/input';
import { Select } from '../../components/ui/select';
import { Stamp, statusTone } from '../../components/ui/stamp';
import { Textarea } from '../../components/ui/textarea';
import { toast } from '../../lib/toast';
import { cn, formatRupiah } from '../../lib/utils';
import type { PageProps } from '../../types';
import type { KartuKursus } from '../Mentor/Kursus';

/**
 * Port TabReview Admin lama (antrean kursus: setujui/tolak/unggulan)
 * ke props Inertia. Modal tolak dua langkah dipertahankan bentuknya.
 */

interface ModerasiProps {
    courses: KartuKursus[];
    total: number;
    filters: { status: string | null; q: string };
}

const STATUS_LABELS: Record<string, string> = {
    pending_review: 'Menunggu Peninjauan',
    published: 'Terbit',
    rejected: 'Ditolak',
    draft: 'Draf',
    archived: 'Arsip',
};

export default function KursusModerasi({ courses, filters }: ModerasiProps) {
    const { props } = usePage<PageProps>();
    const role = props.auth.user?.role;
    const [noteFor, setNoteFor] = useState<KartuKursus | null>(null);
    const [note, setNote] = useState('');
    const [noteStep, setNoteStep] = useState<1 | 2>(1);
    const [cari, setCari] = useState(filters.q);

    const closeNote = () => {
        setNoteFor(null);
        setNote('');
        setNoteStep(1);
    };

    // Halaman review tidak pernah menampilkan draf — draf bukan urusan admin review.
    const items = courses.filter((c) => c.status !== 'draft');

    if (role && role !== 'admin') {
        return (
            <main className="mx-auto max-w-7xl px-4 py-10 xl:px-6">
                <p className="text-sm text-[#556475]">Panel admin khusus admin.</p>
            </main>
        );
    }

    return (
        <main className="mx-auto w-full max-w-7xl px-4 py-8 xl:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-2xl font-extrabold tracking-tight">Antrean Kursus</h1>
                <div className="flex flex-wrap items-center gap-2">
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            router.get(
                                '/admin/kursus',
                                {
                                    ...(filters.status ? { status: filters.status } : {}),
                                    ...(cari.trim() ? { q: cari.trim() } : {}),
                                },
                                { preserveState: true },
                            );
                        }}
                    >
                        <Input
                            aria-label="Cari kursus"
                            value={cari}
                            onChange={(e) => setCari(e.target.value)}
                            placeholder="Cari judul/mentor… (enter)"
                            className="h-9 w-60"
                        />
                    </form>
                    <Select
                        aria-label="Filter status kursus"
                        variant="sm"
                        className="w-52"
                        value={filters.status ?? ''}
                        onChange={(e) =>
                            router.get(
                                '/admin/kursus',
                                {
                                    ...(e.target.value ? { status: e.target.value } : {}),
                                    ...(cari.trim() ? { q: cari.trim() } : {}),
                                },
                                { preserveState: true },
                            )
                        }
                    >
                        <option value="">Semua Status</option>
                        <option value="pending_review">Menunggu Peninjauan</option>
                        <option value="published">Terbit</option>
                        <option value="rejected">Ditolak</option>
                    </Select>
                </div>
            </div>

            {noteFor && (
                <div className="mt-6 rounded-[12px] border border-[#e6e3f1] bg-white p-5 shadow-sm">
                    <h2 className="font-extrabold">Tolak Kursus &quot;{noteFor.title}&quot;</h2>
                    <p className="mt-1 font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                        {noteStep === 1
                            ? 'Langkah 1 dari 2 — Tulis catatan revisi'
                            : 'Langkah 2 dari 2 — Konfirmasi penolakan'}
                    </p>
                    {noteStep === 1 ? (
                        <div className="mt-3 space-y-3">
                            <div>
                                <span className="mb-1 block text-xs font-bold tracking-wide text-[#556475] uppercase">
                                    Catatan penolakan (min 5 karakter)
                                </span>
                                <Textarea
                                    value={note}
                                    onChange={(e) => setNote(e.target.value)}
                                    placeholder="Sebutkan yang perlu direvisi…"
                                />
                            </div>
                            <div className="flex justify-end gap-2">
                                <Button variant="ghost" className="text-xs" onClick={closeNote}>
                                    Batal
                                </Button>
                                <Button
                                    className="text-xs"
                                    onClick={() => setNoteStep(2)}
                                    disabled={note.trim().length < 5}
                                >
                                    Lanjut →
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <div className="mt-3 space-y-3">
                            <p className="rounded-lg border border-rose-300/50 bg-rose-50 px-3 py-2 text-sm">
                                Kursus <b>{noteFor.title}</b> akan ditolak dan kembali ke mentor untuk direvisi.
                                Lanjutkan?
                            </p>
                            <div>
                                <span className="mb-1 block text-xs font-bold tracking-wide text-[#556475] uppercase">
                                    Catatan yang dikirim
                                </span>
                                <p className="rounded-lg border border-[#e6e3f1] bg-[#ebeffa]/50 px-3 py-2 text-sm whitespace-pre-wrap">
                                    {note.trim()}
                                </p>
                            </div>
                            <div className="flex justify-end gap-2">
                                <Button variant="ghost" className="text-xs" onClick={() => setNoteStep(1)}>
                                    ← Kembali
                                </Button>
                                <Button
                                    variant="violet"
                                    className="text-xs"
                                    onClick={() =>
                                        router.post(
                                            `/admin/kursus/${noteFor.id}/reject`,
                                            { note },
                                            { preserveScroll: true, onSuccess: closeNote },
                                        )
                                    }
                                >
                                    Ya, Tolak Kursus
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            <div className="mt-6 overflow-x-auto rounded-[12px] border border-[#e6e3f1] bg-white shadow-sm">
                <table className="w-full min-w-[860px] text-sm">
                    <thead>
                        <tr className="border-b border-[#e6e3f1] text-left font-mono text-[10px] tracking-[0.14em] text-[#556475] uppercase">
                            <th className="px-4 py-3">Kursus</th>
                            <th className="px-4 py-3">Ringkasan</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3">Pendaftar</th>
                            <th className="px-4 py-3">Harga</th>
                            <th className="px-4 py-3 text-center">Aksi</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e6e3f1]">
                        {items.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="px-4 py-10 text-center text-[#556475]">
                                    Tidak ada kursus pada filter ini.
                                </td>
                            </tr>
                        ) : (
                            items.map((c) => (
                                <tr key={c.id}>
                                    <td className="px-4 py-3">
                                        <span className="block font-semibold">{c.title}</span>
                                        <span className="block font-mono text-[11px] text-[#556475]">
                                            Mentor #{c.mentorId} · {c.categoryName}
                                        </span>
                                        {c.status === 'rejected' && c.rejectionNote && (
                                            <span className="mt-1 line-clamp-2 block text-[11px] text-rose-600">
                                                Catatan: {c.rejectionNote}
                                            </span>
                                        )}
                                    </td>
                                    <td className="max-w-xs px-4 py-3">
                                        <span className="line-clamp-2 block text-xs text-[#556475]">{c.summary}</span>
                                    </td>
                                    <td className="px-4 py-3">
                                        <Stamp tone={statusTone(c.status)}>{STATUS_LABELS[c.status] ?? c.status}</Stamp>
                                    </td>
                                    <td className="px-4 py-3 font-mono text-xs">{c.studentsCount}</td>
                                    <td className="px-4 py-3 font-mono text-xs font-semibold whitespace-nowrap">
                                        {c.isFree ? 'GRATIS' : formatRupiah(c.price)}
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="flex items-center justify-center gap-1.5 whitespace-nowrap">
                                            <Link href={`/belajar/${c.id}?preview=1`}>
                                                <Button variant="outline" size="sm" className="text-xs">
                                                    Pratinjau
                                                </Button>
                                            </Link>
                                            {c.status === 'published' && (
                                                <Button
                                                    variant={c.featured ? 'violet' : 'outline'}
                                                    size="sm"
                                                    className="text-xs"
                                                    title={
                                                        c.featured
                                                            ? 'Lepas dari Program Unggulan'
                                                            : 'Tampilkan di Program Unggulan (landing)'
                                                    }
                                                    onClick={() =>
                                                        router.post(
                                                            `/admin/kursus/${c.id}/featured`,
                                                            { featured: !c.featured },
                                                            {
                                                                preserveScroll: true,
                                                                onSuccess: () =>
                                                                    toast.success(
                                                                        c.featured
                                                                            ? 'Tanda Program Unggulan dilepas.'
                                                                            : 'Kursus ditandai sebagai Program Unggulan.',
                                                                    ),
                                                            },
                                                        )
                                                    }
                                                >
                                                    <Star className={cn('h-3.5 w-3.5', c.featured && 'fill-current')} />{' '}
                                                    {c.featured ? 'Unggulan' : 'Jadikan Unggulan'}
                                                </Button>
                                            )}
                                            {c.status === 'pending_review' && (
                                                <>
                                                    <Button
                                                        size="sm"
                                                        className="text-xs"
                                                        onClick={() => {
                                                            void confirmDialog({
                                                                title: 'Setujui kursus?',
                                                                message: `Setujui kursus "${c.title}"? Kursus yang disetujui langsung terbit.`,
                                                                confirmText: 'Setujui',
                                                            }).then((ok) => {
                                                                if (ok)
                                                                    router.post(
                                                                        `/admin/kursus/${c.id}/approve`,
                                                                        {},
                                                                        {
                                                                            preserveScroll: true,
                                                                            onSuccess: () =>
                                                                                toast.success(
                                                                                    'Kursus disetujui dan langsung terbit.',
                                                                                ),
                                                                        },
                                                                    );
                                                            });
                                                        }}
                                                    >
                                                        Setujui
                                                    </Button>
                                                    <Button
                                                        variant="violet"
                                                        size="sm"
                                                        className="text-xs"
                                                        onClick={() => {
                                                            setNoteFor(c);
                                                            setNoteStep(1);
                                                        }}
                                                    >
                                                        Tolak
                                                    </Button>
                                                </>
                                            )}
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
