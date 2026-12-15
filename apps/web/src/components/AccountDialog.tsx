import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronRight,
  ClipboardCheck,
  Lock,
  LogOut,
  Moon,
  Receipt,
  Star,
  Sun,
  UserRound,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Dialog, DialogCloseBtn } from './ui/Dialog.js';
import { PasswordForm, ProfilForm } from './ProfileForms.js';
import { useAuthStore } from '../lib/auth-store.js';
import { useTheme } from '../lib/theme.js';
import { cn, errMsg, formatIDR } from '../lib/utils.js';
import {
  deleteReview,
  myEnrollments,
  myGrades,
  myPayments,
  myReviews,
  type GradeRowDto,
  type MyReviewRow,
} from '../lib/api.js';
import { ChartCard } from './ui/ChartCard.js';
import { DataTable } from './ui/DataTable.js';
import { Stamp } from './ui/Stamp.js';
import { Button } from './ui/inputs.js';
import { toast } from '../lib/toast.js';

const itemCls = (isActive: boolean) =>
  cn(
    'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
    isActive
      ? 'bg-[var(--accent)]/15 font-semibold text-[var(--accent-hard)]'
      : 'text-[var(--fg-soft)] hover:bg-[var(--bg-soft)] hover:text-[var(--fg)]',
  );

type SectionKey = 'profil' | 'keamanan' | 'nilai' | 'ulasan' | 'pesanan';

/** Dialog akun: profil/keamanan + (untuk siswa) nilai, ulasan, pesanan dipindahkan ke modal. */
export function AccountDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const { mode, toggle } = useTheme();
  const navigate = useNavigate();
  const [section, setSection] = useState<SectionKey>('profil');
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setSection('profil');
  }

  const sections: Array<{
    key: SectionKey;
    label: string;
    icon: LucideIcon;
    studentOnly?: boolean;
  }> = [
    { key: 'profil', label: 'Profil Saya', icon: UserRound },
    { key: 'keamanan', label: 'Keamanan', icon: Lock },
    { key: 'nilai', label: 'Nilai Saya', icon: ClipboardCheck, studentOnly: true },
    { key: 'ulasan', label: 'Ulasan', icon: Star, studentOnly: true },
    { key: 'pesanan', label: 'Riwayat Pesanan', icon: Receipt, studentOnly: true },
  ];
  const visible = sections.filter((s) => !s.studentOnly || user?.role === 'student');
  const active = visible.find((s) => s.key === section) ?? visible[0];

  return (
    <Dialog open={open} onClose={onClose}>
      <aside className="hidden w-56 shrink-0 flex-col border-r border-[var(--line)] bg-[var(--card)] p-3 md:flex">
        <p className="px-2.5 pb-2 pt-1 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--fg-soft)]">
          Akun
        </p>
        <nav className="flex-1 space-y-0.5 overflow-y-auto">
          {visible.map((s) => (
            <button
              key={s.key}
              onClick={() => setSection(s.key)}
              className={itemCls(section === s.key)}
            >
              <s.icon aria-hidden className="size-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate">{s.label}</span>
            </button>
          ))}
        </nav>
        <div className="space-y-0.5 border-t border-[var(--line)] pt-2">
          <button onClick={toggle} className={itemCls(false)}>
            {mode === 'dark' ? (
              <Sun aria-hidden className="size-4 shrink-0" />
            ) : (
              <Moon aria-hidden className="size-4 shrink-0" />
            )}
            <span className="min-w-0 flex-1 truncate">
              Mode {mode === 'dark' ? 'Terang' : 'Gelap'}
            </span>
            <span className="font-mono text-[9px] uppercase tracking-widest text-[var(--fg-soft)]">
              {mode === 'dark' ? 'GELAP' : 'TERANG'}
            </span>
          </button>
          <button
            onClick={() => {
              onClose();
              navigate('/');
              logout();
            }}
            className={cn(itemCls(false), 'text-[var(--stamp)] hover:text-[var(--stamp)]')}
          >
            <LogOut aria-hidden className="size-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate">Keluar</span>
          </button>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-[var(--line)] px-4">
          <nav
            className="flex min-w-0 items-center gap-1.5 text-sm"
            aria-label="Navigasi dialog akun"
          >
            <span className="hidden text-[var(--fg-soft)] sm:block">Akun</span>
            <ChevronRight
              aria-hidden
              className="hidden size-4 shrink-0 text-[var(--fg-soft)] sm:block"
            />
            <span className="truncate font-semibold">{active?.label}</span>
          </nav>
          <DialogCloseBtn onClose={onClose} />
        </header>

        <div className="flex shrink-0 gap-2 overflow-x-auto border-b border-[var(--line)] px-4 py-2 md:hidden">
          {visible.map((s) => (
            <button
              key={s.key}
              onClick={() => setSection(s.key)}
              className={cn(
                'min-h-11 shrink-0 rounded-lg px-3.5 py-2 font-mono text-[11px] font-bold uppercase tracking-[0.14em] transition',
                section === s.key
                  ? 'bg-[var(--accent)]/15 font-bold text-[var(--accent-hard)]'
                  : 'text-[var(--fg-soft)] hover:bg-[var(--bg-soft)]',
              )}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {section === 'profil' && <ProfilForm />}
          {section === 'keamanan' && <PasswordForm />}
          {section === 'nilai' && <NilaiSection />}
          {section === 'ulasan' && <UlasanSection onClose={onClose} />}
          {section === 'pesanan' && <PesananSection />}
        </div>
      </main>
    </Dialog>
  );
}

const tanggal = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';

function NilaiSection() {
  const grades = useQuery({ queryKey: ['my-grades'], queryFn: myGrades });
  const stampFor = (g: GradeRowDto): { tone: 'terbit' | 'review' | 'ditolak'; label: string } =>
    g.status === 'graded' || g.status === 'auto'
      ? {
          tone: g.passed === false ? 'ditolak' : 'terbit',
          label: g.passed === false ? 'Belum Lulus' : 'Lulus',
        }
      : { tone: 'review', label: 'Menunggu Nilai' };
  if (grades.isLoading) return <div className="h-32 animate-pulse rounded bg-[var(--bg-soft)]" />;
  if ((grades.data?.length ?? 0) === 0)
    return (
      <p className="text-sm text-[var(--fg-soft)]">
        Belum ada nilai. Ikuti kuis dan kumpulkan tugas di halaman belajar.
      </p>
    );
  return (
    <ChartCard className="px-4 py-4">
      <DataTable
        minW="min-w-[680px]"
        zebra
        rows={grades.data ?? []}
        rowKey={(g) => `${g.kind}-${g.courseId}-${g.title}-${g.submittedAt ?? ''}`}
        columns={[
          {
            key: 'title',
            header: 'Judul',
            render: (g) => (
              <span className="block max-w-60">
                <span className="block truncate font-semibold">{g.title}</span>
                <span className="block truncate font-mono text-[10px] text-[var(--fg-soft)]">
                  {g.kind === 'quiz' ? 'KUIS' : 'TUGAS'} · {g.courseTitle}
                </span>
              </span>
            ),
          },
          {
            key: 'status',
            header: 'Status',
            render: (g) => <Stamp tone={stampFor(g).tone}>{stampFor(g).label}</Stamp>,
          },
          {
            key: 'score',
            header: 'Nilai',
            headerClassName: 'text-right',
            cellClassName: 'text-right',
            render: (g) => (
              <span className="font-mono text-xs font-bold">
                {g.score ?? '—'}
                <span className="text-[var(--fg-soft)]">/{g.maxScore}</span>
              </span>
            ),
          },
          {
            key: 'feedback',
            header: 'Umpan Balik',
            render: (g) => (
              <span className="block max-w-48 truncate text-xs text-[var(--fg-soft)]">
                {g.feedback ?? '—'}
              </span>
            ),
          },
          {
            key: 'date',
            header: 'Tanggal',
            headerClassName: 'text-right',
            cellClassName: 'text-right',
            render: (g) => (
              <span className="font-mono text-[11px] text-[var(--fg-soft)]">
                {g.submittedAt
                  ? new Date(g.submittedAt).toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'short',
                    })
                  : '—'}
              </span>
            ),
          },
        ]}
      />
    </ChartCard>
  );
}

function Stars({ n }: { n: number }) {
  return (
    <span className="tracking-[0.15em] text-amber-500" aria-label={`Rating ${n} dari 5`}>
      {'★'.repeat(n)}
      <span className="text-[var(--line-strong)]">{'★'.repeat(5 - n)}</span>
    </span>
  );
}

function UlasanSection({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const enrolled = useQuery({ queryKey: ['my-enrollments'], queryFn: () => myEnrollments(1, 50) });
  const reviews = useQuery({ queryKey: ['my-reviews'], queryFn: myReviews });
  const del = useMutation({
    mutationFn: (id: string) => deleteReview(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-reviews'] });
      toast.success('Ulasan dihapus.');
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const reviewedIds = useMemo(
    () => new Set((reviews.data ?? []).map((r) => r.courseId)),
    [reviews.data],
  );
  const belum = (enrolled.data?.items ?? []).filter(
    (r) => !reviewedIds.has(r.course.id) && (!r.course.status || r.course.status === 'published'),
  );
  if (enrolled.isLoading || reviews.isLoading)
    return <div className="h-32 animate-pulse rounded bg-[var(--bg-soft)]" />;
  return (
    <div className="space-y-6">
      <div>
        <h3 className="mb-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--fg-soft)]">
          Belum Diulas ({belum.length})
        </h3>
        {belum.length === 0 ? (
          <p className="text-sm text-[var(--fg-soft)]">Semua kursus sudah diulas. 🙏</p>
        ) : (
          <div className="space-y-2">
            {belum.map((r) => (
              <div
                key={r.enrollment.id}
                className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--line)] px-4 py-3 text-sm"
              >
                <span className="min-w-0 flex-1 truncate font-semibold">{r.course.title}</span>
                <Link to={`/courses/${r.course.slug}`} onClick={onClose}>
                  <Button size="sm" className="text-xs">
                    Beri Ulasan
                  </Button>
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
      <div>
        <h3 className="mb-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--fg-soft)]">
          Ulasan Saya
        </h3>
        {(reviews.data?.length ?? 0) === 0 ? (
          <p className="text-sm text-[var(--fg-soft)]">Belum ada ulasan yang ditulis.</p>
        ) : (
          <ul className="space-y-3">
            {reviews.data?.map((r: MyReviewRow) => (
              <li key={r.id} className="rounded-lg border border-[var(--line)] px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    to={`/courses/${r.courseSlug}`}
                    onClick={onClose}
                    className="min-w-0 flex-1 truncate text-sm font-bold hover:text-[var(--accent)]"
                  >
                    {r.courseTitle}
                  </Link>
                  <Stars n={r.rating} />
                  <span className="font-mono text-[10px] text-[var(--fg-soft)]">
                    {tanggal(r.createdAt)}
                  </span>
                  <button
                    onClick={() => del.mutate(r.id)}
                    disabled={del.isPending}
                    className="font-mono text-[10px] text-[var(--stamp)] underline"
                  >
                    hapus
                  </button>
                </div>
                {r.review && (
                  <p className="mt-2 text-sm leading-relaxed text-[var(--fg-soft)]">{r.review}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// Key harus cocok dengan status API: pending | settlement | expire | cancel | deny | refund
const PAY_STAMP: Record<string, 'terbit' | 'review' | 'ditolak' | 'draft'> = {
  settlement: 'terbit',
  pending: 'review',
  expire: 'ditolak',
  cancel: 'ditolak',
  deny: 'ditolak',
  refund: 'review',
};

function PesananSection() {
  const payments = useQuery({ queryKey: ['my-payments'], queryFn: myPayments });
  if (payments.isLoading) return <div className="h-32 animate-pulse rounded bg-[var(--bg-soft)]" />;
  if ((payments.data?.items.length ?? 0) === 0)
    return (
      <p className="text-sm text-[var(--fg-soft)]">
        Belum ada transaksi. Kursus gratis tidak muncul di sini.
      </p>
    );
  return (
    <ChartCard className="px-4 py-4">
      <DataTable
        minW="min-w-[620px]"
        zebra
        rows={payments.data?.items ?? []}
        rowKey={(p) => p.id}
        columns={[
          {
            key: 'product',
            header: 'Produk',
            render: (p) => (
              <span className="block max-w-56">
                <span className="block truncate font-semibold">{p.courseTitle ?? 'Kursus'}</span>
                <span className="block truncate font-mono text-[10px] text-[var(--fg-soft)]">
                  {p.orderId}
                </span>
              </span>
            ),
          },
          {
            key: 'date',
            header: 'Tanggal',
            render: (p) => (
              <span className="font-mono text-xs">{tanggal(p.createdAt ?? p.settledAt)}</span>
            ),
          },
          {
            key: 'amount',
            header: 'Jumlah',
            headerClassName: 'text-right',
            cellClassName: 'text-right',
            render: (p) => (
              <span className="font-mono text-xs font-bold">{formatIDR(p.grossAmount)}</span>
            ),
          },
          {
            key: 'type',
            header: 'Metode',
            render: (p) => (
              <span className="font-mono text-[10px] uppercase">{p.paymentType ?? '—'}</span>
            ),
          },
          {
            key: 'status',
            header: 'Status',
            render: (p) => <Stamp tone={PAY_STAMP[p.status] ?? 'review'}>{p.status}</Stamp>,
          },
        ]}
      />
    </ChartCard>
  );
}
