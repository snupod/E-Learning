import { useEffect, useMemo, useRef, useState } from 'react';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router';
import {
  deleteNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeNotificationStream,
  unreadNotificationCount,
  type NotificationDto,
  type NotificationStreamEvent,
} from '../lib/api.js';
import { useAuthStore } from '../lib/auth-store.js';
import { toast } from '../lib/toast.js';
import { cn } from '../lib/utils.js';

function timeAgo(iso?: string): string {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'baru saja';
  if (m < 60) return `${m} mnt lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} jam lalu`;
  const d = Math.floor(h / 24);
  return `${d} hari lalu`;
}

// NotificationCenter bisa ter-render lebih dari satu kali per halaman (Header +
// DashboardSidebar). Satu koneksi SSE dibagi ke semua instance agar notif tidak
// dobel di tab yang sama (ref-counted, ditutup saat listener terakhir lepas).
type StreamListener = (event: NotificationStreamEvent) => void;
const streamListeners = new Set<StreamListener>();
let disconnectStream: (() => void) | null = null;

function subscribeSharedStream(onEvent: StreamListener): () => void {
  streamListeners.add(onEvent);
  if (!disconnectStream) {
    disconnectStream = subscribeNotificationStream((event) => {
      for (const listener of [...streamListeners]) listener(event);
    });
  }
  return () => {
    streamListeners.delete(onEvent);
    if (streamListeners.size === 0) {
      disconnectStream?.();
      disconnectStream = null;
    }
  };
}

// Toast untuk satu notifikasi hanya boleh muncul sekali walau NotificationCenter
// ter-render lebih dari satu kali (semua instance menerima event SSE yang sama).
const toastedNotifIds = new Set<string>();

function toastNotificationOnce(item: NotificationDto): void {
  if (toastedNotifIds.has(item.id)) return;
  toastedNotifIds.add(item.id);
  // Batasi ukuran cache agar tidak tumbuh tanpa batas.
  if (toastedNotifIds.size > 200) {
    for (const id of [...toastedNotifIds].slice(0, 100)) toastedNotifIds.delete(id);
  }
  toast.info(item.body ? `${item.title}: ${item.body}` : item.title);
}

export function NotificationCenter() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const role = useAuthStore((s) => s.user?.role);

  const countQ = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: unreadNotificationCount,
    refetchInterval: 60000,
  });

  const listQ = useQuery({
    queryKey: ['notifications', 'list'],
    queryFn: () => listNotifications(1, 20),
    enabled: open,
  });

  const readOne = useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const readAll = useMutation({
    mutationFn: () => markAllNotificationsRead(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const delOne = useMutation({
    mutationFn: (id: string) => deleteNotification(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  // Realtime SSE subscription
  useEffect(() => {
    const unsub = subscribeSharedStream((event) => {
      if (event.type === 'notification') {
        // toast + refresh
        toastNotificationOnce(event.item);
        qc.invalidateQueries({ queryKey: ['notifications'] });
      } else if (event.type === 'read' || event.type === 'read_all' || event.type === 'deleted') {
        qc.invalidateQueries({ queryKey: ['notifications'] });
      }
    });
    return unsub;
  }, [qc]);

  /** URL tujuan notifikasi: mentor → forum Tanya Jawab (diskusi) / editor kursus. */
  const openTarget = (n: NotificationDto): string | null => {
    const isStaff = role === 'mentor' || role === 'admin';
    const courseId = n.ref?.courseId ?? n.ref?.id;
    if (!courseId) return null;
    if (n.ref?.kind === 'discussion') {
      const threadId = n.ref.id;
      return isStaff && threadId
        ? `/mentor/tanya-jawab?course=${courseId}&thread=${threadId}`
        : `/belajar/${courseId}`;
    }
    if (n.ref?.kind === 'course') {
      return isStaff ? `/mentor/courses/${courseId}` : `/belajar/${courseId}`;
    }
    return null;
  };

  const handleOpen = (n: NotificationDto) => {
    if (!n.readAt) readOne.mutate(n.id);
    setOpen(false);
    const target = openTarget(n);
    if (target) navigate(target);
  };

  // close on outside click
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const unread = countQ.data ?? 0;
  const items: NotificationDto[] = useMemo(() => listQ.data?.items ?? [], [listQ.data]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label="Notifikasi"
        onClick={() => setOpen((v) => !v)}
        className="relative grid h-9 w-9 place-items-center rounded-full text-[var(--fg-soft)] transition hover:bg-[var(--bg-soft)] hover:text-[var(--fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        <Bell size={18} aria-hidden />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-4 top-20 z-50 overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--card)] shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-[360px] sm:max-w-[calc(100vw-2rem)]">
          <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
            <div>
              <p className="text-sm font-extrabold">Notifikasi</p>
              <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--fg-soft)]">
                {unread > 0 ? `${unread} belum dibaca` : 'Semua terbaca'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => readAll.mutate()}
              disabled={readAll.isPending || unread === 0}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent)] transition hover:bg-[var(--bg-soft)] disabled:opacity-40"
              title="Tandai semua dibaca"
            >
              <CheckCheck size={14} aria-hidden /> Baca semua
            </button>
          </div>

          <div className="max-h-[min(380px,calc(100dvh-10rem))] overflow-y-auto">
            {listQ.isLoading ? (
              <p className="px-4 py-6 text-center font-mono text-xs text-[var(--fg-soft)]">
                Memuat…
              </p>
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-[var(--fg-soft)]">
                Belum ada notifikasi.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--line)]">
                {items.map((n) => (
                  <li key={n.id}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOpen(n)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') handleOpen(n);
                      }}
                      className={cn(
                        'flex w-full cursor-pointer flex-col gap-0.5 px-4 py-3 text-left transition hover:bg-[var(--bg-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]',
                        !n.readAt && 'bg-[var(--accent)]/[0.04]',
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className={cn('text-sm', !n.readAt ? 'font-bold' : 'font-semibold')}>
                          {n.title}
                        </span>
                        {!n.readAt && (
                          <span
                            className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]"
                            aria-hidden
                          />
                        )}
                      </div>
                      {n.body ? (
                        <span className="text-xs text-[var(--fg-soft)]">{n.body}</span>
                      ) : null}
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] text-[var(--fg-soft)]">
                          {timeAgo(n.createdAt)}
                        </span>
                        <button
                          type="button"
                          aria-label="Hapus notifikasi"
                          title="Hapus notifikasi"
                          disabled={delOne.isPending}
                          onClick={(e) => {
                            e.stopPropagation();
                            delOne.mutate(n.id);
                          }}
                          className="grid h-6 w-6 place-items-center rounded text-[var(--stamp)] transition hover:bg-[var(--stamp)]/10 disabled:opacity-40"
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
