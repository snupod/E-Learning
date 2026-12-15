import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, MessageCircle } from 'lucide-react';
import { FAQ_ITEMS } from '../lib/faq-items.js';
import { cn } from '../lib/utils.js';

/**
 * Widget "Tanya Arjuna" — asisten informasi mengambang pada halaman publik.
 * Jawaban masih berupa template client-side (FAQ + katalog); ganti `respond()`
 * dengan panggilan API ketika mesin AI siap. Percakapan sengaja tidak disimpan.
 */

interface ChatMsg {
  id: number;
  role: 'user' | 'assistant';
  text: string;
}

const FALLBACK_REPLY =
  'Saya belum memiliki informasi terverifikasi untuk pertanyaan itu. ' +
  'Jawaban berbasis AI akan segera hadir. ' +
  'Sementara itu, tim kami siap membantu melalui halaman Hubungi Kami.';

const CATALOG_REPLY =
  'Katalog program lengkap beserta harga dan jadwalnya dapat dilihat pada halaman Kursus: ' +
  '/courses.';

/** Kata kunci yang mengarahkan ke halaman katalog kursus. */
const CATALOG_KEYWORDS = [
  'harga',
  'biaya',
  'tarif',
  'katalog',
  'kursus',
  'kelas',
  'program',
  'pelatihan',
  'mendaftar',
  'pendaftaran',
];

/** Pencocokan kata kunci sederhana atas FAQ resmi; 0 bila tidak ada yang cocok. */
function scoreFaq(text: string, faq: readonly (readonly [string, string])[]): number {
  const tokens = text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 4);
  if (tokens.length === 0) return 0;
  let best = 0;
  for (const [q, a] of faq) {
    const hay = `${q} ${a}`.toLowerCase();
    const score = tokens.reduce((n, t) => (hay.includes(t) ? n + 1 : n), 0);
    best = Math.max(best, score);
  }
  return best;
}

/** TODO: ganti dengan panggilan API asisten saat mesin AI siap (lihat POST /api/ai/guest/message). */
function respond(text: string): string {
  if (scoreFaq(text, FAQ_ITEMS) > 0) {
    const tokens = text
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 4);
    let best: readonly [string, string] = FAQ_ITEMS[0];
    let bestScore = 0;
    for (const item of FAQ_ITEMS) {
      const hay = `${item[0]} ${item[1]}`.toLowerCase();
      const score = tokens.reduce((n, t) => (hay.includes(t) ? n + 1 : n), 0);
      if (score > bestScore) {
        bestScore = score;
        best = item;
      }
    }
    return best[1];
  }
  if (CATALOG_KEYWORDS.some((k) => text.toLowerCase().includes(k))) return CATALOG_REPLY;
  return FALLBACK_REPLY;
}

export function AssistantChat() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [pending, setPending] = useState(false);
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const seq = useRef(0);

  /* Auto-scroll ke pesan terbaru. */
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs, pending, open]);

  /* Escape menutup panel; fokuskan input saat panel dibuka. */
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    inputRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  function send() {
    const q = text.trim();
    if (q.length < 2 || pending) return;
    setText('');
    setPending(true);
    setMsgs((m) => [...m, { id: ++seq.current, role: 'user', text: q }]);
    window.setTimeout(() => {
      setPending(false);
      setMsgs((m) => [...m, { id: ++seq.current, role: 'assistant', text: respond(q) }]);
    }, 600);
  }

  return createPortal(
    <>
      {/* Tombol mengambang — lockup ikon bulat + teks uppercase (ala SB Admin) */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? 'Tutup Tanya Arjuna' : 'Tanya Arjuna'}
        aria-controls="assistant-panel"
        className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-50 flex h-12 items-center gap-3 rounded-full bg-[var(--accent)] px-1.5 sm:pr-5 text-white shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)] sm:right-6"
      >
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-full bg-white text-[var(--accent)] shadow-sm"
        >
          <MessageCircle className="size-4.5" />
        </span>
        <span className="hidden text-[13px] font-extrabold uppercase tracking-[0.08em] sm:inline">Tanya Arjuna</span>
      </button>

      {/* Panel percakapan */}
      {open && (
        <div
          id="assistant-panel"
          role="dialog"
          aria-label="Asisten Informasi"
          className="scroll-thin fixed bottom-[5.25rem] right-4 z-50 flex h-[min(600px,calc(100dvh-8.5rem))] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--card)] shadow-[var(--shadow-lift)] sm:right-6"
        >
          {/* Kepala panel */}
          <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3">
            <h2 className="text-sm font-extrabold">Asisten Informasi</h2>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-sm font-semibold text-[var(--fg-soft)] transition hover:text-[var(--fg)]"
            >
              Tutup
            </button>
          </div>

          {/* Pesan */}
          <div
            ref={listRef}
            aria-live="polite"
            className="flex-1 space-y-2.5 overflow-y-auto px-4 py-3.5"
          >
            {msgs.length === 0 && !pending && (
              <p className="py-6 text-center text-xs text-[var(--fg-soft)]">
                Tanyakan apa saja tentang program, harga, atau cara belajar.
              </p>
            )}
            {msgs.map((m) => (
              <div
                key={m.id}
                className={cn(
                  'whitespace-pre-line px-3.5 py-2.5 text-sm leading-[1.65]',
                  m.role === 'user'
                    ? 'ml-auto max-w-[85%] rounded-xl rounded-br-sm bg-[var(--chip)] font-medium text-[var(--accent)]'
                    : 'mr-auto max-w-[90%] rounded-xl rounded-bl-sm bg-[var(--bg-soft)] text-[var(--fg)]',
                )}
              >
                {m.text}
              </div>
            ))}
            {pending && (
              <div className="mr-auto rounded-xl rounded-bl-sm bg-[var(--bg-soft)] px-3.5 py-2.5 text-sm text-[var(--fg-soft)]">
                Menyusun jawaban…
              </div>
            )}
          </div>

          {/* Input + tombol kirim (icon saja) */}
          <div className="flex items-center gap-2 border-t border-[var(--line)] px-4 py-3.5">
            <input
              ref={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && send()}
              placeholder="Tanyakan harga, jadwal, atau program"
              aria-label="Pertanyaan untuk asisten"
              maxLength={500}
              className="h-11 min-w-0 flex-1 rounded-lg border border-[var(--line-strong)] bg-[var(--card)] px-3.5 text-sm outline-none transition placeholder:text-[var(--fg-soft)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/40"
            />
            <button
              type="button"
              onClick={send}
              disabled={text.trim().length < 2 || pending}
              aria-label="Kirim pertanyaan"
              className="grid size-11 shrink-0 place-items-center rounded-lg bg-[var(--accent)] text-white transition hover:bg-[var(--accent-hard)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--card)] disabled:opacity-50"
            >
              <ChevronRight aria-hidden className="size-5" />
            </button>
          </div>
        </div>
      )}
    </>,
    document.body,
  );
}
