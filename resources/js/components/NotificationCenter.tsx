import { router, usePage } from '@inertiajs/react';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { cn } from '../lib/utils';
import { toast } from '../lib/toast';
import type { PageProps } from '../types';

/**
 * Port NotificationCenter lama tanpa TanStack Query: daftar/baca/hapus lewat
 * fetch ke API sosial, badge diperbarui dari stream SSE (satu koneksi dibagi
 * semua instance). Toast notifikasi belum diport — badge dan daftar yang
 * diperbarui.
 */

interface NotifikasiRef {
    kind?: string;
    id?: string;
    courseId?: number;
}

interface Notifikasi {
    id: number;
    user_id: number;
    type: string;
    title: string;
    body?: string | null;
    ref?: NotifikasiRef;
    read_at: string | null;
    created_at: string;
}

interface DaftarNotifikasi {
    items: Notifikasi[];
    total: number;
    unreadCount: number;
    page: number;
    limit: number;
}

type StreamEvent =
    | { type: 'notification'; item: Notifikasi }
    | { type: 'ready' }
    | { type: 'ping' }
    | { type: 'read' | 'read_all' | 'deleted' };

async function jSon<T>(url: string, init?: RequestInit): Promise<T> {
    const res = await fetch(url, {
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        ...init,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
}

// Satu koneksi SSE dibagi ke semua instance (ref-counted), seperti lama.
const streamListeners = new Set<(event: StreamEvent) => void>();
let streamSource: EventSource | null = null;

/** Id notifikasi yang toastnya sudah tampil, agar instance ganda tidak menduplikasi. */
const toastSudahTampil = new Set<number>();

/** Kabar perubahan antar-instance (badge & daftar ikut segar setelah baca/hapus). */
const EVENT_BERUBAH = 'lms:notifikasi-berubah';

function umumkanPerubahan(): void {
    window.dispatchEvent(new Event(EVENT_BERUBAH));
}

function subscribeStream(onEvent: (event: StreamEvent) => void): () => void {
    streamListeners.add(onEvent);
    if (!streamSource) {
        streamSource = new EventSource('/api/notifications/stream');
        streamSource.onmessage = (message) => {
            try {
                const event = JSON.parse(message.data) as StreamEvent;
                for (const listener of streamListeners) listener(event);
            } catch {
                // Abaikan baris yang bukan JSON (mis. komentar keepalive).
            }
        };
    }
    return () => {
        streamListeners.delete(onEvent);
        if (streamListeners.size === 0) {
            streamSource?.close();
            streamSource = null;
        }
    };
}

function waktuLalu(iso: string | null): string {
    if (!iso) return '';
    const selisih = Date.now() - new Date(iso).getTime();
    const menit = Math.floor(selisih / 60_000);
    if (menit < 1) return 'baru saja';
    if (menit < 60) return `${menit} mnt lalu`;
    const jam = Math.floor(menit / 60);
    if (jam < 24) return `${jam} jam lalu`;
    const hari = Math.floor(jam / 24);
    return `${hari} hari lalu`;
}

/** URL tujuan notifikasi (mentor/admin ke panel, siswa ke halaman belajar). */
function targetNotifikasi(n: Notifikasi, role: string | undefined): string | null {
    const staf = role === 'mentor' || role === 'admin';
    const courseId = n.ref?.courseId ?? n.ref?.id;
    if (!courseId) return null;
    if (n.ref?.kind === 'discussion') {
        const threadId = n.ref.id;
        return staf && threadId ? `/mentor/tanya-jawab?course=${courseId}&thread=${threadId}` : `/belajar/${courseId}`;
    }
    if (n.ref?.kind === 'course') {
        return staf ? `/mentor/courses/${courseId}` : `/belajar/${courseId}`;
    }
    return null;
}

export function NotificationCenter() {
    const { props } = usePage<PageProps>();
    const role = props.auth.user?.role;
    const [open, setOpen] = useState(false);
    const [unread, setUnread] = useState(0);
    const [items, setItems] = useState<Notifikasi[]>([]);
    const [memuat, setMemuat] = useState(false);
    const [menandai, setMenandai] = useState(false);
    const [menghapus, setMenghapus] = useState<number | null>(null);
    const rootRef = useRef<HTMLDivElement | null>(null);

    const muatDaftar = useCallback(async () => {
        setMemuat(true);
        try {
            const data = await jSon<DaftarNotifikasi>('/api/notifications?page=1&limit=20');
            setItems(data.items);
            setUnread(data.unreadCount);
        } catch {
            setItems([]);
        } finally {
            setMemuat(false);
        }
    }, []);

    const muatHitung = useCallback(async () => {
        try {
            const data = await jSon<{ count: number }>('/api/notifications/unread-count');
            setUnread(data.count);
        } catch {
            // Biarkan angka lama; server mungkin sedang tidak tersedia.
        }
    }, []);

    useEffect(() => {
        void muatHitung();
        // Cadangan saat SSE terlewat: segarkan hitungan tiap 60 detik.
        const timer = window.setInterval(() => void muatHitung(), 60_000);
        const segarkan = () => {
            void muatHitung();
            void muatDaftar();
        };
        window.addEventListener(EVENT_BERUBAH, segarkan);
        const unsubscribe = subscribeStream((event) => {
            if (event.type === 'notification') {
                setUnread((c) => c + 1);
                setItems((prev) => [event.item, ...prev.filter((n) => n.id !== event.item.id)]);
                if (!toastSudahTampil.has(event.item.id)) {
                    toastSudahTampil.add(event.item.id);
                    window.setTimeout(() => toastSudahTampil.delete(event.item.id), 30_000);
                    toast.info(event.item.body ? `${event.item.title}: ${event.item.body}` : event.item.title);
                }
            } else if (event.type === 'read' || event.type === 'read_all' || event.type === 'deleted') {
                void muatDaftar();
            }
        });
        return () => {
            window.clearInterval(timer);
            window.removeEventListener(EVENT_BERUBAH, segarkan);
            unsubscribe();
        };
    }, [muatDaftar, muatHitung]);

    useEffect(() => {
        if (!open) return;
        const onDown = (event: MouseEvent) => {
            if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
        };
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    const bukaTutup = () => {
        const next = !open;
        setOpen(next);
        if (next) void muatDaftar();
    };

    const bacaSatu = async (n: Notifikasi) => {
        if (!n.read_at) {
            try {
                await jSon(`/api/notifications/${n.id}/read`, { method: 'PATCH' });
                setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)));
                setUnread((c) => Math.max(0, c - 1));
                umumkanPerubahan();
            } catch {
                // Tetap buka tujuan meski penandaan gagal.
            }
        }
        setOpen(false);
        const target = targetNotifikasi(n, role);
        if (target) router.visit(target);
    };

    const bacaSemua = async () => {
        setMenandai(true);
        try {
            await jSon('/api/notifications/read-all', { method: 'POST' });
            setItems((prev) => prev.map((x) => ({ ...x, read_at: x.read_at ?? new Date().toISOString() })));
            setUnread(0);
            umumkanPerubahan();
        } catch {
            // Abaikan; pengguna bisa mencoba lagi.
        } finally {
            setMenandai(false);
        }
    };

    const hapus = async (n: Notifikasi) => {
        setMenghapus(n.id);
        try {
            await jSon(`/api/notifications/${n.id}`, { method: 'DELETE' });
            setItems((prev) => prev.filter((x) => x.id !== n.id));
            if (!n.read_at) setUnread((c) => Math.max(0, c - 1));
            umumkanPerubahan();
        } catch {
            // Abaikan; daftar tetap.
        } finally {
            setMenghapus(null);
        }
    };

    return (
        <div ref={rootRef} className="relative">
            <button
                type="button"
                aria-label="Notifikasi"
                aria-expanded={open}
                onClick={bukaTutup}
                className="relative grid size-9 place-items-center rounded-full text-[#556475] transition hover:bg-[#ebeffa] hover:text-[#192335] focus-visible:ring-2 focus-visible:ring-[#2f57ef] focus-visible:outline-none"
            >
                <Bell size={18} aria-hidden />
                {unread > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[10px] leading-none font-bold text-white">
                        {unread > 9 ? '9+' : unread}
                    </span>
                )}
            </button>

            {open && (
                <div className="fixed inset-x-4 top-20 z-50 overflow-hidden rounded-2xl border border-[#e6e3f1] bg-white shadow-xl sm:absolute sm:inset-x-auto sm:top-[calc(100%+8px)] sm:right-0 sm:w-[360px] sm:max-w-[calc(100vw-2rem)]">
                    <div className="flex items-center justify-between border-b border-[#e6e3f1] px-4 py-3">
                        <div>
                            <p className="text-sm font-extrabold text-[#192335]">Notifikasi</p>
                            <p className="font-mono text-[10px] tracking-widest text-[#556475] uppercase">
                                {unread > 0 ? `${unread} belum dibaca` : 'Semua terbaca'}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => void bacaSemua()}
                            disabled={unread === 0 || menandai}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-[10px] font-bold tracking-wider text-[#2f57ef] uppercase transition hover:bg-[#ebeffa] disabled:opacity-40"
                            title="Tandai semua dibaca"
                        >
                            <CheckCheck size={14} aria-hidden /> Baca semua
                        </button>
                    </div>

                    <div className="max-h-[min(380px,calc(100dvh-10rem))] overflow-y-auto">
                        {memuat ? (
                            <p className="px-4 py-6 text-center font-mono text-xs text-[#556475]">Memuat…</p>
                        ) : items.length === 0 ? (
                            <p className="px-4 py-8 text-center text-sm text-[#556475]">Belum ada notifikasi.</p>
                        ) : (
                            <ul className="divide-y divide-[#e6e3f1]">
                                {items.map((n) => (
                                    <li key={n.id}>
                                        <div
                                            role="button"
                                            tabIndex={0}
                                            onClick={() => void bacaSatu(n)}
                                            onKeyDown={(event) => {
                                                if (event.key === 'Enter' || event.key === ' ') void bacaSatu(n);
                                            }}
                                            className={cn(
                                                'flex w-full cursor-pointer flex-col gap-0.5 px-4 py-3 text-left transition hover:bg-[#f5f7fa] focus-visible:ring-2 focus-visible:ring-[#2f57ef] focus-visible:outline-none focus-visible:ring-inset',
                                                !n.read_at && 'bg-[#2f57ef]/[0.04]',
                                            )}
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <span
                                                    className={cn(
                                                        'text-sm text-[#192335]',
                                                        !n.read_at ? 'font-bold' : 'font-semibold',
                                                    )}
                                                >
                                                    {n.title}
                                                </span>
                                                {!n.read_at && (
                                                    <span
                                                        className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#2f57ef]"
                                                        aria-hidden
                                                    />
                                                )}
                                            </div>
                                            {n.body ? <span className="text-xs text-[#556475]">{n.body}</span> : null}
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-mono text-[10px] text-[#556475]">
                                                    {waktuLalu(n.created_at)}
                                                </span>
                                                <button
                                                    type="button"
                                                    aria-label="Hapus notifikasi"
                                                    title="Hapus notifikasi"
                                                    disabled={menghapus === n.id}
                                                    onClick={(event) => {
                                                        event.stopPropagation();
                                                        void hapus(n);
                                                    }}
                                                    className="grid h-6 w-6 place-items-center rounded text-rose-500 transition hover:bg-rose-500/10 disabled:opacity-40"
                                                >
                                                    <Trash2 size={13} aria-hidden />
                                                </button>
                                            </div>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
