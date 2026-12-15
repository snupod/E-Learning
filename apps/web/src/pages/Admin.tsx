import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import {
  ArrowRight,
  Award,
  Ban,
  Bot,
  ClipboardCheck,
  Eye,
  EyeOff,
  FileText,
  LayoutDashboard,
  Newspaper,
  Plus,
  ScrollText,
  Star,
  Tags,
  Ticket,
  Trash2,
  UserRoundCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  adminListUsers,
  adminUpdateUser,
  adminCreateUser,
  adminListPayments,
  adminListCourses,
  adminApproveCourse,
  adminRejectCourse,
  setCourseFeatured,
  adminCreateCategory,
  adminDeleteCategory,
  adminListCoupons,
  adminCreateCoupon,
  adminUpdateCoupon,
  adminDeleteCoupon,
  adminListCertificates,
  adminListAuditLogs,
  adminListPages,
  adminUpsertPage,
  adminListArticles,
  adminDeleteArticle,
  adminGetAiPricing,
  adminUpdateAiPricing,
  listCategories,
} from '../lib/api.js';
import type {
  AdminCertificateRow,
  AdminCouponRow,
  AdminUserRow,
  AuditLogRow,
  SitePageSlug,
  AiPricingSettingsDto,
  AiSubscriptionPlanDto,
  AiTopupProductDto,
  MentorCourseCard,
} from '../lib/api.js';
import { DashboardSidebar, PanelHeader } from '../components/DashboardSidebar.js';
import { ChartCard } from '../components/ui/ChartCard.js';
import { DataTable } from '../components/ui/DataTable.js';
import { Stamp } from '../components/ui/Stamp.js';
import { Button, Input, Label, Select, Textarea } from '../components/ui/inputs.js';
import {
  Select as SelectPro,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select.js';
import { SkeletonRows } from './Belajar.js';
import type { LucideIcon } from 'lucide-react';
import { cn, errMsg, formatIDR } from '../lib/utils.js';
import { toast } from '../lib/toast.js';
import { confirmDialog } from '../components/ui/ConfirmDialog.js';
import { useLocation, useNavigate } from 'react-router';

type Tab =
  | 'dashboard'
  | 'review'
  | 'users'
  | 'categories'
  | 'coupons'
  | 'pendapatan'
  | 'certificates'
  | 'audit'
  | 'pages'
  | 'articles'
  | 'ai-pricing';

const TABS: Array<{ id: Tab; label: string; icon: LucideIcon; to: string; group: string }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, to: '/admin', group: 'Utama' },
  {
    id: 'review',
    label: 'Review Kursus',
    icon: ClipboardCheck,
    to: '/admin/review',
    group: 'Utama',
  },
  { id: 'users', label: 'Pengguna', icon: Users, to: '/admin/pengguna', group: 'Pengguna' },
  {
    id: 'pendapatan',
    label: 'Pendapatan',
    icon: Wallet,
    to: '/admin/pendapatan',
    group: 'Keuangan',
  },
  { id: 'coupons', label: 'Kupon', icon: Ticket, to: '/admin/kupon', group: 'Keuangan' },
  { id: 'categories', label: 'Kategori', icon: Tags, to: '/admin/kategori', group: 'Konten' },
  { id: 'pages', label: 'Halaman', icon: FileText, to: '/admin/halaman', group: 'Konten' },
  { id: 'articles', label: 'Artikel', icon: Newspaper, to: '/admin/artikel', group: 'Konten' },
  {
    id: 'certificates',
    label: 'Sertifikat',
    icon: Award,
    to: '/admin/sertifikat',
    group: 'Konten',
  },
  { id: 'audit', label: 'Audit Log', icon: ScrollText, to: '/admin/audit', group: 'Sistem' },
  { id: 'ai-pricing', label: 'Harga AI', icon: Bot, to: '/admin/ai-pricing', group: 'Sistem' },
];

export function AdminDashboard() {
  // Tab aktif ditentukan dari URL — refresh/back/bookmark bekerja normal.
  const location = useLocation();
  const navigate = useNavigate();
  const tab: Tab = (() => {
    const clean = location.pathname.replace(/\/+$/, '') || '/admin';
    return TABS.find((t) => t.to === clean)?.id ?? 'dashboard';
  })();
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <DashboardSidebar
        caption="Panel Admin"
        items={TABS.map((t) => ({
          key: t.id,
          label: t.label,
          icon: t.icon,
          to: t.to,
          group: t.group,
        }))}
        activeKey={tab}
        onSelect={(key) => {
          const item = TABS.find((t) => t.id === key);
          if (item) navigate(item.to);
        }}
      />
      <div className="min-w-0 flex-1">
        <PanelHeader
          caption="Panel Admin"
          activeLabel={TABS.find((t) => t.id === tab)?.label ?? 'Panel'}
        />
        <div className="w-full px-4 py-8 lg:px-8 lg:py-10">
          <div>
            {tab === 'dashboard' && <TabDashboard />}
            {tab === 'review' && <TabReview />}
            {tab === 'users' && <TabUsers />}
            {tab === 'categories' && <TabCategories />}
            {tab === 'coupons' && <TabCoupons />}
            {tab === 'pendapatan' && <TabRevenue />}
            {tab === 'certificates' && <TabCertificates />}
            {tab === 'audit' && <TabAudit />}
            {tab === 'pages' && <TabPages />}
            {tab === 'articles' && <TabArticles />}
            {tab === 'ai-pricing' && <TabAiPricing />}
          </div>
        </div>
      </div>
    </div>
  );
}

const STATUS_LABEL: Record<'pending_review' | 'draft' | 'published' | 'rejected', string> = {
  pending_review: 'Menunggu Peninjauan',
  draft: 'Draf',
  published: 'Terbit',
  rejected: 'Ditolak',
};

function TabReview() {
  const qc = useQueryClient();
  // Filter status ala tabel Pengguna (select) — tanpa opsi Draf.
  const [status, setStatus] = useState<'all' | 'pending_review' | 'published' | 'rejected'>('all');
  const list = useQuery({
    queryKey: ['admin-courses', status],
    queryFn: () =>
      adminListCourses({
        status: status === 'all' ? undefined : status,
        limit: 50,
      }),
  });
  const approve = useMutation({
    mutationFn: (id: string) => adminApproveCourse(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-courses'] });
      toast.success('Kursus disetujui dan langsung terbit.');
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const featured = useMutation({
    mutationFn: (p: { id: string; featured: boolean }) => setCourseFeatured(p.id, p.featured),
    onSuccess: (_d, p) => {
      qc.invalidateQueries({ queryKey: ['admin-courses'] });
      toast.success(
        p.featured
          ? 'Kursus ditandai sebagai Program Unggulan.'
          : 'Tanda Program Unggulan dilepas.',
      );
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const [noteFor, setNoteFor] = useState<MentorCourseCard | null>(null);
  const [note, setNote] = useState('');
  // Modal tolak 2 langkah: 1 = tulis catatan, 2 = konfirmasi terakhir.
  const [noteStep, setNoteStep] = useState<1 | 2>(1);
  const reject = useMutation({
    mutationFn: (p: { id: string; note: string }) => adminRejectCourse(p.id, p.note),
    onSuccess: () => {
      setNoteFor(null);
      setNote('');
      setNoteStep(1);
      qc.invalidateQueries({ queryKey: ['admin-courses'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const closeNoteModal = () => {
    setNoteFor(null);
    setNote('');
    setNoteStep(1);
  };

  // Halaman review tidak pernah menampilkan draf — draf bukan urusan admin review.
  const rawItems = (list.data?.items ?? []).filter((c) => c.status !== 'draft');
  const stampTone = (s: string) =>
    s === 'published'
      ? 'terbit'
      : s === 'rejected'
        ? 'ditolak'
        : s === 'pending_review'
          ? 'review'
          : 'draft';

  return (
    <div className="space-y-4">
      {/* Modal tolak 2 langkah: catatan → konfirmasi */}
      {noteFor && (
        <AdminModal
          open
          onClose={closeNoteModal}
          title={`Tolak Kursus "${noteFor.title}"`}
          subtitle={
            noteStep === 1
              ? 'LANGKAH 1 DARI 2 — TULIS CATATAN REVISI'
              : 'LANGKAH 2 DARI 2 — KONFIRMASI PENOLAKAN'
          }
        >
          {noteStep === 1 ? (
            <div className="space-y-3">
              <div>
                <Label>CATATAN PENOLAKAN (MIN 5 KARAKTER)</Label>
                <TextareaTight
                  value={note}
                  onChange={setNote}
                  placeholder="Sebutkan yang perlu direvisi…"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" className="text-xs" onClick={closeNoteModal}>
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
            <div className="space-y-3">
              <p className="rounded-lg border border-[var(--stamp)]/40 bg-[var(--stamp)]/10 px-3 py-2 text-sm">
                Kursus <b>{noteFor.title}</b> akan ditolak dan kembali ke mentor untuk direvisi.
                Lanjutkan?
              </p>
              <div>
                <Label>CATATAN YANG DIKIRIM</Label>
                <p className="whitespace-pre-wrap rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-sm">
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
                  onClick={() => reject.mutate({ id: noteFor.id, note })}
                  disabled={reject.isPending}
                >
                  {reject.isPending ? 'Mengirim…' : 'Ya, Tolak Kursus'}
                </Button>
              </div>
            </div>
          )}
        </AdminModal>
      )}

      {list.isLoading ? (
        <SkeletonRows />
      ) : (
        <DataTable
          title="Antrean Kursus"
          headerActions={
            <SelectPro value={status} onValueChange={(v) => setStatus(v as typeof status)}>
              <SelectTrigger size="md" className="w-40" aria-label="Filter status kursus">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Status</SelectItem>
                <SelectItem value="pending_review">Menunggu Peninjauan</SelectItem>
                <SelectItem value="published">Terbit</SelectItem>
                <SelectItem value="rejected">Ditolak</SelectItem>
              </SelectContent>
            </SelectPro>
          }
          skin="adminlte"
          searchable
          searchPlaceholder="Cari judul kursus..."
          paginated
          minW="min-w-[860px]"
          emptyMessage="Tidak ada kursus pada filter ini."
          rows={rawItems}
          rowKey={(c) => c.id}
          columns={[
            {
              key: 'course',
              header: 'Kursus',
              headerClassName: 'text-center',
              searchValue: (c) => `${c.title} ${c.mentorName} ${c.categoryName}`,
              render: (c) => (
                <div className="grid min-w-0 leading-tight">
                  <span className="truncate font-semibold">{c.title}</span>
                  <span className="truncate font-mono text-[11px] text-[var(--fg-soft)]">
                    {c.mentorName} · {c.categoryName}
                  </span>
                  {c.status === 'rejected' && c.rejectionNote && (
                    <span className="mt-1 line-clamp-2 text-[11px] text-[var(--stamp)]">
                      Catatan: {c.rejectionNote}
                    </span>
                  )}
                </div>
              ),
            },
            {
              key: 'summary',
              header: 'Ringkasan',
              headerClassName: 'text-center',
              searchValue: (c) => c.summary ?? '',
              render: (c) => (
                <span className="line-clamp-2 block max-w-xs text-xs text-[var(--fg-soft)]">
                  {c.summary}
                </span>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              headerClassName: 'text-center',
              cellClassName: 'text-center',
              render: (c) => (
                <Stamp tone={stampTone(c.status)}>
                  {STATUS_LABEL[c.status as keyof typeof STATUS_LABEL] ?? c.status}
                </Stamp>
              ),
            },
            {
              key: 'pendaftar',
              header: 'Pendaftar',
              headerClassName: 'text-center',
              cellClassName: 'text-center',
              render: (c) => <span className="font-mono text-xs">{c.studentsCount}</span>,
            },
            {
              key: 'harga',
              header: 'Harga',
              headerClassName: 'text-center',
              cellClassName: 'text-center',
              render: (c) => (
                <span className="whitespace-nowrap font-mono text-xs font-semibold">
                  {c.isFree ? 'GRATIS' : formatIDR(c.price)}
                </span>
              ),
            },
            {
              key: 'aksi',
              header: 'Aksi',
              headerClassName: 'text-center',
              cellClassName: 'text-center',
              render: (c) => (
                <div className="flex items-center justify-center gap-1.5 whitespace-nowrap">
                  <Link to={`/belajar/${c.id}?preview=1`}>
                    <Button variant="outline" className="text-xs">
                      Pratinjau
                    </Button>
                  </Link>
                  {/* "Jadikan Unggulan" hanya relevan untuk kursus TERBIT
                      (yang tampil di section Program Unggulan landing). */}
                  {c.status === 'published' && (
                    <Button
                      variant={c.featured ? 'violet' : 'outline'}
                      className="text-xs"
                      onClick={() => featured.mutate({ id: c.id, featured: !c.featured })}
                      disabled={featured.isPending}
                      title={
                        c.featured
                          ? 'Lepas dari Program Unggulan'
                          : 'Tampilkan di Program Unggulan (landing)'
                      }
                    >
                      <Star className={`h-3.5 w-3.5 ${c.featured ? 'fill-current' : ''}`} />{' '}
                      {c.featured ? 'Unggulan' : 'Jadikan Unggulan'}
                    </Button>
                  )}
                  {c.status === 'pending_review' && (
                    <>
                      <Button
                        onClick={async () => {
                          if (
                            await confirmDialog({
                              title: `Setujui kursus "${c.title}"?`,
                              message:
                                'Kursus yang disetujui langsung terbit dan dapat dibeli/diakses siswa.',
                              confirmText: 'Setujui',
                            })
                          ) {
                            approve.mutate(c.id);
                          }
                        }}
                        disabled={approve.isPending}
                        className="text-xs"
                      >
                        {approve.isPending ? '…' : 'Setujui'}
                      </Button>
                      <Button variant="violet" onClick={() => setNoteFor(c)} className="text-xs">
                        Tolak
                      </Button>
                    </>
                  )}
                </div>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}

/** Modal Box generic untuk panel admin */
function AdminModal({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] grid place-items-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={cn(
          'relative z-10 my-auto w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--line-strong)] bg-[var(--card)] p-6 shadow-2xl',
          'animate-in fade-in zoom-in-95 duration-150',
        )}
      >
        <div className="mb-4 flex items-start justify-between gap-4 border-b border-[var(--line)] pb-4">
          <div>
            <h3 className="text-base font-extrabold text-[var(--fg)]">{title}</h3>
            {subtitle && (
              <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-[var(--fg-soft)]">
                {subtitle}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[var(--fg-soft)] transition hover:bg-[var(--bg-soft)] hover:text-[var(--fg)]"
          >
            <X className="size-4" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

const ROLE_LABEL: Record<AdminUserRow['role'], string> = {
  student: 'Peserta',
  mentor: 'Mentor',
  admin: 'Admin',
};

/** Input password tersembunyi dengan icon mata untuk toggle show/hide. */
function PasswordInput({
  value,
  onChange,
  placeholder,
  autoComplete,
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  autoComplete?: string;
  id?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className="pr-11"
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? 'Sembunyikan password' : 'Tampilkan password'}
        aria-pressed={show}
        className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-[var(--fg-soft)] transition hover:bg-[var(--bg-soft)] hover:text-[var(--fg)]"
      >
        {show ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
      </button>
    </div>
  );
}

/** Nilai password yang tampil tersembunyi (default) dengan icon mata yang sama untuk toggle. */
function MaskedPassword({ value }: { value: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="flex h-11 items-center justify-between gap-2 rounded-lg border border-[var(--line-strong)] bg-[var(--card)] px-3.5">
      <span className="truncate font-mono text-sm text-[var(--fg)]">
        {show ? value : '•'.repeat(Math.max(value.length, 8))}
      </span>
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? 'Sembunyikan password' : 'Tampilkan password'}
        aria-pressed={show}
        className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-[var(--fg-soft)] transition hover:bg-[var(--bg-soft)] hover:text-[var(--fg)]"
      >
        {show ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
      </button>
    </div>
  );
}

/** Baris ringkasan pada halaman konfirmasi penambahan pengguna. */
function ReviewRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
        {label}
      </span>
      <p className={cn('truncate text-sm font-semibold text-[var(--fg)]', mono && 'font-mono')}>
        {value}
      </p>
    </div>
  );
}

function CreateUserModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  // Dua langkah: 1 = form pengisian, 2 = halaman konfirmasi sebelum akun dibuat.
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [role, setRole] = useState<'mentor' | 'student'>('mentor');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!open) {
      setMsg('');
      setStep(1);
    }
  }, [open]);

  const create = useMutation({
    mutationFn: () => adminCreateUser({ name: name.trim(), email: email.trim(), password, role }),
    onSuccess: (u) => {
      toast.success(`Akun dibuat: ${u.name} (${u.email}) — peran ${u.role}.`);
      setStep(1);
      setName('');
      setEmail('');
      setPassword('');
      setConfirm('');
      setRole('mentor');
      onCreated();
      onClose();
    },
    onError: (e) => setMsg(errMsg(e)),
  });

  const emailValid = /.+@.+\..+/.test(email.trim());
  const valid =
    name.trim().length >= 2 && emailValid && password.length >= 8 && password === confirm;

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title={step === 1 ? 'Tambah Pengguna Baru' : 'Konfirmasi Penambahan Pengguna'}
      subtitle={
        step === 1 ? 'BUAT AKUN MENTOR ATAU PESERTA' : 'PERIKSA DETAIL AKUN SEBELUM DIBUAT'
      }
    >
      {step === 1 ? (
        <div className="space-y-4">
          <div>
            <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
              Nama Lengkap
            </span>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="dr. Budi Santoso"
            />
          </div>
          <div>
            <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
              Email
            </span>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="budi@medivista.ac.id"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                Password
              </span>
              <PasswordInput
                value={password}
                onChange={setPassword}
                placeholder="min. 8 karakter"
                autoComplete="new-password"
              />
            </div>
            <div>
              <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                Konfirmasi Password
              </span>
              <PasswordInput
                value={confirm}
                onChange={setConfirm}
                placeholder="ulangi password"
                autoComplete="new-password"
              />
            </div>
          </div>
          {confirm && password !== confirm && (
            <p className="font-mono text-xs text-[var(--accent-hard)]">
              Konfirmasi belum sama dengan password.
            </p>
          )}
          <div>
            <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
              Peran
            </span>
            <Select value={role} onChange={(e) => setRole(e.target.value as 'mentor' | 'student')}>
              <option value="mentor" className="bg-[var(--card)] text-[var(--fg)]">
                Mentor
              </option>
              <option value="student" className="bg-[var(--card)] text-[var(--fg)]">
                Peserta
              </option>
            </Select>
          </div>

          {msg && <p className="font-mono text-xs text-[var(--accent-hard)]">{msg}</p>}

          <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] pt-4">
            <Button type="button" variant="ghost" onClick={onClose} className="text-xs">
              Batal
            </Button>
            <Button onClick={() => setStep(2)} disabled={!valid} className="text-xs">
              Lanjut
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-4">
            <ReviewRow label="Nama" value={name.trim()} />
            <ReviewRow label="Email" value={email.trim()} mono />
            <div className="min-w-0">
              <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                Password
              </span>
              <MaskedPassword value={password} />
            </div>
            <ReviewRow label="Peran" value={ROLE_LABEL[role]} />
          </div>

          {msg && <p className="font-mono text-xs text-[var(--accent-hard)]">{msg}</p>}

          <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] pt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setStep(1)}
              disabled={create.isPending}
              className="text-xs"
            >
              Kembali
            </Button>
            <Button onClick={() => create.mutate()} disabled={create.isPending} className="text-xs">
              {create.isPending ? 'Membuat…' : 'Konfirmasi & Buat Akun'}
            </Button>
          </div>
        </div>
      )}
    </AdminModal>
  );
}

/** Modal konfirmasi perubahan peran pengguna yang sudah ada. */
function ConfirmRoleModal({
  target,
  next,
  pending,
  onClose,
  onConfirm,
}: {
  target: AdminUserRow;
  next: AdminUserRow['role'];
  pending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const danger = next === 'admin';
  return (
    <AdminModal
      open
      onClose={onClose}
      title="Konfirmasi Perubahan Peran"
      subtitle="PERAN LAMA → PERAN BARU"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-3.5">
          <span
            aria-hidden
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--chip)] font-mono text-[10px] font-bold text-[var(--accent)]"
          >
            {userInitials(target.name)}
          </span>
          <div className="grid min-w-0 leading-tight">
            <span className="truncate font-semibold">{target.name}</span>
            <span className="truncate font-mono text-[11px] text-[var(--fg-soft)]">
              {target.email}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <Stamp tone={target.role === 'admin' ? 'ditolak' : 'draft'}>
            {ROLE_LABEL[target.role]}
          </Stamp>
          <ArrowRight aria-hidden className="size-4 shrink-0 text-[var(--fg-soft)]" />
          <Stamp tone={danger ? 'ditolak' : 'terbit'}>{ROLE_LABEL[next]}</Stamp>
        </div>

        {danger && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300">
            Peran Admin memiliki akses penuh ke seluruh panel — pastikan Anda yakin sebelum
            melanjutkan.
          </p>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] pt-4">
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            disabled={pending}
            className="text-xs"
          >
            Batal
          </Button>
          <Button
            onClick={onConfirm}
            disabled={pending}
            className={cn('text-xs', danger && '!bg-rose-600 hover:!bg-rose-500')}
          >
            {pending ? 'Menyimpan…' : 'Ya, Ubah Peran'}
          </Button>
        </div>
      </div>
    </AdminModal>
  );
}

/** Inisial avatar pengguna: huruf pertama dari 2 kata pertama nama. */
function userInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function TabUsers() {
  const qc = useQueryClient();
  const [role, setRole] = useState<string | undefined>(undefined);
  const [modalOpen, setModalOpen] = useState(false);
  // Perubahan peran menunggu konfirmasi lewat modal sebelum dikirim ke API.
  const [roleChange, setRoleChange] = useState<{
    user: AdminUserRow;
    next: AdminUserRow['role'];
  } | null>(null);

  const list = useQuery({
    queryKey: ['admin-users', role],
    queryFn: () => adminListUsers({ role, limit: 100 }),
  });

  const patch = useMutation({
    mutationFn: (p: { id: string; body: { role?: AdminUserRow['role']; isActive?: boolean } }) =>
      adminUpdateUser(p.id, p.body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-users'] }),
  });

  const confirmRoleChange = () => {
    if (!roleChange) return;
    const { user, next } = roleChange;
    patch.mutate(
      { id: user.id, body: { role: next } },
      {
        onSuccess: () => {
          toast.success(`Peran ${user.name} diubah menjadi ${ROLE_LABEL[next]}.`);
          setRoleChange(null);
        },
        onError: (e) => {
          toast.error(errMsg(e));
          setRoleChange(null);
        },
      },
    );
  };

  const rawItems = list.data?.items ?? [];

  return (
    <div className="space-y-4">
      <CreateUserModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={() => qc.invalidateQueries({ queryKey: ['admin-users'] })}
      />

      {roleChange && (
        <ConfirmRoleModal
          target={roleChange.user}
          next={roleChange.next}
          pending={patch.isPending}
          onClose={() => setRoleChange(null)}
          onConfirm={confirmRoleChange}
        />
      )}

      {/* Filter role sebagai select — dipindah ke kepala kartu tabel, di samping pencarian */}

      {list.isLoading ? (
        <SkeletonRows />
      ) : (
        <DataTable
          title="Daftar Pengguna"
          headerActions={
            <div className="flex items-center gap-2">
              <SelectPro
                value={role ?? 'all'}
                onValueChange={(v) =>
                  setRole(v === 'all' ? undefined : (v as AdminUserRow['role']))
                }
              >
                <SelectTrigger size="md" className="w-36" aria-label="Filter peran pengguna">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Peran</SelectItem>
                  <SelectItem value="student">{ROLE_LABEL.student}</SelectItem>
                  <SelectItem value="mentor">{ROLE_LABEL.mentor}</SelectItem>
                  <SelectItem value="admin">{ROLE_LABEL.admin}</SelectItem>
                </SelectContent>
              </SelectPro>
              <Button onClick={() => setModalOpen(true)} className="text-xs">
                <Plus aria-hidden className="mr-1 inline size-3.5" /> Tambah Pengguna
              </Button>
            </div>
          }
          skin="adminlte"
          searchable
          searchPlaceholder="Cari nama/email..."
          paginated
          minW="min-w-[680px]"
          emptyMessage="Tidak ada pengguna yang cocok."
          rows={rawItems}
          rowKey={(u) => u.id}
          columns={[
            {
              key: 'user',
              header: 'Pengguna',
              headerClassName: 'text-center',
              searchValue: (u) => `${u.name} ${u.email}`,
              render: (u) => (
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--chip)] font-mono text-[10px] font-bold text-[var(--accent)]"
                  >
                    {userInitials(u.name)}
                  </span>
                  <div className="grid min-w-0 leading-tight">
                    <span className="truncate font-semibold">{u.name}</span>
                    <span className="truncate font-mono text-[11px] text-[var(--fg-soft)]">
                      {u.email}
                    </span>
                  </div>
                </div>
              ),
            },
            {
              key: 'role',
              header: 'Peran',
              headerClassName: 'text-center',
              cellClassName: 'text-center',
              render: (u) => (
                <SelectPro
                  value={u.role}
                  onValueChange={(v) => {
                    const next = v as AdminUserRow['role'];
                    if (next !== u.role) setRoleChange({ user: u, next });
                  }}
                >
                  <SelectTrigger size="sm" className="w-full" aria-label={`Ubah peran ${u.name}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="student">Peserta</SelectItem>
                    <SelectItem value="mentor">Mentor</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                  </SelectContent>
                </SelectPro>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              headerClassName: 'text-center',
              cellClassName: 'text-center',
              render: (u) =>
                u.isActive ? (
                  <Stamp tone="terbit">aktif</Stamp>
                ) : (
                  <Stamp tone="ditolak">nonaktif</Stamp>
                ),
            },
            {
              key: 'joined',
              header: 'Bergabung',
              headerClassName: 'text-center',
              cellClassName: 'text-center',
              render: (u) => (
                <span className="whitespace-nowrap text-[13px] text-[var(--fg-soft)]">
                  {new Date(u.createdAt).toLocaleDateString('id-ID', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </span>
              ),
            },
            {
              key: 'action',
              header: 'Aksi',
              headerClassName: 'text-center',
              cellClassName: 'text-center',
              render: (u) => (
                <button
                  onClick={async () => {
                    const ok = await confirmDialog(
                      u.isActive
                        ? {
                          title: `Nonaktifkan akun "${u.name}"?`,
                          message:
                            'Pengguna tidak akan bisa masuk sampai akunnya diaktifkan kembali.',
                          confirmText: 'Nonaktifkan',
                          danger: true,
                        }
                        : {
                          title: `Aktifkan akun "${u.name}"?`,
                          message: 'Pengguna akan bisa masuk dan mengakses kursus kembali.',
                          confirmText: 'Aktifkan',
                        },
                    );
                    if (ok) patch.mutate({ id: u.id, body: { isActive: !u.isActive } });
                  }}
                  className={cn(
                    'inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] transition',
                    u.isActive
                      ? 'border-rose-500/40 text-rose-500 hover:border-rose-500 hover:bg-rose-500/10 dark:text-rose-300'
                      : 'border-emerald-500/40 text-emerald-600 hover:border-emerald-500 hover:bg-emerald-500/10 dark:text-emerald-300',
                  )}
                >
                  {u.isActive ? (
                    <>
                      <Ban aria-hidden className="size-3.5" />
                      Nonaktifkan
                    </>
                  ) : (
                    <>
                      <UserRoundCheck aria-hidden className="size-3.5" />
                      Aktifkan
                    </>
                  )}
                </button>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}

function CreateCategoryModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [name, setName] = useState('');
  const create = useMutation({
    mutationFn: () => adminCreateCategory(name.trim()),
    onSuccess: () => {
      setName('');
      toast.success('Kategori berhasil dibuat.');
      onCreated();
      onClose();
    },
    onError: (e) => {
      const msg = (e as { response?: { data?: { message?: string | string[] } } })?.response?.data
        ?.message;
      const detail = Array.isArray(msg) ? msg.join('; ') : msg;
      toast.error(detail || 'Kategori gagal dibuat (nama serupa?)');
    },
  });

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title="Tambah Kategori"
      subtitle="MASUKKAN NAMA KATEGORI BARU"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim().length >= 2 && !create.isPending) create.mutate();
        }}
        className="space-y-4"
      >
        <div>
          <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
            Nama Kategori
          </span>
          <Input
            placeholder="Nama kategori baru..."
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
            aria-label="Nama kategori baru"
            minLength={2}
          />
          {name.trim().length > 0 && name.trim().length < 2 && (
            <p className="mt-2 text-xs text-red-400">Nama kategori minimal 2 karakter.</p>
          )}
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} className="text-xs">
            Batal
          </Button>
          <Button
            type="submit"
            disabled={name.trim().length < 2 || create.isPending}
            className="text-xs"
          >
            {create.isPending ? 'Menyimpan…' : '+ Tambah Kategori'}
          </Button>
        </div>
      </form>
    </AdminModal>
  );
}

function TabCategories() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['cats'], queryFn: listCategories });
  const [modalOpen, setModalOpen] = useState(false);
  const del = useMutation({
    mutationFn: (id: string) => adminDeleteCategory(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cats'] }),
  });

  return (
    <div className="space-y-4">
      <CreateCategoryModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={() => qc.invalidateQueries({ queryKey: ['cats'] })}
      />
      {list.data && (
        <DataTable
          title="Daftar Kategori"
          headerActions={
            <Button onClick={() => setModalOpen(true)} className="text-xs">
              <Plus aria-hidden className="mr-1 inline size-3.5" /> Tambah Kategori
            </Button>
          }
          skin="adminlte"
          searchable
          searchPlaceholder="Cari…"
          paginated
          minW="min-w-[520px]"
          emptyMessage="Belum ada kategori."
          rows={list.data}
          rowKey={(c) => c.id}
          columns={[
            {
              key: 'name',
              header: 'Kategori',
              headerClassName: 'text-center',
              searchValue: (c) => c.name,
              render: (c) => <span className="font-semibold">{c.name}</span>,
            },
            {
              key: 'slug',
              header: 'Slug',
              headerClassName: 'text-center',
              searchValue: (c) => c.slug,
              render: (c) => (
                <span className="font-mono text-xs text-[var(--fg-soft)]">{c.slug}</span>
              ),
            },
            {
              key: 'action',
              header: 'Aksi',
              headerClassName: 'text-center',
              cellClassName: 'text-center',
              render: (c) => (
                <button
                  onClick={async () => {
                    if (
                      await confirmDialog({
                        title: `Hapus kategori "${c.name}"?`,
                        message: 'Kategori yang dihapus tidak dapat dikembalikan.',
                        confirmText: 'Hapus',
                        danger: true,
                      })
                    ) {
                      del.mutate(c.id);
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-rose-500 transition hover:border-rose-500 hover:bg-rose-500/10 dark:text-rose-300"
                >
                  <Trash2 aria-hidden className="size-3.5" />
                  Hapus
                </button>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}

function couponLabel(c: AdminCouponRow): string {
  return c.discountType === 'percent' ? `${c.discountValue}%` : formatIDR(c.discountValue);
}

function CreateCouponModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [code, setCode] = useState('');
  const [mentorId, setMentorId] = useState('');
  const [scope, setScope] = useState<'all' | 'specific'>('all');
  const [type, setType] = useState<'percent' | 'fixed'>('percent');
  const [value, setValue] = useState(10);
  const [maxUses, setMaxUses] = useState(0);
  const [validUntil, setValidUntil] = useState('');
  const [courseIds, setCourseIds] = useState<string[]>([]);

  const mentors = useQuery({
    queryKey: ['admin-mentors-for-coupon'],
    queryFn: () => adminListUsers({ role: 'mentor', limit: 100 }),
    enabled: open,
  });
  const mentorCourses = useQuery({
    queryKey: ['admin-mentor-courses-for-coupon', mentorId],
    // Kupon hanya untuk kursus terbit.
    queryFn: () => adminListCourses({ mentorId, status: 'published', limit: 50 }),
    enabled: Boolean(mentorId),
  });

  const create = useMutation({
    mutationFn: () =>
      adminCreateCoupon({
        code: code.trim().toUpperCase(),
        mentorId,
        courseIds: scope === 'all' ? [] : courseIds,
        discountType: type,
        discountValue: value,
        maxUses,
        validUntil: validUntil || undefined,
      }),
    onSuccess: () => {
      setCode('');
      setMentorId('');
      setCourseIds([]);
      toast.success('Kupon berhasil dibuat.');
      onCreated();
      onClose();
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title="Buat Kupon Baru"
      subtitle="TAMBAH KODE DISKON — HANYA BERLAKU UNTUK KURSUS TERPILIH"
    >
      <div className="space-y-4">
        <div>
          <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
            Kode Kupon
          </span>
          <Input
            placeholder="DISKON10"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
        </div>

        <div>
          <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
            Mentor Pemilik
          </span>
          <Select
            value={mentorId}
            onChange={(e) => {
              setMentorId(e.target.value);
              setCourseIds([]);
            }}
          >
            <option value="" className="bg-[var(--card)] text-[var(--fg)]">
              — pilih mentor —
            </option>
            {(mentors.data?.items ?? []).map((m) => (
              <option key={m.id} value={m.id} className="bg-[var(--card)] text-[var(--fg)]">
                {m.name} ({m.email})
              </option>
            ))}
          </Select>

          {mentorId && (
            <div className="mt-2 flex flex-wrap gap-4 text-sm">
              <label className="flex cursor-pointer items-center gap-1.5">
                <input type="radio" checked={scope === 'all'} onChange={() => setScope('all')} />
                Semua kursus mentor ini
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  checked={scope === 'specific'}
                  onChange={() => setScope('specific')}
                />
                Materi tertentu
              </label>
            </div>
          )}
        </div>

        <div>
          <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
            Cakupan Kursus
          </span>
          {!mentorId ? (
            <p className="rounded-lg border border-dashed border-[var(--line)] px-3 py-3 font-mono text-xs text-[var(--fg-soft)]">
              Pilih mentor dahulu untuk memuat kursusnya.
            </p>
          ) : scope === 'all' ? (
            <p className="rounded-lg border border-dashed border-[var(--line)] px-3 py-3 font-mono text-xs text-[var(--fg-soft)]">
              Kupon berlaku untuk semua kursus milik mentor ini — termasuk kursus yang dibuat nanti.
            </p>
          ) : mentorCourses.isLoading ? (
            <SkeletonRows />
          ) : (mentorCourses.data?.items ?? []).length === 0 ? (
            <p className="rounded-lg border border-dashed border-[var(--line)] px-3 py-3 font-mono text-xs text-[var(--fg-soft)]">
              Mentor ini belum punya kursus.
            </p>
          ) : (
            <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-lg border border-[var(--line)] p-3">
              {mentorCourses.data!.items.map((c) => (
                <label key={c.id} className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={courseIds.includes(c.id)}
                    onChange={(e) =>
                      setCourseIds((prev) =>
                        e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id),
                      )
                    }
                  />
                  <span className="min-w-0 truncate">{c.title}</span>
                  <span className="ml-auto font-mono text-[10px] text-[var(--fg-soft)]">
                    {c.status}
                  </span>
                </label>
              ))}
            </div>
          )}
          {courseIds.length > 0 && (
            <p className="mt-1 font-mono text-[10px] text-[var(--accent)]">
              {courseIds.length} kursus dipilih
            </p>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
              Tipe Diskon
            </span>
            <Select value={type} onChange={(e) => setType(e.target.value as 'percent' | 'fixed')}>
              <option value="percent" className="bg-[var(--card)] text-[var(--fg)]">
                Persen (%)
              </option>
              <option value="fixed" className="bg-[var(--card)] text-[var(--fg)]">
                Nominal (Rp)
              </option>
            </Select>
          </div>

          <div>
            <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
              Nilai Diskon
            </span>
            <Input
              type="number"
              min={1}
              value={value}
              onChange={(e) => setValue(Number(e.target.value))}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
              Kuota (0 = ∞)
            </span>
            <Input
              type="number"
              min={0}
              value={maxUses}
              onChange={(e) => setMaxUses(Number(e.target.value))}
            />
          </div>

          <div>
            <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
              Berlaku Sampai (opsional)
            </span>
            <Input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] pt-4">
          <Button type="button" variant="ghost" onClick={onClose} className="text-xs">
            Batal
          </Button>
          <Button
            onClick={async () => {
              if (
                await confirmDialog({
                  title: `Buat kupon "${code.trim().toUpperCase()}"?`,
                  message:
                    'Kupon akan dibuat sesuai mentor, cakupan kursus, nilai potongan, dan masa berlaku yang Anda isi.',
                  confirmText: 'Buat Kupon',
                })
              )
                create.mutate();
            }}
            disabled={
              code.trim().length < 3 ||
              !mentorId ||
              (scope === 'specific' && courseIds.length === 0) ||
              create.isPending
            }
            className="text-xs"
          >
            {create.isPending ? 'Menyimpan…' : '+ Buat Kupon'}
          </Button>
        </div>
      </div>
    </AdminModal>
  );
}

function TabCoupons() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['admin-coupons'], queryFn: adminListCoupons });
  const [modalOpen, setModalOpen] = useState(false);

  const toggle = useMutation({
    mutationFn: (c: AdminCouponRow) => adminUpdateCoupon(c.id, { isActive: !c.isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-coupons'] }),
    onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: (id: string) => adminDeleteCoupon(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-coupons'] }),
    onError: (e) => toast.error(errMsg(e)),
  });

  const rawItems = list.data?.items ?? [];

  return (
    <div className="space-y-4">
      <CreateCouponModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={() => qc.invalidateQueries({ queryKey: ['admin-coupons'] })}
      />

      {list.isLoading ? (
        <SkeletonRows />
      ) : (
        <DataTable
          title="Daftar Kupon"
          headerActions={
            <Button onClick={() => setModalOpen(true)} className="text-xs">
              <Plus aria-hidden className="mr-1 inline size-3.5" /> Tambah Kupon
            </Button>
          }
          skin="adminlte"
          paginated
          minW="min-w-[980px]"
          emptyMessage="Belum ada kupon."
          rows={rawItems}
          rowKey={(c) => c.id}
          columns={[
            {
              key: 'code',
              header: 'Kode',
              headerClassName: 'text-center',
              render: (c) => (
                <span className="font-mono text-xs font-bold text-[var(--accent)]">{c.code}</span>
              ),
            },
            {
              key: 'mentor',
              header: 'Mentor',
              headerClassName: 'text-center',
              render: (c) => c.mentorName ?? <span className="text-[var(--fg-soft)]">—</span>,
            },
            {
              key: 'scope',
              header: 'Berlaku di Kursus',
              headerClassName: 'text-center',
              render: (c) =>
                c.courseTitles && c.courseTitles.length > 0 ? (
                  <span className="block text-xs">
                    {c.courseTitles.length === 1
                      ? c.courseTitles[0]
                      : `${c.courseTitles.length} kursus: ${c.courseTitles.join(', ')}`}
                  </span>
                ) : c.mentorName ? (
                  <span className="text-xs font-semibold text-[var(--accent)]">
                    Semua kursus {c.mentorName}
                  </span>
                ) : (
                  <span className="font-mono text-[10px] text-[var(--fg-soft)]">
                    tidak berlaku (tanpa pemilik)
                  </span>
                ),
            },
            {
              key: 'value',
              header: 'Diskon',
              headerClassName: 'text-center',
              render: (c) => <span className="font-semibold">{couponLabel(c)}</span>,
            },
            {
              key: 'uses',
              header: 'Pakai',
              headerClassName: 'text-center',
              cellClassName: 'text-right',
              render: (c) => {
                const pct =
                  c.maxUses > 0 ? Math.min(100, Math.round((c.usedCount / c.maxUses) * 100)) : 0;
                return (
                  <span className="inline-flex flex-col items-end gap-1 whitespace-nowrap">
                    <span className="font-mono text-xs">
                      {c.usedCount}
                      {c.maxUses > 0 ? ` / ${c.maxUses}` : ' / ∞'}
                    </span>
                    {c.maxUses > 0 && (
                      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-[var(--line-strong)]">
                        <span
                          className="block h-full rounded-full bg-[var(--accent)]"
                          style={{ width: `${pct}%` }}
                        />
                      </span>
                    )}
                  </span>
                );
              },
            },
            {
              key: 'valid',
              header: 'Kadaluarsa',
              headerClassName: 'text-center',
              render: (c) => {
                const expired = c.validUntil
                  ? new Date(c.validUntil).getTime() < Date.now()
                  : false;
                return (
                  <span className="inline-flex items-center gap-2 whitespace-nowrap">
                    <span className="font-mono text-xs">
                      {c.validUntil
                        ? new Date(c.validUntil).toLocaleDateString('id-ID')
                        : 'Tanpa batas'}
                    </span>
                    {expired && <Stamp tone="ditolak">kadaluarsa</Stamp>}
                  </span>
                );
              },
            },
            {
              key: 'status',
              header: 'Status',
              headerClassName: 'text-center',
              render: (c) => (
                <Stamp tone={c.isActive ? 'gratis' : 'ditolak'}>
                  {c.isActive ? 'aktif' : 'nonaktif'}
                </Stamp>
              ),
            },
            {
              key: 'action',
              header: 'Aksi',
              headerClassName: 'text-center',
              cellClassName: 'text-center',
              render: (c) => (
                <span className="inline-flex items-center justify-center gap-2">
                  <button
                    disabled={toggle.isPending || del.isPending}
                    onClick={async () => {
                      const action = c.isActive ? 'Nonaktifkan' : 'Aktifkan';
                      if (
                        await confirmDialog({
                          title: `${action} kupon "${c.code}"?`,
                          message: c.isActive
                            ? 'Kupon ini tidak dapat digunakan untuk transaksi baru setelah dinonaktifkan.'
                            : 'Kupon ini dapat digunakan kembali sesuai syarat dan masa berlakunya.',
                          confirmText: action,
                          danger: c.isActive,
                        })
                      )
                        toggle.mutate(c);
                    }}
                    className={cn(
                      'inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] transition',
                      c.isActive
                        ? 'border-rose-500/40 text-rose-500 hover:border-rose-500 hover:bg-rose-500/10 dark:text-rose-300'
                        : 'border-emerald-500/40 text-emerald-600 hover:border-emerald-500 hover:bg-emerald-500/10 dark:text-emerald-300',
                    )}
                  >
                    {c.isActive ? (
                      <>
                        <Ban aria-hidden className="size-3.5" />
                        Nonaktifkan
                      </>
                    ) : (
                      <>
                        <UserRoundCheck aria-hidden className="size-3.5" />
                        Aktifkan
                      </>
                    )}
                  </button>
                  {/* Hapus hanya tersedia saat kupon nonaktif. */}
                  {!c.isActive && (
                    <button
                      onClick={async () => {
                        if (
                          await confirmDialog({
                            title: `Hapus kupon "${c.code}"?`,
                            message: 'Kupon yang dihapus tidak dapat dikembalikan.',
                            confirmText: 'Hapus',
                            danger: true,
                          })
                        ) {
                          del.mutate(c.id);
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-rose-500 transition hover:border-rose-500 hover:bg-rose-500/10 dark:text-rose-300"
                    >
                      <Trash2 aria-hidden className="size-3.5" />
                      Hapus
                    </button>
                  )}
                </span>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}

function TabCertificates() {
  const list = useQuery({
    queryKey: ['admin-certificates'],
    queryFn: () => adminListCertificates(1, 100),
  });
  return (
    <div className="space-y-4">
      {list.isLoading ? (
        <SkeletonRows />
      ) : (
        <DataTable
          title="Rekap Sertifikat Terbit"
          headerExtra={`${list.data?.total ?? 0} sertifikat`}
          skin="adminlte"
          searchable
          paginated
          minW="min-w-[760px]"
          emptyMessage="Belum ada sertifikat terbit."
          rows={list.data?.items ?? []}
          rowKey={(c: AdminCertificateRow) => c.id}
          columns={[
            {
              key: 'code',
              header: 'Kode',
              searchValue: (c) =>
                `${c.code} ${c.holderName ?? ''} ${c.holderEmail ?? ''} ${c.courseTitle ?? ''}`,
              render: (c) => (
                <span className="font-mono text-xs font-bold text-[var(--accent)]">{c.code}</span>
              ),
            },
            {
              key: 'holder',
              header: 'Pemegang',
              render: (c) => (
                <span>
                  <span className="block font-semibold">{c.holderName ?? '—'}</span>
                  <span className="block font-mono text-[10px] text-[var(--fg-soft)]">
                    {c.holderEmail ?? ''}
                  </span>
                </span>
              ),
            },
            {
              key: 'course',
              header: 'Kursus',
              render: (c) => <span className="text-sm">{c.courseTitle ?? c.courseId}</span>,
            },
            {
              key: 'issued',
              header: 'Terbit',
              headerClassName: 'text-right',
              cellClassName: 'text-right',
              render: (c) => (
                <span className="font-mono text-[11px] text-[var(--fg-soft)]">
                  {new Date(c.issuedAt).toLocaleDateString('id-ID')}
                </span>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}

function TabAudit() {
  const list = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: () => adminListAuditLogs(1, 100),
  });
  return list.isLoading ? (
    <SkeletonRows />
  ) : (
    <DataTable
      title="Log Aktivitas (Audit)"
      headerExtra={`${list.data?.total ?? 0} entri`}
      skin="adminlte"
      searchable
      paginated
      minW="min-w-[900px]"
      emptyMessage="Belum ada log aktivitas."
      rows={list.data?.items ?? []}
      rowKey={(r: AuditLogRow) => r.id}
      columns={[
        {
          key: 'time',
          header: 'Waktu',
          render: (r) => (
            <span className="font-mono text-[11px] text-[var(--fg-soft)]">
              {r.createdAt ? new Date(r.createdAt).toLocaleString('id-ID') : '—'}
            </span>
          ),
        },
        {
          key: 'actor',
          header: 'Aktor',
          render: (r) => (
            <span className="font-mono text-xs">
              {r.actorRole ?? '-'}
              {r.actorId ? ` · ${r.actorId.slice(-6)}` : ''}
            </span>
          ),
        },
        {
          key: 'action',
          header: 'Aksi',
          render: (r) => <span className="font-mono text-xs font-semibold">{r.action}</span>,
        },
        {
          key: 'target',
          header: 'Target',
          render: (r) => (
            <span className="font-mono text-xs">
              {r.targetType ?? '-'}
              {r.targetId ? ` · ${r.targetId.slice(-6)}` : ''}
            </span>
          ),
        },
        {
          key: 'meta',
          header: 'Detail',
          render: (r) => (
            <span className="font-mono text-[10px] text-[var(--fg-soft)]">
              {r.meta ? JSON.stringify(r.meta).slice(0, 80) : '—'}
            </span>
          ),
        },
      ]}
    />
  );
}

function TabArticles() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const list = useQuery({ queryKey: ['admin-articles'], queryFn: () => adminListArticles(1, 100) });

  const del = useMutation({
    mutationFn: (id: string) => adminDeleteArticle(id),
    onSuccess: () => {
      toast.success('Artikel dihapus.');
      qc.invalidateQueries({ queryKey: ['admin-articles'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <div className="space-y-6">
      {list.isLoading ? (
        <SkeletonRows />
      ) : (
        <DataTable
          title="Daftar Artikel"
          headerExtra={`${list.data?.total ?? list.data?.items.length ?? 0} artikel`}
          headerActions={
            <Button onClick={() => navigate('/admin/artikel/baru')} className="text-xs">
              <Plus aria-hidden className="mr-1 inline size-3.5" /> Tulis Artikel Baru
            </Button>
          }
          skin="adminlte"
          searchable
          paginated
          minW="min-w-[760px]"
          emptyMessage='Belum ada artikel. Klik "Tulis Artikel Baru" untuk mulai.'
          rows={list.data?.items ?? []}
          rowKey={(a) => a.id}
          columns={[
            {
              key: 'title',
              header: 'Judul',
              searchValue: (a) => `${a.title} ${a.slug}`,
              render: (a) => (
                <span className="block max-w-xs">
                  <span className="block truncate font-semibold">{a.title}</span>
                  <span className="block truncate font-mono text-[10px] text-[var(--fg-soft)]">
                    /artikel/{a.slug}
                  </span>
                </span>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              render: (a) => (
                <Stamp tone={a.status === 'published' ? 'terbit' : 'draft'}>
                  {a.status === 'published' ? 'Terbit' : 'Draf'}
                </Stamp>
              ),
            },
            {
              key: 'date',
              header: 'Diperbarui',
              render: (a) => (
                <span className="font-mono text-[11px] text-[var(--fg-soft)]">
                  {a.updatedAt
                    ? new Date(a.updatedAt).toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })
                    : '—'}
                </span>
              ),
            },
            {
              key: 'actions',
              header: 'Aksi',
              headerClassName: 'text-right',
              cellClassName: 'text-right',
              render: (a) => (
                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-xs"
                    onClick={() => navigate(`/admin/artikel/${a.id}`)}
                  >
                    Edit
                  </Button>
                  <a
                    href={`/artikel/${a.slug}${a.status !== 'published' ? '?preview=1' : ''}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-9 items-center rounded-lg border border-[var(--line-strong)] px-3 text-xs font-semibold hover:border-[var(--accent)] hover:text-[var(--accent)]"
                  >
                    {a.status === 'published' ? 'Lihat' : 'Pratinjau'}
                  </a>
                  <button
                    onClick={() => {
                      void confirmDialog({
                        title: 'Hapus artikel ini?',
                        message: a.title,
                        confirmText: 'Hapus',
                        danger: true,
                      }).then((ok) => ok && del.mutate(a.id));
                    }}
                    disabled={del.isPending}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-rose-500 transition hover:border-rose-500 hover:bg-rose-500/10 disabled:opacity-50 dark:text-rose-300"
                  >
                    <Trash2 aria-hidden className="size-3.5" />
                    Hapus
                  </button>
                </div>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}

const PAGE_CONFIG: Array<{ slug: SitePageSlug; label: string; defaultTitle: string }> = [
  { slug: 'privasi', label: 'Privasi', defaultTitle: 'Kebijakan Privasi' },
  { slug: 'ketentuan', label: 'Ketentuan', defaultTitle: 'Syarat dan Ketentuan' },
];

function TabPages() {
  const qc = useQueryClient();
  const [active, setActive] = useState<SitePageSlug>('privasi');
  const list = useQuery({ queryKey: ['admin-pages'], queryFn: adminListPages });
  const current = PAGE_CONFIG.find((p) => p.slug === active)!;
  const fromList = list.data?.find((p) => p.slug === active);
  const [content, setContent] = useState('');

  useEffect(() => {
    const found = list.data?.find((p) => p.slug === active);
    setContent(found?.content || '');
  }, [active, list.data]);

  const save = useMutation({
    mutationFn: () =>
      adminUpsertPage(active, { title: fromList?.title || current.defaultTitle, content }),
    onSuccess: () => {
      toast.success(`Halaman ${current.label} disimpan.`);
      // Invalidate cache admin dan cache halaman publik agar perubahan langsung terlihat.
      qc.invalidateQueries({ queryKey: ['admin-pages'] });
      qc.invalidateQueries({ queryKey: ['site-page', active] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <div className="space-y-6">
      <ChartCard className="px-4 py-5">
        <div className="mb-4">
          {/* Page tabs + timestamp — stacked on mobile, inline on sm+ */}
          <div className="flex items-center gap-2">
            {/* Page tabs — scrollable on mobile */}
            <div className="flex-1 overflow-x-auto scrollbar-none">
              <div className="flex items-center gap-2 w-max">
                {PAGE_CONFIG.map((p) => (
                  <TabBtn key={p.slug} active={active === p.slug} onClick={() => setActive(p.slug)}>
                    {p.label}
                  </TabBtn>
                ))}
              </div>
            </div>
            {/* Timestamp — hidden on mobile, shown on sm+ */}
            <span className="hidden shrink-0 font-mono text-[10px] uppercase tracking-widest text-[var(--fg-soft)] sm:block">
              {fromList?.updatedAt
                ? `Diperbarui: ${new Date(fromList.updatedAt).toLocaleString('id-ID')}`
                : 'Belum disimpan'}
            </span>
          </div>
          {/* Timestamp — mobile only, below tabs */}
          <p className="mt-1.5 font-mono text-[10px] uppercase tracking-widest text-[var(--fg-soft)] sm:hidden">
            {fromList?.updatedAt
              ? `Diperbarui: ${new Date(fromList.updatedAt).toLocaleString('id-ID')}`
              : 'Belum disimpan'}
          </p>
        </div>
        {list.isLoading ? (
          <SkeletonRows />
        ) : list.isError ? (
          <p className="font-mono text-xs text-[var(--stamp)]">
            Gagal memuat halaman — {errMsg(list.error)}. Coba muat ulang.
          </p>
        ) : (
          <div className="space-y-4">
            <div>
              <Label htmlFor="page-content">Konten (HTML)</Label>
              <p className="mt-1 text-xs text-[var(--fg-soft)]">
                Isi kolom ini menggunakan HTML mentah, bukan teks biasa — mis.{' '}
                <code className="font-mono">{'<h2>Judul Bagian</h2>'}</code>,{' '}
                <code className="font-mono">{'<p>Paragraf teks.</p>'}</code>,{' '}
                <code className="font-mono">{'<ul><li>Daftar</li></ul>'}</code>,{' '}
                <code className="font-mono">{'<a href="/tautan">Tautan</a>'}</code>. Saat
                ditampilkan, HTML otomatis dibersihkan — hanya tag HTML standar yang dirender.
              </p>
              <Textarea
                id="page-content"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={18}
                placeholder={
                  'Tulis konten halaman dalam HTML, mis.:\n<h2>Judul</h2>\n<p>Paragraf pembuka.</p>'
                }
                className="mt-2 font-mono text-sm leading-relaxed"
              />
            </div>
            <div className="flex items-center gap-3">
              <Button onClick={() => save.mutate()} disabled={save.isPending}>
                {save.isPending ? 'Menyimpan…' : 'Simpan Halaman'}
              </Button>
              <a
                href={`/${active}`}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-xs font-semibold text-[var(--accent)] underline"
              >
                Lihat halaman publik
              </a>
            </div>
          </div>
        )}
      </ChartCard>
    </div>
  );
}

function TabAiPricing() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin-ai-pricing'], queryFn: adminGetAiPricing });
  const [form, setForm] = useState<AiPricingSettingsDto | null>(null);

  useEffect(() => {
    if (q.data) setForm(q.data);
  }, [q.data]);

  const save = useMutation({
    mutationFn: (body: AiPricingSettingsDto) => adminUpdateAiPricing(body),
    onSuccess: () => {
      toast.success('Pengaturan harga AI disimpan');
      qc.invalidateQueries({ queryKey: ['admin-ai-pricing'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  if (q.isLoading || !form) {
    return (
      <ChartCard className="px-6 py-8">
        <p className="text-sm text-[var(--fg-soft)]">Memuat pengaturan harga AI…</p>
      </ChartCard>
    );
  }

  const updateTopup = (idx: number, patch: Partial<AiTopupProductDto>) => {
    setForm((f) =>
      f
        ? {
          ...f,
          topupProducts: f.topupProducts.map((p, i) => (i === idx ? { ...p, ...patch } : p)),
        }
        : f,
    );
  };
  const addTopup = () =>
    setForm((f) =>
      f
        ? {
          ...f,
          topupProducts: [
            ...f.topupProducts,
            { id: `topup_${Date.now()}`, label: 'Top-up baru', amount: 0, price: 0 },
          ],
        }
        : f,
    );
  const removeTopup = (idx: number) =>
    setForm((f) => (f ? { ...f, topupProducts: f.topupProducts.filter((_, i) => i !== idx) } : f));

  const plans = form.subscriptionPlans ?? [];
  const updatePlan = (idx: number, patch: Partial<AiSubscriptionPlanDto>) => {
    setForm((f) =>
      f
        ? {
          ...f,
          subscriptionPlans: (f.subscriptionPlans ?? []).map((p, i) =>
            i === idx ? { ...p, ...patch } : p,
          ),
        }
        : f,
    );
  };
  const addPlan = () =>
    setForm((f) =>
      f
        ? {
          ...f,
          subscriptionPlans: [
            ...(f.subscriptionPlans ?? []),
            {
              id: `pro_${Date.now()}`,
              label: 'Pro Baru',
              durationDays: 30,
              price: 0,
            },
          ],
        }
        : f,
    );
  const removePlan = (idx: number) =>
    setForm((f) =>
      f
        ? {
          ...f,
          subscriptionPlans: (f.subscriptionPlans ?? []).filter((_, i) => i !== idx),
        }
        : f,
    );

  return (
    <div className="space-y-6">
      <ChartCard className="px-6 py-6">
        <h3 className="text-base font-extrabold">Tarif per 1.000.000 token</h3>
        <p className="mt-1 text-sm text-[var(--fg-soft)]">
          Saldo pengguna disimpan sebagai uang ({form.currency}). Setiap pesan memotong saldo
          berdasarkan pemakaian: (input/1M × tarif input) + (output/1M × tarif output) + (cache/1M ×
          tarif cache). Pemakaian campuran tidak menghabiskan saldo sekaligus.
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Label htmlFor="ai-currency">Mata uang</Label>
            <Input
              id="ai-currency"
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="ai-input">{`Input / 1M (${form.currency})`}</Label>
            <Input
              id="ai-input"
              type="number"
              min={0}
              step="1"
              value={form.inputPer1M}
              onChange={(e) => setForm({ ...form, inputPer1M: Number(e.target.value) })}
            />
          </div>
          <div>
            <Label htmlFor="ai-output">{`Output / 1M (${form.currency})`}</Label>
            <Input
              id="ai-output"
              type="number"
              min={0}
              step="1"
              value={form.outputPer1M}
              onChange={(e) => setForm({ ...form, outputPer1M: Number(e.target.value) })}
            />
          </div>
          <div>
            <Label htmlFor="ai-cache">{`Cache / 1M (${form.currency})`}</Label>
            <Input
              id="ai-cache"
              type="number"
              min={0}
              step="1"
              value={form.cachePer1M}
              onChange={(e) => setForm({ ...form, cachePer1M: Number(e.target.value) })}
            />
          </div>
        </div>
      </ChartCard>

      <ChartCard className="px-6 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold">Paket langganan Pro</h3>
            <p className="mt-1 text-sm text-[var(--fg-soft)]">
              Atur durasi dan harga paket Pro (mis. bulanan, 3 bulan, 1 tahun, 2 tahun). Harga diisi
              sebagai subtotal sebelum pajak (bisa setelah diskon). Pajak dihitung dari subtotal ×
              persentase pajak.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={addPlan}>
            + Tambah paket Pro
          </Button>
        </div>
        <div className="mt-4 max-w-xs">
          <Label htmlFor="ai-tax">Pajak (%)</Label>
          <Input
            id="ai-tax"
            type="number"
            min={0}
            max={100}
            step="0.01"
            value={form.taxPercent ?? 0}
            onChange={(e) => setForm({ ...form, taxPercent: Number(e.target.value) })}
          />
          <p className="mt-1 text-xs text-[var(--fg-soft)]">
            Contoh: 11 untuk PPN 11%. Total dibayar = subtotal + pajak.
          </p>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] text-left font-mono text-[10px] uppercase tracking-widest text-[var(--fg-soft)]">
                <th className="py-2 pr-3">ID</th>
                <th className="py-2 pr-3">Label</th>
                <th className="py-2 pr-3">Durasi (hari)</th>
                <th className="py-2 pr-3">Subtotal ({form.currency})</th>
                <th className="py-2 pr-3">Harga coret ({form.currency})</th>
                <th className="py-2 pr-3">Label diskon</th>
                <th className="py-2 pr-3">Total + pajak</th>
                <th className="py-2 pr-3">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {plans.map((p, idx) => {
                const subtotal = Math.max(0, Number(p.price || 0));
                const tax = Math.round(subtotal * (Number(form.taxPercent ?? 0) / 100));
                const total = subtotal + tax;
                return (
                  <tr key={idx} className="border-b border-[var(--line)]/60 align-top">
                    <td className="py-2 pr-3">
                      <Input
                        value={p.id}
                        onChange={(e) => updatePlan(idx, { id: e.target.value })}
                        className="h-9"
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <Input
                        value={p.label}
                        onChange={(e) => updatePlan(idx, { label: e.target.value })}
                        className="h-9"
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <Input
                        type="number"
                        min={1}
                        value={p.durationDays}
                        onChange={(e) =>
                          updatePlan(idx, { durationDays: Math.max(1, Number(e.target.value)) })
                        }
                        className="h-9 w-28"
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <Input
                        type="number"
                        min={0}
                        value={p.price}
                        onChange={(e) => updatePlan(idx, { price: Number(e.target.value) })}
                        className="h-9 w-36"
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <Input
                        type="number"
                        min={0}
                        value={p.originalPrice ?? ''}
                        onChange={(e) =>
                          updatePlan(idx, {
                            originalPrice:
                              e.target.value === '' ? undefined : Number(e.target.value),
                          })
                        }
                        className="h-9 w-36"
                        placeholder="Opsional"
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <Input
                        value={p.discountLabel ?? ''}
                        onChange={(e) =>
                          updatePlan(idx, { discountLabel: e.target.value || undefined })
                        }
                        className="h-9"
                        placeholder="mis. Hemat 20%"
                      />
                    </td>
                    <td className="py-2 pr-3 font-mono text-xs text-[var(--fg-soft)] whitespace-nowrap pt-3">
                      {new Intl.NumberFormat('id-ID', {
                        style: 'currency',
                        currency: form.currency || 'IDR',
                        maximumFractionDigits: 0,
                      }).format(total)}
                    </td>
                    <td className="py-2 pr-3 pt-3">
                      <button
                        type="button"
                        onClick={() => removePlan(idx)}
                        className="font-mono text-xs font-semibold text-red-600 hover:underline"
                      >
                        Hapus
                      </button>
                    </td>
                  </tr>
                );
              })}
              {plans.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-sm text-[var(--fg-soft)]">
                    Belum ada paket langganan Pro. Jika kosong, sistem memakai paket bawaan
                    (bulanan/tahunan dari konfigurasi). Tambahkan paket untuk mengontrol durasi,
                    diskon, dan pajak sepenuhnya dari admin.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </ChartCard>

      <ChartCard className="px-6 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold">Paket top-up saldo</h3>
            <p className="mt-1 text-sm text-[var(--fg-soft)]">
              Nominal saldo yang ditambahkan (bukan jumlah token tetap). Harga = yang dibayar.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={addTopup}>
            + Tambah paket
          </Button>
        </div>
        <div className="mt-4 max-w-xs">
          <Label htmlFor="ai-min-topup">{`Minimum top-up custom (${form.currency})`}</Label>
          <Input
            id="ai-min-topup"
            type="number"
            min={0}
            step="1"
            value={form.minTopupAmount ?? 10000}
            onChange={(e) =>
              setForm({ ...form, minTopupAmount: Math.max(0, Number(e.target.value)) })
            }
          />
          <p className="mt-1 text-xs text-[var(--fg-soft)]">
            Batas nominal terendah untuk top-up saldo dengan jumlah custom di AI Tools.
          </p>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] text-left font-mono text-[10px] uppercase tracking-widest text-[var(--fg-soft)]">
                <th className="py-2 pr-3">ID</th>
                <th className="py-2 pr-3">Label</th>
                <th className="py-2 pr-3">Saldo (+{form.currency})</th>
                <th className="py-2 pr-3">Harga ({form.currency})</th>
                <th className="py-2 pr-3">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {form.topupProducts.map((p, idx) => (
                <tr key={idx} className="border-b border-[var(--line)]/60">
                  <td className="py-2 pr-3">
                    <Input
                      value={p.id}
                      onChange={(e) => updateTopup(idx, { id: e.target.value })}
                      className="h-9"
                    />
                  </td>
                  <td className="py-2 pr-3">
                    <Input
                      value={p.label}
                      onChange={(e) => updateTopup(idx, { label: e.target.value })}
                      className="h-9"
                    />
                  </td>
                  <td className="py-2 pr-3">
                    <Input
                      type="number"
                      min={0}
                      value={p.amount}
                      onChange={(e) => updateTopup(idx, { amount: Number(e.target.value) })}
                      className="h-9 w-36"
                    />
                  </td>
                  <td className="py-2 pr-3">
                    <Input
                      type="number"
                      min={0}
                      value={p.price}
                      onChange={(e) => updateTopup(idx, { price: Number(e.target.value) })}
                      className="h-9 w-36"
                    />
                  </td>
                  <td className="py-2 pr-3">
                    <button
                      type="button"
                      onClick={() => removeTopup(idx)}
                      className="font-mono text-xs font-semibold text-red-600 hover:underline"
                    >
                      Hapus
                    </button>
                  </td>
                </tr>
              ))}
              {form.topupProducts.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-sm text-[var(--fg-soft)]">
                    Belum ada paket top-up.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </ChartCard>

      <div className="flex items-center gap-3">
        <Button onClick={() => save.mutate(form)} disabled={save.isPending}>
          {save.isPending ? 'Menyimpan…' : 'Simpan Harga AI'}
        </Button>
        <span className="text-xs text-[var(--fg-soft)]">
          Perubahan berlaku untuk estimasi & pemotongan pesan berikutnya.
        </span>
      </div>
    </div>
  );
}

function TabBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'rounded-lg border px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-[0.14em] transition',
        active
          ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent-hard)]'
          : 'border-[var(--line-strong)] text-[var(--fg-soft)] hover:border-[var(--accent)]',
      )}
    >
      {children}
    </button>
  );
}

function TextareaTight({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <textarea
      rows={3}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full rounded-lg border border-[var(--line-strong)] bg-[var(--card)] p-3 text-sm outline-none focus:border-[var(--accent)]"
    />
  );
}

/** ===== Dashboard admin: statistik, grafik, dan tabel kursus ===== */
function DashStat({
  label,
  value,
  sub,
  loading,
}: {
  label: string;
  value: string | number;
  sub?: string;
  loading?: boolean;
}) {
  return (
    <ChartCard className="px-5 py-4">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
        {label}
      </p>
      <p className="mt-1.5 font-mono text-2xl font-extrabold tracking-tight">
        {loading ? (
          <span aria-hidden className="inline-block w-16 animate-pulse rounded bg-[var(--bg-soft)]">
            &nbsp;
          </span>
        ) : (
          value
        )}
      </p>
      {sub && !loading && <p className="mt-0.5 text-xs text-[var(--fg-soft)]">{sub}</p>}
    </ChartCard>
  );
}

function TabDashboard() {
  const [courseStatusFilter, setCourseStatusFilter] = useState<
    'published' | 'pending_review' | 'draft' | 'rejected' | 'archived' | 'all'
  >('published');
  // Statistik global (Total Kursus & Pendaftar) — semua status.
  const coursesAll = useQuery({
    queryKey: ['dash-courses-all'],
    queryFn: () => adminListCourses({ limit: 50 }),
  });
  // Tabel & grafik dashboard: hanya kursus terbit (yang sudah bisa diakses siswa).
  const coursesPublished = useQuery({
    queryKey: ['dash-courses-published'],
    queryFn: () => adminListCourses({ status: 'published', limit: 50 }),
  });
  const coursesFiltered = useQuery({
    queryKey: ['dash-courses-filtered', courseStatusFilter],
    enabled: courseStatusFilter !== 'published' && courseStatusFilter !== 'all',
    queryFn: () => adminListCourses({ status: courseStatusFilter, limit: 50 }),
  });
  const users = useQuery({
    queryKey: ['dash-users'],
    queryFn: () => adminListUsers({ limit: 1 }),
  });
  const stPublished = useQuery({
    queryKey: ['dash-st-published'],
    queryFn: () => adminListCourses({ status: 'published', limit: 1 }),
  });
  const stReview = useQuery({
    queryKey: ['dash-st-review'],
    queryFn: () => adminListCourses({ status: 'pending_review', limit: 1 }),
  });
  const stDraft = useQuery({
    queryKey: ['dash-st-draft'],
    queryFn: () => adminListCourses({ status: 'draft', limit: 1 }),
  });
  const stRejected = useQuery({
    queryKey: ['dash-st-rejected'],
    queryFn: () => adminListCourses({ status: 'rejected', limit: 1 }),
  });
  const stArchived = useQuery({
    queryKey: ['dash-st-archived'],
    queryFn: () => adminListCourses({ status: 'archived', limit: 1 }),
  });
  const payments = useQuery({
    queryKey: ['dash-payments'],
    queryFn: () => adminListPayments({ limit: 100 }),
  });

  const activeCoursesQuery =
    courseStatusFilter === 'published'
      ? coursesPublished
      : courseStatusFilter === 'all'
        ? coursesAll
        : coursesFiltered;
  const items = activeCoursesQuery.data?.items ?? [];
  // Total = jumlah kelima status (query default admin mengecualikan arsip,
  // sehingga coursesAll.data.total tidak cocok dengan breakdown di bawah).
  const totalCourses = [
    stPublished.data?.total,
    stReview.data?.total,
    stDraft.data?.total,
    stRejected.data?.total,
    stArchived.data?.total,
  ].reduce<number>((a, t) => a + (t ?? 0), 0);
  const totalStudents = (coursesAll.data?.items ?? []).reduce(
    (a, c) => a + (c.studentsCount || 0),
    0,
  );
  const revenue = (payments.data?.items ?? [])
    .filter((p) => ['paid', 'settlement', 'success'].includes((p.status || '').toLowerCase()))
    .reduce((a, p) => a + (p.grossAmount || 0), 0);

  // Grafik batang: pendaftar per kursus terbit (maks 10 teratas).
  const topCourses = [...(coursesPublished.data?.items ?? [])]
    .sort((a, b) => b.studentsCount - a.studentsCount)
    .slice(0, 10);
  const maxStudents = Math.max(1, ...topCourses.map((c) => c.studentsCount));

  const statusTone = (s: string) =>
    s === 'published'
      ? 'terbit'
      : s === 'review' || s === 'pending_review'
        ? 'review'
        : s === 'rejected'
          ? 'ditolak'
          : 'draft';
  const statusLabels: Record<typeof courseStatusFilter, string> = {
    published: 'terbit',
    pending_review: 'review',
    draft: 'draft',
    rejected: 'ditolak',
    archived: 'arsip',
    all: 'total',
  };

  const columns = [
    {
      key: 'title',
      header: 'Kursus',
      sortValue: (c: MentorCourseCard) => c.title,
      searchValue: (c: MentorCourseCard) =>
        `${c.title} ${c.slug} ${c.mentorName} ${c.categoryName}`,
      render: (c: MentorCourseCard) => (
        <div className="min-w-0">
          <p className="truncate font-semibold">{c.title}</p>
          <p className="font-mono text-[10px] text-[var(--fg-soft)]">/{c.slug}</p>
        </div>
      ),
    },
    {
      key: 'mentor',
      header: 'Mentor',
      sortValue: (c: MentorCourseCard) => c.mentorName,
      render: (c: MentorCourseCard) => c.mentorName,
    },
    {
      key: 'cat',
      header: 'Kategori',
      sortValue: (c: MentorCourseCard) => c.categoryName,
      render: (c: MentorCourseCard) => c.categoryName,
    },
    {
      key: 'price',
      header: 'Harga',
      sortValue: (c: MentorCourseCard) => (c.isFree ? 0 : c.price),
      render: (c: MentorCourseCard) =>
        c.isFree ? (
          <Stamp tone="gratis">Gratis</Stamp>
        ) : (
          <span className="font-mono">{formatIDR(c.price)}</span>
        ),
    },
    {
      key: 'students',
      header: 'Pendaftar',
      sortValue: (c: MentorCourseCard) => c.studentsCount,
      render: (c: MentorCourseCard) => (
        <span className="font-mono font-bold">{c.studentsCount}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (c: MentorCourseCard) => c.status,
      render: (c: MentorCourseCard) => (
        <Stamp tone={statusTone(c.status)}>{c.status === 'published' ? 'Terbit' : c.status}</Stamp>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {/* Kartu statistik */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <DashStat
          label="Total Kursus"
          value={totalCourses}
          loading={[stPublished, stReview, stDraft, stRejected, stArchived].some((q) => q.isLoading)}
          sub={`${stPublished.data?.total ?? 0} Terbit · ${stReview.data?.total ?? 0} Review · ${stDraft.data?.total ?? 0} Draf · ${stRejected.data?.total ?? 0} Ditolak · ${stArchived.data?.total ?? 0} Arsip`}
        />
        <DashStat
          label="Total Pengguna"
          value={users.data?.total ?? 0}
          loading={users.isLoading}
          sub="Semua peran"
        />
        <DashStat
          label="Total Pendaftar"
          value={totalStudents}
          loading={coursesAll.isLoading}
          sub="Akumulasi seluruh kursus"
        />
        <DashStat
          label="Pendapatan"
          value={formatIDR(revenue)}
          loading={payments.isLoading}
          sub="Pembayaran Lunas"
        />
      </div>

      {/* Grafik pendaftar per kursus */}
      <ChartCard className="px-6 py-6">
        <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
          Grafik · Pendaftar per Kursus Terbit
        </p>
        {coursesPublished.isLoading ? (
          <SkeletonRows />
        ) : topCourses.length === 0 ? (
          <p className="py-6 text-center font-mono text-xs text-[var(--fg-soft)]">
            Belum ada kursus untuk ditampilkan.
          </p>
        ) : (
          <div className="space-y-2.5">
            {topCourses.map((c) => (
              <div key={c.id} className="flex items-center gap-3">
                <span
                  className="w-44 min-w-0 truncate text-xs font-semibold sm:w-56"
                  title={c.title}
                >
                  {c.title}
                </span>
                <div className="h-5 min-w-0 flex-1 rounded-full bg-[var(--bg-soft)]/60">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2)] transition-all"
                    style={{
                      width: `${Math.round((c.studentsCount / maxStudents) * 100)}%`,
                      minWidth: c.studentsCount > 0 ? 8 : 0,
                    }}
                  />
                </div>
                <span className="w-10 text-right font-mono text-xs font-bold">
                  {c.studentsCount}
                </span>
              </div>
            ))}
          </div>
        )}
      </ChartCard>

      {/* Tabel kursus — konsep kartu tabel standar (search + filter + pagination di kartu) */}
      {activeCoursesQuery.isLoading ? (
        <SkeletonRows />
      ) : (
        <DataTable
          title="Daftar Kursus"
          headerExtra={`${items.length} kursus ${statusLabels[courseStatusFilter]}`}
          headerActions={
            <Select
              value={courseStatusFilter}
              onChange={(e) =>
                setCourseStatusFilter(e.target.value as typeof courseStatusFilter)
              }
              aria-label="Filter status kursus"
              className="w-auto min-w-[140px]"
            >
              <option value="published">Terbit ({stPublished.data?.total ?? 0})</option>
              <option value="pending_review">Review ({stReview.data?.total ?? 0})</option>
              <option value="draft">Draft ({stDraft.data?.total ?? 0})</option>
              <option value="rejected">Ditolak ({stRejected.data?.total ?? 0})</option>
              <option value="archived">Arsip ({stArchived.data?.total ?? 0})</option>
              <option value="all">Semua ({totalCourses})</option>
            </Select>
          }
          skin="adminlte"
          searchable
          paginated
          sortable
          minW="min-w-[760px]"
          emptyMessage={`Belum ada kursus ${statusLabels[courseStatusFilter]}.`}
          rows={items}
          rowKey={(c) => c.id}
          columns={columns}
        />
      )}
    </div>
  );
}

/** ===== Pendapatan (monitoring): kursus terlaris + nominal uang masuk.
 *  Tanpa sistem pencairan — hanya memantau pembayaran yang sudah masuk (settlement). ===== */
function TabRevenue() {
  // Ambil seluruh halaman agar total dan pencarian tidak terpotong 100 transaksi.
  const tx = useQuery({
    queryKey: ['rev-tx'],
    queryFn: async () => {
      const first = await adminListPayments({ page: 1, limit: 100 });
      const items = [...first.items];
      for (let page = 2; items.length < first.total; page++) {
        const next = await adminListPayments({ page, limit: 100 });
        if (!next.items.length)
          throw new Error('Data transaksi belum lengkap. Muat ulang halaman.');
        items.push(...next.items);
      }
      return { items, total: first.total };
    },
  });

  const rows = (tx.data?.items ?? []).filter((p) => p.status === 'settlement');
  const totalRevenue = rows.reduce((a, p) => a + (p.grossAmount || 0), 0);
  const txCount = rows.length;

  // Agregat per kursus: jumlah transaksi + nominal.
  const byCourse = new Map<string, { title: string; count: number; total: number }>();
  for (const p of rows) {
    const key = p.courseId;
    const cur = byCourse.get(key) ?? { title: p.courseTitle || '—', count: 0, total: 0 };
    cur.count += 1;
    cur.total += p.grossAmount || 0;
    byCourse.set(key, cur);
  }
  const ranking = [...byCourse.values()].sort((a, b) => b.total - a.total);
  const maxTotal = Math.max(1, ...ranking.map((r) => r.total));

  return (
    <div className="space-y-4">
      {tx.isError && (
        <p role="alert" className="text-sm text-red-600">
          Data pendapatan gagal dimuat. Muat ulang halaman untuk mencoba lagi.
        </p>
      )}
      <p className="text-sm text-[var(--fg-soft)]">
        Pendapatan mencakup pembayaran QRIS dan virtual account yang sudah dikonfirmasi lunas.
      </p>
      {/* Kartu statistik */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <ChartCard className="px-5 py-4">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
            Total Uang Masuk
          </p>
          <p className="mt-1.5 font-mono text-2xl font-extrabold tracking-tight">
            {formatIDR(totalRevenue)}
          </p>
          <p className="mt-0.5 text-xs text-[var(--fg-soft)]">Pembayaran Lunas</p>
        </ChartCard>
        <ChartCard className="px-5 py-4">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
            Transaksi Sukses
          </p>
          <p className="mt-1.5 font-mono text-2xl font-extrabold tracking-tight">{txCount}</p>
          <p className="mt-0.5 text-xs text-[var(--fg-soft)]">Materi terbeli</p>
        </ChartCard>
        <ChartCard className="px-5 py-4">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
            Kursus Terlaris
          </p>
          <p className="mt-1.5 flex h-8 items-center truncate text-base font-extrabold tracking-tight">
            {ranking[0]?.title ?? '—'}
          </p>
          <p className="mt-0.5 text-xs text-[var(--fg-soft)]">
            {ranking[0]
              ? `${ranking[0].count}x dibeli · ${formatIDR(ranking[0].total)}`
              : 'Belum ada penjualan'}
          </p>
        </ChartCard>
        <ChartCard className="px-5 py-4">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
            Rata-rata / Transaksi
          </p>
          <p className="mt-1.5 font-mono text-2xl font-extrabold tracking-tight">
            {formatIDR(txCount > 0 ? Math.round(totalRevenue / txCount) : 0)}
          </p>
          <p className="mt-0.5 text-xs text-[var(--fg-soft)]">Nilai transaksi rata-rata</p>
        </ChartCard>
      </div>

      {/* Card Pendapatan per Kursus */}
      <ChartCard className="px-6 py-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
            Pendapatan per Kursus
          </p>
          <span className="font-mono text-[11px] text-[var(--fg-soft)]">
            {ranking.length} kursus terjual
          </span>
        </div>
        {tx.isLoading ? (
          <SkeletonRows />
        ) : ranking.length === 0 ? (
          <p className="py-4 text-center font-mono text-xs text-[var(--fg-soft)]">
            Belum ada pendapatan per kursus.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ranking.map((r) => (
              <div
                key={r.title}
                className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)]/40 px-4 py-3"
              >
                <p className="truncate text-sm font-bold" title={r.title}>
                  {r.title}
                </p>
                <p className="mt-1 font-mono text-base font-extrabold text-[var(--accent-hard)]">
                  {formatIDR(r.total)}
                </p>
                <p className="mt-0.5 text-xs text-[var(--fg-soft)]">{r.count} transaksi lunas</p>
              </div>
            ))}
          </div>
        )}
      </ChartCard>

      {/* Grafik: nominal per kursus */}
      <ChartCard className="px-6 py-6">
        <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
          Grafik · Uang Masuk per Kursus (Lunas)
        </p>
        {tx.isLoading ? (
          <SkeletonRows />
        ) : ranking.length === 0 ? (
          <p className="py-6 text-center font-mono text-xs text-[var(--fg-soft)]">
            Belum ada pembayaran yang masuk.
          </p>
        ) : (
          <div className="space-y-2.5">
            {ranking.slice(0, 10).map((r) => (
              <div key={r.title} className="flex items-center gap-3">
                <span
                  className="w-44 min-w-0 truncate text-xs font-semibold sm:w-56"
                  title={r.title}
                >
                  {r.title}
                </span>
                <div className="h-5 min-w-0 flex-1 rounded-full bg-[var(--bg-soft)]/60">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2)] transition-all"
                    style={{
                      width: `${Math.round((r.total / maxTotal) * 100)}%`,
                      minWidth: r.total > 0 ? 8 : 0,
                    }}
                  />
                </div>
                <span className="w-28 text-right font-mono text-xs font-bold whitespace-nowrap">
                  {formatIDR(r.total)}
                </span>
              </div>
            ))}
          </div>
        )}
      </ChartCard>

      {/* Tabel transaksi — konsep kartu tabel standar (search + pagination di kartu) */}
      {tx.isLoading ? (
        <SkeletonRows />
      ) : (
        <DataTable
          title="Transaksi"
          headerExtra={`${tx.data?.total ?? tx.data?.items.length ?? 0} transaksi`}
          skin="adminlte"
          searchable
          paginated
          minW="min-w-[760px]"
          emptyMessage="Belum ada transaksi. Pembayaran siswa yang masuk akan tampil di sini."
          rows={tx.data?.items ?? []}
          rowKey={(p) => p.id}
          columns={[
            {
              key: 'course',
              header: 'Materi',
              searchValue: (p) => `${p.courseTitle} ${p.user?.name ?? ''}`,
              render: (p) => <span className="font-semibold">{p.courseTitle}</span>,
            },
            { key: 'user', header: 'Siswa', render: (p) => p.user?.name ?? '—' },
            {
              key: 'amount',
              header: 'Nominal',
              render: (p) => (
                <span className="font-mono font-bold">{formatIDR(p.grossAmount)}</span>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              render: (p) => (
                <Stamp
                  tone={
                    p.status === 'settlement'
                      ? 'terbit'
                      : p.status === 'pending'
                        ? 'review'
                        : 'ditolak'
                  }
                >
                  {p.status === 'settlement'
                    ? 'Lunas'
                    : p.status === 'expire'
                      ? 'Kedaluwarsa'
                      : p.status === 'pending'
                        ? 'Menunggu'
                        : p.status}
                </Stamp>
              ),
            },
            {
              key: 'date',
              header: 'Tanggal & Waktu',
              render: (p) => {
                const raw = p.settledAt ?? p.createdAt;
                return (
                  <span className="whitespace-nowrap font-mono text-xs">
                    {raw
                      ? new Date(raw).toLocaleString('id-ID', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })
                      : '—'}
                  </span>
                );
              },
            },
          ]}
        />
      )}
    </div>
  );
}
