import { Head, Link, useForm } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';

import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { formatRupiah, formatTanggal } from '../../lib/utils';

/**
 * Workspace AI Inertia: daftar sesi + panel chat + usage ringkas.
 * Setara fungsional app AI-Model (Sidebar/Thread/Composer) tanpa axios/SSO/
 * store client: semua data dari props, submit lewat page-handler POST.
 * Sengaja tidak diport: guest chat, SettingsModal (tema/font preferensi
 * perangkat), ThemeToggle, SearchChatsModal (diganti filter judul inline),
 * optimistic client, reasoning toggle (backend ai tidak menerimanya).
 * Streaming SSE memang tidak ada di AI-Model (kirim pesan = satu POST).
 */
interface Lampiran {
    name: string;
    size: number;
}

interface Pesan {
    role: string;
    text: string;
    attachments?: Lampiran[];
    createdAt: string;
}

interface Sesi {
    id: number;
    tool: string;
    title: string;
    messages: Pesan[];
    createdAt: string;
    updatedAt: string;
}

interface RingkasanSesi {
    id: number;
    tool: string;
    title: string;
    messagesCount: number;
    createdAt: string;
    updatedAt: string;
}

interface Usage {
    plan: string;
    pro: { active: boolean; expiresAt: string | null };
    balance: number;
    free: { usedToday: number; limit: number; remaining: number };
    tokensUsedToday: number;
    canUse: boolean;
    blockReason: string | null;
}

interface Props {
    sessions: RingkasanSesi[];
    session: Sesi | null;
    usage: Usage;
    sesiAktif: number | null;
}

const TOOL_LABEL: Record<string, string> = {
    documents: 'Dokumen',
    medical: 'Medis',
};

export default function Workspace({ sessions, session, usage }: Props) {
    const [cari, setCari] = useState('');
    const buat = useForm({ tool: 'documents', title: '' });
    const pesan = useForm({ text: '', attachments: [] as Lampiran[] });

    const filtered = sessions.filter((s) => s.title.toLowerCase().includes(cari.trim().toLowerCase()));

    const submitBuat = (event: FormEvent) => {
        event.preventDefault();
        buat.post('/ai/sesi', { preserveScroll: true });
    };

    const pilihFile = (files: FileList | null) => {
        if (!files) return;
        pesan.setData(
            'attachments',
            Array.from(files).map((f) => ({ name: f.name, size: f.size })),
        );
    };

    const submitPesan = (event: FormEvent) => {
        event.preventDefault();
        if (!session) return;
        pesan.post(`/ai/sesi/${session.id}/pesan`, { preserveScroll: true });
    };

    return (
        <>
            <Head title="AI Workspace" />
            <div className="mx-auto grid w-full max-w-7xl gap-4 px-4 py-6 lg:grid-cols-[320px_1fr] lg:px-8">
                <aside className="flex flex-col gap-4">
                    <div className="rounded-2xl border border-[#e6e3f1] bg-white px-5 py-4 shadow-sm">
                        <h1 className="text-lg font-extrabold text-[#192335]">AI Workspace</h1>
                        <p className="mt-1 text-xs text-[#556475]">
                            Plan {usage.plan === 'pro' ? 'Pro' : 'Free'} · gratis hari ini {usage.free.usedToday}/
                            {usage.free.limit} · saldo {formatRupiah(usage.balance)}
                        </p>
                        {!usage.canUse && usage.blockReason && (
                            <p className="mt-2 text-xs font-semibold text-red-600">{usage.blockReason}</p>
                        )}
                        <Link href="/ai/billing" className="mt-2 inline-block text-sm font-semibold text-[#2f57ef]">
                            Tagihan &amp; paket →
                        </Link>
                    </div>

                    <form
                        onSubmit={submitBuat}
                        className="rounded-2xl border border-[#e6e3f1] bg-white px-5 py-4 shadow-sm"
                    >
                        <p className="text-sm font-bold text-[#192335]">Chat baru</p>
                        <div className="mt-3 flex gap-2">
                            <select
                                aria-label="Tool AI"
                                className="h-11 rounded-lg border border-[#d4dced] bg-white px-3 text-[15px] outline-none focus:border-[#2f57ef]"
                                value={buat.data.tool}
                                onChange={(e) => buat.setData('tool', e.target.value)}
                            >
                                <option value="documents">Dokumen</option>
                                <option value="medical">Medis</option>
                            </select>
                            <Button type="submit" disabled={buat.processing} className="flex-1">
                                Buat sesi
                            </Button>
                        </div>
                        {buat.errors.tool && (
                            <p className="mt-2 text-xs font-semibold text-red-600">{buat.errors.tool}</p>
                        )}
                    </form>

                    <div className="rounded-2xl border border-[#e6e3f1] bg-white px-5 py-4 shadow-sm">
                        <Input
                            value={cari}
                            onChange={(e) => setCari(e.target.value)}
                            placeholder="Telusuri percakapan…"
                            aria-label="Telusuri percakapan"
                        />
                        <ul className="mt-3 space-y-1">
                            {filtered.length === 0 && (
                                <li className="py-6 text-center text-sm text-[#556475]">Belum ada percakapan.</li>
                            )}
                            {filtered.map((s) => (
                                <li
                                    key={s.id}
                                    className={`flex items-center gap-2 rounded-lg px-3 py-2 ${
                                        session?.id === s.id ? 'bg-[#eef2ff]' : 'hover:bg-[#f8f9fd]'
                                    }`}
                                >
                                    <Link href={`/ai?sesi=${s.id}`} className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-semibold text-[#192335]">
                                            {s.title}
                                        </span>
                                        <span className="block text-xs text-[#556475]">
                                            {TOOL_LABEL[s.tool] ?? s.tool} · {s.messagesCount} pesan ·{' '}
                                            {formatTanggal(s.updatedAt)}
                                        </span>
                                    </Link>
                                    <Link
                                        href={`/ai/sesi/${s.id}`}
                                        method="delete"
                                        as="button"
                                        preserveScroll
                                        className="text-xs font-semibold text-red-600 hover:underline"
                                        aria-label={`Hapus ${s.title}`}
                                    >
                                        Hapus
                                    </Link>
                                </li>
                            ))}
                        </ul>
                        {sessions.length > 0 && (
                            <Link
                                href="/ai/sesi"
                                method="delete"
                                as="button"
                                preserveScroll
                                className="mt-3 text-xs font-semibold text-red-600 hover:underline"
                            >
                                Bersihkan semua riwayat
                            </Link>
                        )}
                    </div>
                </aside>

                <section className="flex min-h-[480px] flex-col rounded-2xl border border-[#e6e3f1] bg-white shadow-sm">
                    {session ? (
                        <>
                            <header className="border-b border-[#eef0f6] px-5 py-4">
                                <h2 className="truncate font-bold text-[#192335]">{session.title}</h2>
                                <p className="text-xs text-[#556475]">
                                    {TOOL_LABEL[session.tool] ?? session.tool} · dibuat{' '}
                                    {formatTanggal(session.createdAt)}
                                </p>
                            </header>
                            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
                                {session.messages.length === 0 && (
                                    <p className="py-10 text-center text-sm text-[#556475]">
                                        Belum ada pesan. Tulis pertanyaan pertama Anda di bawah.
                                    </p>
                                )}
                                {session.messages.map((m, i) => (
                                    <div
                                        key={`${m.createdAt}-${i}`}
                                        className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap ${
                                            m.role === 'user'
                                                ? 'ml-auto bg-gradient-to-r from-[#2443c8] to-[#7c2e9d] text-white'
                                                : 'bg-[#f1f3f9] text-[#192335]'
                                        }`}
                                    >
                                        <p>{m.text}</p>
                                        {m.attachments && m.attachments.length > 0 && (
                                            <p
                                                className={`mt-2 text-xs ${m.role === 'user' ? 'text-white/80' : 'text-[#556475]'}`}
                                            >
                                                Lampiran: {m.attachments.map((a) => a.name).join(', ')}
                                            </p>
                                        )}
                                    </div>
                                ))}
                            </div>
                            <form onSubmit={submitPesan} className="border-t border-[#eef0f6] px-5 py-4">
                                {pesan.data.attachments.length > 0 && (
                                    <div className="mb-2 flex flex-wrap gap-2">
                                        {pesan.data.attachments.map((a) => (
                                            <span
                                                key={a.name}
                                                className="rounded-full bg-[#eef2ff] px-3 py-1 text-xs font-semibold text-[#2f57ef]"
                                            >
                                                {a.name}
                                            </span>
                                        ))}
                                    </div>
                                )}
                                <div className="flex items-end gap-2">
                                    <label className="h-11 cursor-pointer rounded-lg border border-[#d4dced] px-3 py-2.5 text-sm font-semibold text-[#556475] hover:border-[#2f57ef] hover:text-[#2f57ef]">
                                        Lampirkan
                                        <input
                                            type="file"
                                            multiple
                                            className="hidden"
                                            aria-label="Lampirkan file"
                                            onChange={(e) => pilihFile(e.target.files)}
                                        />
                                    </label>
                                    <textarea
                                        value={pesan.data.text}
                                        onChange={(e) => pesan.setData('text', e.target.value)}
                                        rows={2}
                                        placeholder="Tulis pesan…"
                                        aria-label="Isi pesan"
                                        className="min-w-0 flex-1 rounded-lg border border-[#d4dced] bg-white px-3.5 py-2.5 text-[15px] outline-none focus:border-[#2f57ef] focus:ring-2 focus:ring-[#2f57ef]/40"
                                    />
                                    <Button type="submit" disabled={pesan.processing || pesan.data.text.trim() === ''}>
                                        {pesan.processing ? 'Mengirim…' : 'Kirim'}
                                    </Button>
                                </div>
                                {pesan.errors.text && (
                                    <p className="mt-2 text-xs font-semibold text-red-600">{pesan.errors.text}</p>
                                )}
                                <p className="mt-2 text-xs text-[#556475]">
                                    Lampiran hanya mengirim nama &amp; ukuran berkas (paritas AI-Model), bukan isi
                                    berkas.
                                </p>
                            </form>
                        </>
                    ) : (
                        <div className="flex flex-1 items-center justify-center px-6 py-16 text-center">
                            <div>
                                <p className="font-bold text-[#192335]">Pilih percakapan di sidebar</p>
                                <p className="mt-1 text-sm text-[#556475]">
                                    atau buat sesi baru untuk mulai mengobrol dengan AI.
                                </p>
                            </div>
                        </div>
                    )}
                </section>
            </div>
        </>
    );
}
