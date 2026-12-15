import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Archive,
  ArchiveRestore,
  Award,
  Ban,
  BookOpen,
  ClipboardList,
  Copy,
  Eye,
  FileText,
  GraduationCap,
  GripVertical,
  HelpCircle,
  LayoutDashboard,
  MoreHorizontal,
  Plus,
  Star,
  Ticket,
  Trash2,
  UploadCloud,
  UserRoundCheck,
  Users,
} from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { api } from '../lib/api.js';
import {
  listCategories,
  listMentorCourses,
  mentorCourseDetail,
  createMentorCourse,
  updateMentorCourse,
  submitMentorCourse,
  getCourseCompleteness,
  listMentorReviews,
  listMentorParticipants,
  setCertificateTemplate,
  clearCertificateTemplate,
  getMediaPlaybackUrl,
  archiveMentorCourse,
  unarchiveMentorCourse,
  addSection,
  renameSection,
  removeSection,
  addSubSection,
  renameSubSection,
  removeSubSection,
  addLecture,
  updateLecture,
  removeLecture,
  setQuizData,
  getQuizData,
  mentorStats,
  listMentorAssignments,
  createMentorAssignment,
  updateMentorAssignment,
  deleteMentorAssignment,
  listPendingEssays,
  gradeEssayAttempt,
  getQuizStats,
  listMentorQuestions,
  countMentorUnansweredQuestions,
  getCourseProgress,
  presignUpload,
  duplicateMentorCourse,
  downloadCsv,
  listReviews,
  replyReview,
  listMentorCoupons,
  createMentorCoupon,
  updateMentorCoupon,
  deleteMentorCoupon,
} from '../lib/api.js';
import type {
  AdminCouponRow,
  MentorCourseCard,
  MentorCourseDetail,
  MentorLectureSummary,
  MentorCourseSection,
  MentorSubSection,
  CourseUpsertPayload,
  QuizSetPayload,
  AssignmentDto,
  PendingEssayDto,
  MentorParticipantRow,
} from '../lib/api.js';
import type { ReviewDto } from '../lib/types.js';
import type { CategoryDto } from '../lib/types.js';
import { DashboardSidebar, PanelHeader } from '../components/DashboardSidebar.js';
import { ChartCard } from '../components/ui/ChartCard.js';
import { DataTable } from '../components/ui/DataTable.js';
import { Dialog, DialogCloseBtn } from '../components/ui/Dialog.js';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../components/ui/DropdownMenu.js';
import { Stamp } from '../components/ui/Stamp.js';
import { RichEditor } from '../components/RichEditor.js';
import { Button, Input, Label, Select, Textarea } from '../components/ui/inputs.js';
import {
  Select as SelectPro,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select.js';
import { SkeletonRows } from './Belajar.js';
import { CourseDiscussions } from './Learn.js';
import { useSidebarCollapsed } from '../lib/sidebar-store.js';
import { cn, errMsg, formatIDR } from '../lib/utils.js';
import { CurrencyInput } from '../components/ui/CurrencyInput.js';
import { DIFFICULTY_OPTIONS, LANGUAGE_OPTIONS } from '../lib/constants.js';
import type { LucideIcon } from 'lucide-react';
import { Alert, AlertDescription } from '../components/ui/alert.js';
import { toast } from '../lib/toast.js';
import { confirmDialog } from '../components/ui/ConfirmDialog.js';
import { ScreenLoading } from '../components/ui/ScreenLoading.js';

const MENTOR_NAV: Array<{
  key: string;
  label: string;
  icon: LucideIcon;
  to: string;
  group: string;
}> = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, to: '/mentor', group: 'Utama' },
  {
    key: 'kursus',
    label: 'Daftar Kursus',
    icon: GraduationCap,
    to: '/mentor/kursus',
    group: 'Kursus',
  },
  {
    key: 'tanya-jawab',
    label: 'Tanya Jawab',
    icon: HelpCircle,
    to: '/mentor/tanya-jawab',
    group: 'Interaksi',
  },
  { key: 'ulasan', label: 'Ulasan', icon: Star, to: '/mentor/ulasan', group: 'Interaksi' },
  { key: 'peserta', label: 'Peserta', icon: Users, to: '/mentor/peserta', group: 'Interaksi' },
  { key: 'kupon', label: 'Kupon', icon: Ticket, to: '/mentor/kupon', group: 'Monetisasi' },
];

const stampFor = (status: string): 'terbit' | 'ditolak' | 'review' | 'draft' =>
  status === 'published'
    ? 'terbit'
    : status === 'rejected'
      ? 'ditolak'
      : status === 'pending_review'
        ? 'review'
        : 'draft';

/** Label status kursus berbahasa Indonesia — dipakai di semua tabel mentor. */
const COURSE_STATUS_LABEL: Record<string, string> = {
  draft: 'Draf',
  pending_review: 'Menunggu Peninjauan',
  published: 'Terbit',
  rejected: 'Ditolak',
  archived: 'Arsip',
};

const courseStatusLabel = (status: string): string => COURSE_STATUS_LABEL[status] ?? status;

/** ===== Dashboard mentor: statistik + grafik peserta & rating per kursus ===== */
export function MentorDashboardPage() {
  const navigate = useNavigate();
  const [exporting, setExporting] = useState(false);
  const exportEarnings = async () => {
    setExporting(true);
    try {
      await downloadCsv('/payments/mentor/earnings.csv', 'pendapatan.csv');
    } catch (error) {
      toast.error(errMsg(error));
    } finally {
      setExporting(false);
    }
  };
  const stats = useQuery({
    queryKey: ['mentor-stats'],
    queryFn: mentorStats,
    refetchInterval: 30_000,
  });
  const courses = useQuery({
    queryKey: ['mentor-courses'],
    queryFn: () => listMentorCourses(),
  });
  const reviews = useQuery({
    queryKey: ['mentor-reviews'],
    queryFn: () => listMentorReviews(1, 50),
  });
  const qaCount = useQuery({
    queryKey: ['mentor-qa-count'],
    queryFn: () => countMentorUnansweredQuestions(),
    refetchInterval: 30_000,
  });
  const navItems = MENTOR_NAV.map((n) =>
    n.key === 'tanya-jawab' ? { ...n, badge: qaCount.data ?? 0 } : n,
  );

  // Grafik 1: peserta per kursus
  const byStudents = [...(courses.data?.items ?? [])]
    .sort((a, b) => b.studentsCount - a.studentsCount)
    .slice(0, 10);
  const maxStudents = Math.max(1, ...byStudents.map((c) => c.studentsCount));

  // Grafik 2: rating per kursus (dari ulasan masuk)
  const ratingByCourse = new Map<string, { sum: number; count: number }>();
  for (const r of reviews.data?.items ?? []) {
    const agg = ratingByCourse.get(r.courseId) ?? { sum: 0, count: 0 };
    agg.sum += r.rating;
    agg.count += 1;
    ratingByCourse.set(r.courseId, agg);
  }
  const ratedCourses = (courses.data?.items ?? [])
    .filter((c) => ratingByCourse.has(c.id))
    .map((c) => ({ ...c, avg: ratingByCourse.get(c.id)!.sum / ratingByCourse.get(c.id)!.count }));

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <DashboardSidebar
        caption="Panel Mentor"
        items={navItems}
        activeKey="dashboard"
        onSelect={(key) => {
          const item = MENTOR_NAV.find((n) => n.key === key);
          if (item) navigate(item.to);
        }}
      />
      <div className="min-w-0 flex-1">
        <PanelHeader caption="Panel Mentor" activeLabel="Dashboard" />
        <div className="w-full px-4 py-8 lg:px-8 lg:py-10">
          <div className="flex justify-end">
            <Button disabled={exporting} onClick={() => void exportEarnings()}>
              {exporting ? 'Menyiapkan laporan…' : 'Unduh pendapatan (CSV)'}
            </Button>
          </div>
          <div className="mt-8">
            {stats.data && (
              <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <ChartCard className="px-6 py-6">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--fg-soft)]">
                    Siswa terdaftar
                  </p>
                  <p className="mt-1 font-mono text-xl font-bold">{stats.data.students}</p>
                </ChartCard>
                <ChartCard className="px-6 py-6">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--fg-soft)]">
                    Kursus terbit
                  </p>
                  <p className="mt-1 font-mono text-xl font-bold">
                    {stats.data.coursesPublished} / {stats.data.coursesTotal}
                  </p>
                </ChartCard>
                <ChartCard className="px-6 py-6">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--fg-soft)]">
                    Rata-rata penilaian
                  </p>
                  <p className="mt-1 font-mono text-xl font-bold text-amber-500">
                    {stats.data.avgRating > 0 ? `★ ${stats.data.avgRating.toFixed(1)}` : '—'}
                  </p>
                </ChartCard>
                <ChartCard className="px-6 py-6">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--fg-soft)]">
                    Tingkat penyelesaian
                  </p>
                  <p className="mt-1 font-mono text-xl font-bold">{stats.data.completionRate}%</p>
                </ChartCard>
                <ChartCard className="px-6 py-6">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--fg-soft)]">
                    Kursus diarsipkan
                  </p>
                  <p className="mt-1 font-mono text-xl font-bold">
                    {stats.data.coursesArchived ?? 0}
                  </p>
                </ChartCard>
                <ChartCard className="px-6 py-6">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--fg-soft)]">
                    Tanya Jawab belum dijawab
                  </p>
                  <p
                    className={cn(
                      'mt-1 font-mono text-xl font-bold',
                      (qaCount.data ?? 0) > 0 ? 'text-amber-500' : '',
                    )}
                  >
                    {stats.data.unansweredQuestions}
                  </p>
                </ChartCard>
              </div>
            )}

            {/* Grafik peserta per kursus */}
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <ChartCard className="px-6 py-6">
                <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                  Grafik · Peserta per Kursus
                </p>
                {courses.isLoading ? (
                  <SkeletonRows />
                ) : byStudents.length === 0 ? (
                  <p className="py-6 text-center font-mono text-xs text-[var(--fg-soft)]">
                    Belum ada kursus.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {byStudents.map((c) => (
                      <div key={c.id} className="flex items-center gap-3">
                        <span
                          className="w-36 min-w-0 truncate text-xs font-semibold sm:w-48"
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

              {/* Grafik rating per kursus */}
              <ChartCard className="px-6 py-6">
                <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                  Grafik · Penilaian per Kursus
                </p>
                {reviews.isLoading ? (
                  <SkeletonRows />
                ) : ratedCourses.length === 0 ? (
                  <p className="py-6 text-center font-mono text-xs text-[var(--fg-soft)]">
                    Belum ada ulasan masuk.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {ratedCourses.map((c) => (
                      <div key={c.id} className="flex items-center gap-3">
                        <span
                          className="w-36 min-w-0 truncate text-xs font-semibold sm:w-48"
                          title={c.title}
                        >
                          {c.title}
                        </span>
                        <div className="h-5 min-w-0 flex-1 rounded-full bg-[var(--bg-soft)]/60">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-amber-400 to-amber-500 transition-all"
                            style={{ width: `${Math.round((c.avg / 5) * 100)}%` }}
                          />
                        </div>
                        <span className="w-16 text-right font-mono text-xs font-bold">
                          ★ {c.avg.toFixed(1)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </ChartCard>
            </div>

            <div className="mt-6">
              <Link
                to="/mentor/kursus"
                className="font-mono text-xs text-[var(--accent)] underline-offset-2 hover:underline"
              >
                Kelola kursus →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function MentorDashboard() {
  // Filter status ala tabel: server-side via listMentorCourses(status).
  const [statusFilter, setStatusFilter] = useState<
    'semua' | 'draft' | 'pending_review' | 'published' | 'rejected' | 'archived'
  >('semua');
  const courses = useQuery({
    queryKey: ['mentor-courses', statusFilter],
    queryFn: () => listMentorCourses(statusFilter === 'semua' ? undefined : statusFilter),
  });
  // Badge Tanya Jawab: jumlah pertanyaan belum dijawab (polling tiap 30 detik).
  const qaCount = useQuery({
    queryKey: ['mentor-qa-count'],
    queryFn: () => countMentorUnansweredQuestions(),
    refetchInterval: 30_000,
  });
  const navItems = MENTOR_NAV.map((n) =>
    n.key === 'tanya-jawab' ? { ...n, badge: qaCount.data ?? 0 } : n,
  );
  const navigate = useNavigate();
  const qc = useQueryClient();
  const statusMut = useMutation({
    mutationFn: (p: { id: string; run: (id: string) => Promise<unknown> }) => p.run(p.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['mentor-courses'] });
      qc.invalidateQueries({ queryKey: ['mentor-stats'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const handleArchive = async (id: string) => {
    const ok = await confirmDialog({
      title: 'Arsipkan kursus ini?',
      message:
        'Kursus disembunyikan dari katalog. Siswa yang sudah terdaftar tetap dapat mengakses.',
      confirmText: 'Arsipkan',
    });
    if (!ok) return;
    statusMut.mutate({ id, run: archiveMentorCourse });
  };
  const handleUnarchive = (id: string) => statusMut.mutate({ id, run: unarchiveMentorCourse });
  const handleAddContent = (id: string) => navigate(`/mentor/courses/${id}?tab=kurikulum`);
  const duplicateMut = useMutation({
    mutationFn: (id: string) => duplicateMentorCourse(id),
    onSuccess: (res) => {
      toast.success('Kursus diduplikasi sebagai draf baru.');
      qc.invalidateQueries({ queryKey: ['mentor-courses', statusFilter] });
      setDupTarget(null);
      navigate(`/mentor/courses/${res.id}`);
    },
    onError: (e) => {
      toast.error(errMsg(e));
      setDupTarget(null);
    },
  });
  const [dupTarget, setDupTarget] = useState<MentorCourseCard | null>(null);
  const handleDuplicate = (id: string) =>
    setDupTarget(courses.data?.items.find((c) => c.id === id) ?? null);

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <DashboardSidebar
        caption="Panel Mentor"
        items={navItems}
        activeKey="kursus"
        onSelect={(key) => {
          const item = MENTOR_NAV.find((n) => n.key === key);
          if (item) navigate(item.to);
        }}
      />
      <div className="min-w-0 flex-1">
        <PanelHeader caption="Panel Mentor" activeLabel="Daftar Kursus" />
        <div className="w-full px-4 py-8 lg:px-8 lg:py-10">
          {courses.isLoading ? (
            <SkeletonRows />
          ) : (
            <DataTable
              title="Daftar Kursus"
              headerActions={
                <div className="flex items-center gap-2">
                  <SelectPro
                    value={statusFilter}
                    onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}
                  >
                    <SelectTrigger size="md" className="w-40" aria-label="Filter status kursus">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="semua">Semua Status</SelectItem>
                      <SelectItem value="draft">Draf</SelectItem>
                      <SelectItem value="pending_review">Menunggu Peninjauan</SelectItem>
                      <SelectItem value="published">Terbit</SelectItem>
                      <SelectItem value="rejected">Ditolak</SelectItem>
                      <SelectItem value="archived">Arsip</SelectItem>
                    </SelectContent>
                  </SelectPro>
                  <Button className="text-xs" onClick={() => navigate('/mentor/courses/baru')}>
                    <Plus aria-hidden /> Tambah Kursus
                  </Button>
                </div>
              }
              headerExtra={`${(courses.data?.items ?? []).length} kursus`}
              skin="adminlte"
              searchable
              searchPlaceholder="Cari kursus..."
              paginated
              minW="min-w-[760px]"
              emptyMessage="Belum ada kursus. Tekan tombol Tambah Kursus di atas untuk mulai."
              rows={courses.data?.items ?? []}
              rowKey={(c) => c.id}
              columns={[
                {
                  key: 'judul',
                  header: 'Kursus',
                  headerClassName: 'text-center',
                  searchValue: (c) => `${c.title} ${c.slug}`,
                  render: (c) => (
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{c.title}</p>
                      <p className="font-mono text-[10px] text-[var(--fg-soft)]">/{c.slug}</p>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  header: 'Status',
                  headerClassName: 'text-center',
                  cellClassName: 'text-center',
                  render: (c) => (
                    <Stamp
                      tone={
                        c.status === 'published'
                          ? 'terbit'
                          : c.status === 'rejected'
                            ? 'ditolak'
                            : c.status === 'pending_review'
                              ? 'review'
                              : 'draft'
                      }
                    >
                      {courseStatusLabel(c.status)}
                    </Stamp>
                  ),
                },
                {
                  key: 'pendaftar',
                  header: 'Pendaftar',
                  headerClassName: 'text-center',
                  cellClassName: 'text-center',
                  render: (c) => <span className="font-mono font-bold">{c.studentsCount}</span>,
                },
                {
                  key: 'harga',
                  header: 'Harga',
                  headerClassName: 'text-center',
                  cellClassName: 'text-center',
                  render: (c) =>
                    c.isFree ? (
                      <Stamp tone="gratis">Gratis</Stamp>
                    ) : (
                      <span className="font-mono">{formatIDR(c.price)}</span>
                    ),
                },
                {
                  key: 'aksi',
                  header: 'Aksi',
                  headerClassName: 'text-center',
                  cellClassName: 'text-center',
                  render: (c) => {
                    const locked = c.status === 'pending_review' || c.status === 'published';
                    return (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            aria-label={`Aksi untuk ${c.title}`}
                            className="grid h-8 w-8 place-items-center rounded-lg text-[var(--fg-soft)] transition outline-none hover:bg-[var(--bg-soft)] hover:text-[var(--fg)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                          >
                            <MoreHorizontal aria-hidden className="size-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          {locked ? (
                            <DropdownMenuItem onSelect={() => navigate(`/mentor/courses/${c.id}`)}>
                              <Eye aria-hidden /> Pratinjau
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem onSelect={() => handleAddContent(c.id)}>
                              <BookOpen aria-hidden /> Lihat Konten
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem onSelect={() => handleDuplicate(c.id)}>
                            <Copy aria-hidden /> Duplikat
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          {c.status === 'archived' ? (
                            <DropdownMenuItem onSelect={() => handleUnarchive(c.id)}>
                              <ArchiveRestore aria-hidden /> Batalkan Arsip
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem
                              onSelect={() => handleArchive(c.id)}
                              disabled={c.status === 'pending_review'}
                            >
                              <Archive aria-hidden /> Arsip
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    );
                  },
                },
              ]}
            />
          )}
        </div>
      </div>
      <Dialog open={dupTarget !== null} onClose={() => setDupTarget(null)} fit="auto">
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--line)] px-5">
            <h2 className="text-sm font-extrabold">Duplikat Kursus</h2>
            <DialogCloseBtn onClose={() => setDupTarget(null)} />
          </header>
          <div className="px-5 py-5">
            <p className="text-sm text-[var(--fg-soft)]">
              Duplikat kursus <b>{dupTarget?.title}</b> menjadi draf baru (termasuk kurikulum dan
              tugas)?
            </p>
            <div className="mt-4 flex gap-2">
              <Button
                onClick={() => dupTarget && duplicateMut.mutate(dupTarget.id)}
                disabled={duplicateMut.isPending}
                className="text-xs"
              >
                {duplicateMut.isPending ? 'Menduplikasi…' : 'Ya, Duplikat'}
              </Button>
              <Button variant="ghost" onClick={() => setDupTarget(null)} className="text-xs">
                Batal
              </Button>
            </div>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

/**
 * Halaman Tanya Jawab mentor: antrian pertanyaan siswa yang belum dijawab
 * dari semua kursus, dengan badge polling 30 detik dan tombol jawab inline.
 */
/** Halaman global Peserta: semua siswa terdaftar di kursus milik mentor. */
export function MentorQAPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const courseParam = params.get('course');
  const threadParam = params.get('thread');
  const qaCount = useQuery({
    queryKey: ['mentor-qa-count'],
    queryFn: () => countMentorUnansweredQuestions(),
    refetchInterval: 30_000,
  });
  const questions = useQuery({
    queryKey: ['mentor-questions'],
    queryFn: () => listMentorQuestions(50),
    refetchInterval: 30_000,
  });
  const courses = useQuery({
    queryKey: ['mentor-courses-qa'],
    // Hanya kursus terbit — siswa hanya bisa bertanya pada kursus terbit.
    queryFn: () => listMentorCourses('published'),
  });

  // Toast saat ada pertanyaan baru masuk (bandingkan total dengan data sebelumnya).
  const prevTotal = useRef<number | null>(null);
  useEffect(() => {
    const total = questions.data?.total;
    if (total == null) return;
    if (prevTotal.current != null && total > prevTotal.current) {
      toast.success('Ada pertanyaan baru dari siswa.');
    }
    prevTotal.current = total;
  }, [questions.data?.total]);

  const navItems = MENTOR_NAV.map((n) =>
    n.key === 'tanya-jawab' ? { ...n, badge: qaCount.data ?? 0 } : n,
  );

  const items = questions.data?.items ?? [];
  const countByCourse = new Map<string, number>();
  for (const q of items) countByCourse.set(q.courseId, (countByCourse.get(q.courseId) ?? 0) + 1);
  // Kursus detail bersumber dari URL (?course=) — bisa dibuka dari notifikasi.
  const selected = courseParam
    ? ((courses.data?.items ?? []).find((c) => c.id === courseParam) ?? {
        id: courseParam,
        title: 'Kursus',
      })
    : null;

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <DashboardSidebar
        caption="Panel Mentor"
        items={navItems}
        activeKey="tanya-jawab"
        onSelect={(key) => {
          const item = MENTOR_NAV.find((n) => n.key === key);
          if (item) navigate(item.to);
        }}
      />
      <div className="min-w-0 flex-1">
        <PanelHeader caption="Panel Mentor" activeLabel="Tanya Jawab" />
        <div className="w-full px-4 py-8 lg:px-8 lg:py-10">
          <div className="mt-8">
            {selected ? (
              <MentorForumDetailView
                key={selected.id}
                courseId={selected.id}
                courseTitle={selected.title}
                focusThreadId={threadParam ?? undefined}
                onBack={() => {
                  setParams({});
                  qc.invalidateQueries({ queryKey: ['mentor-questions'] });
                  qc.invalidateQueries({ queryKey: ['mentor-qa-count'] });
                }}
              />
            ) : courses.isLoading || questions.isLoading ? (
              <SkeletonRows />
            ) : (courses.data?.items ?? []).length === 0 ? (
              <ChartCard className="px-6 py-10 text-center">
                <p className="font-mono text-xs text-[var(--fg-soft)]">
                  Anda belum punya kursus. Buat kursus dahulu di tab Kursus Dikelola.
                </p>
              </ChartCard>
            ) : (
              <DataTable
                title="Daftar Kursus"
                headerExtra={`${courses.data!.items.length} kursus`}
                skin="adminlte"
                searchable
                paginated
                minW="min-w-[640px]"
                emptyMessage="Belum ada kursus."
                rows={courses.data!.items}
                rowKey={(c) => c.id}
                columns={[
                  {
                    key: 'judul',
                    header: 'Judul Kursus',
                    searchValue: (c) => `${c.title} ${c.slug}`,
                    render: (c) => (
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{c.title}</p>
                        <p className="font-mono text-[10px] text-[var(--fg-soft)]">/{c.slug}</p>
                      </div>
                    ),
                  },
                  {
                    key: 'jumlah',
                    header: 'Pertanyaan Belum Dijawab',
                    render: (c) => (
                      <span className="font-mono font-bold">{countByCourse.get(c.id) ?? 0}</span>
                    ),
                  },
                  {
                    key: 'status',
                    header: 'Status Kursus',
                    render: (c) => (
                      <Stamp
                        tone={
                          c.status === 'published'
                            ? 'terbit'
                            : c.status === 'rejected'
                              ? 'ditolak'
                              : c.status === 'pending_review'
                                ? 'review'
                                : 'draft'
                        }
                      >
                        {courseStatusLabel(c.status)}
                      </Stamp>
                    ),
                  },
                  {
                    key: 'aksi',
                    header: 'Aksi',
                    headerClassName: 'text-center',
                    cellClassName: 'text-center',
                    render: (c) => (
                      <Button
                        variant="outline"
                        className="text-xs"
                        onClick={() => setParams({ course: c.id })}
                      >
                        Detail
                      </Button>
                    ),
                  },
                ]}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Halaman Ulasan: tabel kursus + detail ulasan per kursus, dengan balasan inline. */
export function MentorReviewsPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [selected, setSelected] = useState<{ id: string; title: string } | null>(null);
  const [replyId, setReplyId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const reviews = useQuery({
    queryKey: ['mentor-reviews'],
    queryFn: () => listMentorReviews(1, 50),
  });
  const courses = useQuery({
    queryKey: ['mentor-courses-reviews'],
    // Hanya kursus terbit — ulasan hanya ada pada kursus terbit.
    queryFn: () => listMentorCourses('published'),
  });
  const reply = useMutation({
    mutationFn: (p: { id: string; reply: string }) => replyReview(p.id, p.reply),
    onSuccess: () => {
      setReplyId(null);
      setReplyText('');
      toast.success('Balasan terkirim.');
      qc.invalidateQueries({ queryKey: ['mentor-reviews'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const items = reviews.data?.items ?? [];
  const countByCourse = new Map<string, number>();
  const sumRatingByCourse = new Map<string, { sum: number; count: number }>();
  for (const r of items) {
    countByCourse.set(r.courseId, (countByCourse.get(r.courseId) ?? 0) + 1);
    const agg = sumRatingByCourse.get(r.courseId) ?? { sum: 0, count: 0 };
    agg.sum += r.rating;
    agg.count += 1;
    sumRatingByCourse.set(r.courseId, agg);
  }
  const selectedReviews = selected ? items.filter((r) => r.courseId === selected.id) : [];

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <DashboardSidebar
        caption="Panel Mentor"
        items={MENTOR_NAV}
        activeKey="ulasan"
        onSelect={(key) => {
          const item = MENTOR_NAV.find((n) => n.key === key);
          if (item) navigate(item.to);
        }}
      />
      <div className="min-w-0 flex-1">
        <PanelHeader caption="Panel Mentor" activeLabel="Ulasan" />
        <div className="w-full px-4 py-8 lg:px-8 lg:py-10">
          <div className="mt-8">
            {selected ? (
              <ChartCard className="px-6 py-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-extrabold">{selected.title}</h3>
                    <span className="font-mono text-[11px] text-[var(--fg-soft)]">
                      {selectedReviews.length} ulasan
                    </span>
                  </div>
                  <Button variant="outline" className="text-xs" onClick={() => setSelected(null)}>
                    ← Kembali ke daftar kursus
                  </Button>
                </div>
                {reviews.isLoading ? (
                  <SkeletonRows />
                ) : selectedReviews.length === 0 ? (
                  <p className="py-8 text-center font-mono text-xs text-[var(--fg-soft)]">
                    Belum ada ulasan untuk kursus ini.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {selectedReviews.map((r) => (
                      <ChartCard key={r.id} className="px-6 py-5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold">{r.authorName}</span>
                          <Stamp
                            tone={r.rating >= 4 ? 'terbit' : r.rating >= 3 ? 'review' : 'ditolak'}
                          >
                            {'★'.repeat(r.rating)}
                            {'☆'.repeat(5 - r.rating)}
                          </Stamp>
                          {r.createdAt && (
                            <span className="ml-auto font-mono text-[10px] text-[var(--fg-soft)]">
                              {new Date(r.createdAt).toLocaleDateString('id-ID')}
                            </span>
                          )}
                        </div>
                        {r.review && <p className="mt-2 whitespace-pre-line text-sm">{r.review}</p>}
                        {r.mentorReply ? (
                          <div className="mt-3 rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] px-4 py-3">
                            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--accent-hard)]">
                              Balasan Anda
                            </p>
                            <p className="mt-1 whitespace-pre-line text-sm">{r.mentorReply}</p>
                          </div>
                        ) : replyId === r.id ? (
                          <div className="mt-3 space-y-2">
                            <Textarea
                              rows={2}
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                              placeholder="Tulis balasan…"
                            />
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                className="text-xs"
                                disabled={replyText.trim().length < 2 || reply.isPending}
                                onClick={() => reply.mutate({ id: r.id, reply: replyText.trim() })}
                              >
                                Kirim Balasan
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-xs"
                                onClick={() => {
                                  setReplyId(null);
                                  setReplyText('');
                                }}
                              >
                                Batal
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            className="mt-3 text-xs"
                            onClick={() => setReplyId(r.id)}
                          >
                            Balas
                          </Button>
                        )}
                      </ChartCard>
                    ))}
                  </div>
                )}
              </ChartCard>
            ) : courses.isLoading || reviews.isLoading ? (
              <SkeletonRows />
            ) : (courses.data?.items ?? []).length === 0 ? (
              <ChartCard className="px-6 py-10 text-center">
                <p className="font-mono text-xs text-[var(--fg-soft)]">
                  Anda belum punya kursus. Buat kursus dahulu di tab Kursus Dikelola.
                </p>
              </ChartCard>
            ) : (
              <DataTable
                title="Daftar Kursus"
                headerExtra={`${courses.data!.items.length} kursus`}
                skin="adminlte"
                searchable
                paginated
                minW="min-w-[680px]"
                emptyMessage="Belum ada kursus."
                rows={courses.data!.items}
                rowKey={(c) => c.id}
                columns={[
                  {
                    key: 'judul',
                    header: 'Judul Kursus',
                    searchValue: (c) => `${c.title} ${c.slug}`,
                    render: (c) => (
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{c.title}</p>
                        <p className="font-mono text-[10px] text-[var(--fg-soft)]">/{c.slug}</p>
                      </div>
                    ),
                  },
                  {
                    key: 'jumlah',
                    header: 'Jumlah Ulasan',
                    render: (c) => (
                      <span className="font-mono font-bold">{countByCourse.get(c.id) ?? 0}</span>
                    ),
                  },
                  {
                    key: 'rating',
                    header: 'Rata-rata Penilaian',
                    render: (c) => {
                      const agg = sumRatingByCourse.get(c.id);
                      return agg ? (
                        <span className="font-mono text-xs">
                          {'★'.repeat(Math.round(agg.sum / agg.count))}{' '}
                          {(agg.sum / agg.count).toFixed(1)}
                        </span>
                      ) : (
                        <span className="font-mono text-xs text-[var(--fg-soft)]">—</span>
                      );
                    },
                  },
                  {
                    key: 'status',
                    header: 'Status Kursus',
                    render: (c) => (
                      <Stamp
                        tone={
                          c.status === 'published'
                            ? 'terbit'
                            : c.status === 'rejected'
                              ? 'ditolak'
                              : c.status === 'pending_review'
                                ? 'review'
                                : 'draft'
                        }
                      >
                        {courseStatusLabel(c.status)}
                      </Stamp>
                    ),
                  },
                  {
                    key: 'aksi',
                    header: 'Aksi',
                    headerClassName: 'text-center',
                    cellClassName: 'text-center',
                    render: (c) => (
                      <Button
                        variant="outline"
                        className="text-xs"
                        onClick={() => setSelected({ id: c.id, title: c.title })}
                      >
                        Detail
                      </Button>
                    ),
                  },
                ]}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Detail Tanya Jawab per kursus: tampilan mengikuti halaman belajar siswa —
 * kartu forum diskusi di tengah dan sidebar "Konten kursus" di kanan.
 * Sidebar hanya memuat penanda bab, unit, dan forum diskusi: mentor hanya
 * bisa membuka forum unit, bukan materi/tugasnya.
 */
function MentorForumDetailView({
  courseId,
  focusThreadId,
  onBack,
}: {
  courseId: string;
  courseTitle: string;
  /** Utas yang disorot saat dibuka dari notifikasi. */
  focusThreadId?: string;
  onBack: () => void;
}) {
  const collapsed = useSidebarCollapsed();
  const [activeLecId, setActiveLecId] = useState<string | null>(null);

  const detail = useQuery({
    queryKey: ['mentor-course-detail-qa', courseId],
    queryFn: () => mentorCourseDetail(courseId),
  });

  /** Materi bertipe diskusi — forum sekarang melekat pada materi, bukan unit. */
  const discussionLectures = useMemo(
    () =>
      (detail.data?.curriculum ?? []).flatMap((sec) =>
        sec.subsections.flatMap((sub) =>
          sub.lectures
            .filter((l) => l.type === 'discussion')
            .map((l) => ({
              id: l.id,
              title: l.title,
              subTitle: sub.title,
              secTitle: sec.title,
            })),
        ),
      ),
    [detail.data],
  );
  const active =
    discussionLectures.find((d) => d.id === activeLecId) ?? discussionLectures[0] ?? null;

  return (
    <div className="flex items-start gap-6 xl:gap-8">
      <div className="min-w-0 flex-1">
        {detail.isLoading ? (
          <SkeletonRows />
        ) : discussionLectures.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--line)] px-6 py-12 text-center">
            <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-xl bg-[var(--chip)] text-2xl">
              💬
            </div>
            <p className="text-lg font-extrabold">Belum ada materi diskusi</p>
            <p className="mt-1.5 text-sm text-[var(--fg-soft)]">
              Tambahkan materi bertipe Diskusi pada kurikulum agar bisa menjawab pertanyaan pelajar
              di sini.
            </p>
            <Button variant="outline" className="mt-5 text-xs" onClick={onBack}>
              ← Kembali ke daftar kursus
            </Button>
          </div>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-3 font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--fg-soft)]">
              <span>
                {active
                  ? `${active.secTitle} › ${active.subTitle} · ${active.title}`
                  : 'Semua forum diskusi'}
              </span>
              <span>· FORUM DISKUSI</span>
            </div>
            <CourseDiscussions
              courseId={courseId}
              activeLectureId={active?.id}
              title={active ? `Forum Diskusi — ${active.title}` : 'Forum Diskusi'}
              composerPlaceholder="Balas pertanyaan pelajar pada materi ini…"
              focusThreadId={focusThreadId}
              hidePathChips
            />
            <Button variant="outline" className="mt-6 text-xs" onClick={onBack}>
              ← Kembali ke daftar kursus
            </Button>
          </>
        )}
      </div>

      {/* Sidebar kanan: daftar materi diskusi per unit */}
      <aside
        className={cn(
          'hidden w-[340px] shrink-0 flex-col border-l border-[var(--line)] bg-[var(--card)] xl:w-[400px] lg:sticky lg:flex',
          collapsed ? 'lg:top-12 lg:h-[calc(100vh-3rem)]' : 'lg:top-16 lg:h-[calc(100vh-4rem)]',
        )}
      >
        <div className="border-b border-[var(--line)] px-4 py-3">
          <p className="text-[14px] font-extrabold">Konten kursus</p>
          <p className="mt-0.5 font-mono text-[10px] text-[var(--fg-soft)]">MATERI DISKUSI</p>
        </div>
        <div className="flex-1 overflow-y-auto">
          {detail.isLoading ? (
            <div className="p-4">
              <SkeletonRows />
            </div>
          ) : discussionLectures.length === 0 ? (
            <p className="px-4 py-6 font-mono text-xs text-[var(--fg-soft)]">
              Belum ada materi diskusi di kursus ini.
            </p>
          ) : (
            <div className="divide-y divide-[var(--line)]">
              {(detail.data?.curriculum ?? []).map((sec, si) => {
                const secDiscussions = discussionLectures.filter((d) => d.secTitle === sec.title);
                if (secDiscussions.length === 0) return null;
                return (
                  <div key={sec.id}>
                    <div className="border-b border-[var(--line)] bg-[var(--bg-soft)]/70 px-4 py-3">
                      <p className="text-[14px] font-bold leading-snug text-[var(--fg)]">
                        Bagian {si + 1}: {sec.title}
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-[var(--fg-soft)]">
                        {secDiscussions.length} materi diskusi
                      </p>
                    </div>
                    {secDiscussions.map((d) => {
                      const isActive = active?.id === d.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setActiveLecId(d.id)}
                          className={cn(
                            'flex w-full items-start gap-3 border-l-4 px-4 py-3 text-left transition',
                            isActive
                              ? 'border-[var(--accent)] bg-[var(--chip)]'
                              : 'border-transparent hover:bg-[var(--bg-soft)]/70',
                          )}
                        >
                          <div className="min-w-0 flex-1">
                            <p
                              className={cn(
                                'text-[14px] leading-snug',
                                isActive
                                  ? 'font-bold text-[var(--fg)]'
                                  : 'font-medium text-[var(--fg)]',
                              )}
                            >
                              {d.title}
                            </p>
                            <span className="mt-1 inline-flex items-center gap-1 font-mono text-[12px] text-[var(--fg-soft)]">
                              💬 {d.subTitle}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

/** Bagian editor kursus — tampil di sidebar utama di bawah tombol kembali. */
const COURSE_EDITOR_TABS = [
  { key: 'detail', label: 'Detail Kursus', icon: FileText },
  { key: 'kurikulum', label: 'Kurikulum & Kuis', icon: BookOpen },
  { key: 'tugas', label: 'Tugas', icon: ClipboardList },
  { key: 'sertifikat', label: 'Sertifikat', icon: Award },
] as const;

type CourseEditorTab = (typeof COURSE_EDITOR_TABS)[number]['key'];

export function MentorCourseEdit() {
  const { courseId } = useParams<{ courseId: string }>();
  const isNew = courseId === 'baru';
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const cats = useQuery({ queryKey: ['cats'], queryFn: listCategories });
  const detail = useQuery({
    queryKey: ['mentor-course', courseId],
    enabled: !isNew,
    queryFn: () => mentorCourseDetail(courseId!),
  });

  const rawTab = params.get('tab');
  const activeTab: CourseEditorTab = COURSE_EDITOR_TABS.some((t) => t.key === rawTab)
    ? (rawTab as CourseEditorTab)
    : 'detail';
  const editing = !isNew && Boolean(detail.data);

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <DashboardSidebar
        caption="Panel Mentor"
        items={[
          { key: 'back', label: 'Kembali ke Daftar Kursus', icon: ArrowLeft },
          // Menu bagian editor muncul hanya saat mengedit kursus yang sudah ada
          ...(editing
            ? COURSE_EDITOR_TABS.map((t) => ({
                key: t.key,
                label: t.label,
                icon: t.icon,
                group: 'Editor Kursus',
              }))
            : []),
        ]}
        activeKey={editing ? activeTab : 'back'}
        onSelect={(key) => {
          if (key === 'back') navigate('/mentor/kursus');
          else setParams({ tab: key });
        }}
      />
      <div className="min-w-0 flex-1">
        <PanelHeader caption="Panel Mentor" activeLabel="Ubah Kursus" />
        <div className="w-full px-4 py-8 lg:px-8 lg:py-10">
          {isNew ? (
            cats.data ? (
              <CourseForm
                categories={cats.data}
                onCreated={(id) => navigate(`/mentor/courses/${id}`)}
              />
            ) : (
              <p className="font-mono text-sm">Memuat kategori…</p>
            )
          ) : detail.isError ? (
            // URL kursus milik mentor lain / tidak dikenal (403/404) — jangan
            // biarkan skeleton tanpa akhir; tampilkan pesan + jalan keluar.
            <div className="rounded-xl border border-dashed border-[var(--line)] px-6 py-12 text-center">
              <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-xl bg-[var(--chip)] text-2xl">
                🔒
              </div>
              <p className="text-lg font-extrabold">Kursus tidak dapat dibuka</p>
              <p className="mt-1.5 text-sm text-[var(--fg-soft)]">
                {errMsg(detail.error) || 'Kursus tidak ditemukan atau bukan milik Anda.'}
              </p>
              <Button
                variant="outline"
                className="mt-5 text-xs"
                onClick={() => navigate('/mentor')}
              >
                ← Semua kursus
              </Button>
            </div>
          ) : detail.data ? (
            <MentorCourseEditor
              courseId={courseId!}
              data={detail.data}
              tab={activeTab}
              onTabChange={(t) => setParams({ tab: t })}
            />
          ) : (
            <SkeletonRows />
          )}
        </div>
      </div>
    </div>
  );
}

function CourseForm({
  categories,
  onCreated,
}: {
  categories: CategoryDto[];
  onCreated: (id: string) => void;
}) {
  const qc = useQueryClient();
  const [form, setForm] = useState<CourseUpsertPayload>({
    title: '',
    categoryId: categories[0]?.id ?? '',
    summary: '',
    description: '',
    price: 0,
    difficulty: 'beginner',
    language: 'id',
    learnings: [],
    requirements: [],
  });
  const [learningsText, setLearningsText] = useState('');
  const [reqsText, setReqsText] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    setError('');
    try {
      const created = await createMentorCourse({
        ...form,
        learnings: learningsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        requirements: reqsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      await qc.invalidateQueries({ queryKey: ['mentor-courses'] });
      onCreated(created.data.course.id);
    } catch (e) {
      setError(
        String((e as { response?: { data?: { message?: string } } }).response?.data?.message ?? e),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <ChartCard className="px-6 py-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Susun kursus baru</h1>
      <p className="mb-5 mt-1 font-mono text-[11px] tracking-widest text-[var(--fg-soft)]">
        STATUS AWAL: DRAF · SETELAH DITINJAU DITERBITKAN
      </p>
      <FormGrid>
        <Field label="JUDUL">
          <Input
            value={form.title ?? ''}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
        </Field>
        <Field label="KATEGORI">
          <Select
            value={form.categoryId ?? ''}
            onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id} className="bg-[var(--card)] text-[var(--fg)]">
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="HARGA (0 GRATIS)">
          <CurrencyInput
            value={form.price ?? 0}
            onChange={(price) => setForm({ ...form, price })}
          />
        </Field>
        <Field label="TINGKAT KESULITAN">
          <Select
            value={form.difficulty ?? 'beginner'}
            onChange={(e) =>
              setForm({ ...form, difficulty: e.target.value as CourseUpsertPayload['difficulty'] })
            }
          >
            {DIFFICULTY_OPTIONS.map((d) => (
              <option key={d.value} value={d.value} className="bg-[var(--card)] text-[var(--fg)]">
                {d.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="BAHASA">
          <Select
            value={form.language ?? 'id'}
            onChange={(e) =>
              setForm({ ...form, language: e.target.value as CourseUpsertPayload['language'] })
            }
          >
            {LANGUAGE_OPTIONS.map((l) => (
              <option key={l.value} value={l.value} className="bg-[var(--card)] text-[var(--fg)]">
                {l.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="RINGKASAN (10-300 KARAKTER)">
          <Input
            value={form.summary ?? ''}
            onChange={(e) => setForm({ ...form, summary: e.target.value })}
          />
        </Field>
        <Field
          label={`DESKRIPSI (MIN 100 KARAKTER · ${(form.description ?? '').trim().length}/100)`}
          full
        >
          <Textarea
            rows={5}
            value={form.description ?? ''}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Jelaskan materi, manfaat, dan target peserta kursus (minimal 100 karakter)…"
          />
        </Field>
        <Field label="YANG DIPELAJARI (1 POIN PER BARIS · MAKS 120 KARAKTER/BARIS)">
          <Textarea
            rows={4}
            value={learningsText}
            onChange={(e) => setLearningsText(e.target.value)}
            placeholder="Contoh:&#10;Memahami protokol keselamatan pasien&#10;Mampu menerapkan komunikasi SBAR"
          />
        </Field>
        <Field label="PRASYARAT (1 POIN PER BARIS · MAKS 160 KARAKTER/BARIS)">
          <Textarea
            rows={4}
            value={reqsText}
            onChange={(e) => setReqsText(e.target.value)}
            placeholder="Contoh:&#10;Tidak ada prasyarat khusus"
          />
        </Field>
      </FormGrid>
      {error && (
        <Alert variant="destructive" className="mt-3">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Button onClick={submit} disabled={saving} className="mt-5">
        {saving ? 'Menyimpan…' : 'Buat Draf'}
      </Button>
    </ChartCard>
  );
}

function MentorCourseEditor({
  courseId,
  data,
  tab,
}: {
  courseId: string;
  data: MentorCourseDetail;
  /** Tab aktif dikendalikan dari sidebar utama (?tab=). */
  tab: CourseEditorTab | 'peserta' | 'ulasan';
  onTabChange: (tab: CourseEditorTab) => void;
}) {
  const qc = useQueryClient();
  const [msg, setMsg] = useState('');
  // Kursus pending_review / published terkunci: hanya bisa dilihat & dipratinjau.
  // Konten hanya bisa diubah saat draft / rejected.
  const editable = ['draft', 'rejected'].includes(data.course.status);

  const [form, setForm] = useState<CourseUpsertPayload>({
    title: data.course.title,
    summary: data.course.summary,
    description: data.course.description,
    price: data.course.price,
    difficulty: (data.course.difficulty as CourseUpsertPayload['difficulty']) ?? 'beginner',
    language: (data.course.language as CourseUpsertPayload['language']) ?? 'id',
    learnings: data.course.learnings ?? [],
    requirements: data.course.requirements ?? [],
  });
  const [learningsText, setLearningsText] = useState((data.course.learnings ?? []).join('\n'));
  const [requirementsText, setRequirementsText] = useState(
    (data.course.requirements ?? []).join('\n'),
  );
  const [autoSave, setAutoSave] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const lastSavedRef = useRef<string>(JSON.stringify(form));
  const skipAutoRef = useRef(true);
  // Upload media ala Udemy: pilih file -> tombol Upload File -> presign + PUT -> autosave
  const thumbInput = useRef<HTMLInputElement>(null);
  const promoInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<'thumb' | 'promo' | null>(null);
  const [progress, setProgress] = useState(0);
  // Pesan gagal unggah thumbnail: ditampilkan di bawah penanda persen (kotak jadi "Gagal").
  const [thumbUploadError, setThumbUploadError] = useState('');
  const [editingMedia, setEditingMedia] = useState<'thumb' | 'promo' | null>(null);
  const promoUrlQ = useQuery({
    queryKey: ['course-promo-url', courseId, data.course.promoVideoKey],
    enabled: Boolean(data.course.promoVideoKey),
    queryFn: () => getMediaPlaybackUrl(data.course.promoVideoKey!),
  });

  const uploadMedia = async (kind: 'thumb' | 'promo', file: File) => {
    setUploading(kind);
    setProgress(0);
    if (kind === 'thumb') setThumbUploadError('');
    try {
      // Validasi klien untuk thumbnail: tolak tipe/ekstensi di luar JPG/PNG/WebP
      // lebih awal agar penanda persen tidak pernah tampil sebagai 100%.
      if (kind === 'thumb' && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        setThumbUploadError('File/ekstensi tidak sesuai — gunakan gambar JPG/PNG/WebP.');
        return;
      }
      const presign = await presignUpload({
        kind: kind === 'thumb' ? 'thumbnail' : 'video',
        filename: file.name,
        contentType: file.type,
        size: file.size,
      });
      // PUT manual via XHR agar bisa menampilkan progres persen.
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', presign.url);
        xhr.setRequestHeader('Content-Type', file.type);
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) setProgress(Math.round((e.loaded / e.total) * 100));
        };
        xhr.onload = () =>
          xhr.status >= 200 && xhr.status < 300
            ? resolve()
            : reject(new Error(`HTTP ${xhr.status}`));
        xhr.onerror = () => reject(new Error('Gagal mengunggah'));
        xhr.send(file);
      });
      setProgress(100);
      const thumbnailKey =
        kind === 'thumb'
          ? (await api.post<{ key: string }>('/media/complete-thumbnail', { key: presign.key }))
              .data.key
          : undefined;
      const patch: CourseUpsertPayload =
        kind === 'thumb' ? { thumbnailKey } : { promoVideoKey: presign.key };
      await updateMentorCourse(courseId, patch);
      setForm((f) => ({ ...f, ...patch }));
      lastSavedRef.current = JSON.stringify({ ...form, ...patch });
      setMsg(kind === 'thumb' ? 'Thumbnail diunggah.' : 'Video promosi diunggah.');
      qc.invalidateQueries({ queryKey: ['mentor-course', courseId] });
      qc.invalidateQueries({ queryKey: ['course-completeness', courseId] });
      qc.invalidateQueries({ queryKey: ['course-promo-url', courseId] });
    } catch (e) {
      // Tandai gagal khusus thumbnail agar kotak persen tidak kembali ke 100%.
      if (kind === 'thumb') setThumbUploadError(errMsg(e));
      setMsg(errMsg(e));
    } finally {
      setUploading(null);
      setEditingMedia(null);
    }
  };

  const saveDetail = useMutation({
    mutationFn: (payload?: CourseUpsertPayload) => updateMentorCourse(courseId, payload ?? form),
    onSuccess: (_data, payload) => {
      const saved = payload ?? form;
      lastSavedRef.current = JSON.stringify(saved);
      setMsg('Detail tersimpan.');
      setAutoSave('saved');
      qc.invalidateQueries({ queryKey: ['mentor-course', courseId] });
      qc.invalidateQueries({ queryKey: ['course-completeness', courseId] });
    },
    onError: (e) => {
      setMsg(errMsg(e));
      setAutoSave('error');
    },
  });

  // Autosave draf detail (debounce)
  useEffect(() => {
    if (!editable) return;
    // lewati render awal agar tidak langsung menyimpan data yang baru dimuat
    if (skipAutoRef.current) {
      skipAutoRef.current = false;
      lastSavedRef.current = JSON.stringify(form);
      return;
    }
    const snapshot = JSON.stringify(form);
    if (snapshot === lastSavedRef.current) return;
    // validasi minimal sebelum autosave
    if ((form.title?.trim().length ?? 0) < 5 || (form.summary?.trim().length ?? 0) < 10) return;
    setAutoSave('saving');
    const t = setTimeout(() => {
      saveDetail.mutate(form);
    }, 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, editable, courseId]);

  const submitReview = useMutation({
    mutationFn: () => submitMentorCourse(courseId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['mentor-course', courseId] });
      qc.invalidateQueries({ queryKey: ['course-completeness', courseId] });
      // Pastikan kursus langsung tampil di daftar "Kursus Dikelola" tanpa refresh.
      qc.invalidateQueries({ queryKey: ['mentor-courses'] });
      qc.invalidateQueries({ queryKey: ['mentor-stats'] });
      toast.success('Kursus diajukan untuk ditinjau.');
    },
    onError: (e) => setMsg(errMsg(e)),
  });

  // Checklist kelengkapan ala Udemy: kursus harus lengkap sebelum diajukan review.
  const completeness = useQuery({
    queryKey: ['course-completeness', courseId],
    queryFn: () => getCourseCompleteness(courseId),
    enabled: editable && (data.course.status === 'draft' || data.course.status === 'rejected'),
  });
  const readyToSubmit = completeness.data?.ready ?? false;

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Stamp tone={stampFor(data.course.status)}>{courseStatusLabel(data.course.status)}</Stamp>
        {data.course.status === 'published' && (
          <Alert className="py-2">
            <AlertDescription>
              Kursus terbit. Perbaikan apa pun pada detail/kurikulum otomatis memasukkannya ke
              antrean peninjauan ulang — siswa tetap bisa mengakses materi.
            </AlertDescription>
          </Alert>
        )}
        {data.course.status === 'pending_review' && (
          <Alert className="py-2">
            <AlertDescription>
              Menunggu peninjauan admin — siswa tetap dapat mengakses materi selama antrean.
            </AlertDescription>
          </Alert>
        )}
        {data.course.rejectionNote && (
          <Alert variant="destructive" className="py-2">
            <AlertDescription>CATATAN ADMIN: {data.course.rejectionNote}</AlertDescription>
          </Alert>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Link to={`/belajar/${courseId}?preview=1`}>
            <Button variant="outline" className="text-xs">
              Pratinjau sebagai Siswa
            </Button>
          </Link>
          {editable && (data.course.status === 'draft' || data.course.status === 'rejected') && (
            <Button
              onClick={() => submitReview.mutate()}
              disabled={submitReview.isPending || !readyToSubmit}
              title={
                readyToSubmit
                  ? undefined
                  : 'Lengkapi checklist di bawah sebelum mengajukan peninjauan'
              }
              className="text-xs"
            >
              {submitReview.isPending ? 'Mengajukan…' : 'Ajukan Peninjauan'}
            </Button>
          )}
        </div>
      </div>
      {completeness.data && !completeness.data.ready && (
        <CompletenessChecklist items={completeness.data.items} />
      )}
      {/* Menu bagian editor (Detail/Kurikulum/...) kini ada di sidebar utama. */}
      <div className="min-w-0 flex-1">
        {tab === 'detail' ? (
          <ChartCard className="px-6 py-8">
            <div className="space-y-7">
              <UField label="Judul kursus" hint="Judul harus jelas, menarik, dan mudah dicari.">
                <div className="relative">
                  <Input
                    value={form.title ?? ''}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    maxLength={140}
                    disabled={!editable}
                    className="pr-14"
                  />
                  <InCounter value={form.title ?? ''} max={140} />
                </div>
              </UField>

              <UField
                label="Ringkasan"
                hint="Gunakan 1-2 kata kunci utama dan sebutkan 3-4 area terpenting yang dibahas di kursus."
              >
                <div className="relative">
                  <Input
                    value={form.summary ?? ''}
                    onChange={(e) => setForm({ ...form, summary: e.target.value })}
                    maxLength={300}
                    disabled={!editable}
                    className="pr-14"
                  />
                  <InCounter value={form.summary ?? ''} max={300} />
                </div>
              </UField>

              <UField
                label="Deskripsi"
                hint="Deskripsi minimal 100 karakter — jelaskan apa yang dipelajari siswa."
              >
                <div className="relative">
                  <Textarea
                    rows={5}
                    value={form.description ?? ''}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    disabled={!editable}
                  />
                  <span className="pointer-events-none absolute bottom-2.5 right-3 font-mono text-xs text-[var(--fg-soft)]">
                    {(form.description ?? '').length}
                  </span>
                </div>
              </UField>

              <UField
                label="Yang dipelajari"
                hint="Satu poin per baris (2–120 karakter per baris, maks. 12 baris) — tampil di bawah deskripsi saat pratinjau & detail kursus."
              >
                <Textarea
                  rows={4}
                  value={learningsText}
                  onChange={(e) => {
                    const val = e.target.value;
                    setLearningsText(val);
                    setForm({
                      ...form,
                      learnings: val
                        .split('\n')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    });
                  }}
                  placeholder="Contoh: Memahami protokol keselamatan pasien&#10;Mampu menerapkan komunikasi efektif SBAR"
                  disabled={!editable}
                />
              </UField>

              <UField
                label="Prasyarat"
                hint="Satu poin per baris (2–160 karakter per baris, maks. 12 baris) — pengetahuan atau alat yang perlu disiapkan peserta."
              >
                <Textarea
                  rows={3}
                  value={requirementsText}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRequirementsText(val);
                    setForm({
                      ...form,
                      requirements: val
                        .split('\n')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    });
                  }}
                  placeholder="Contoh: Tidak ada prasyarat khusus"
                  disabled={!editable}
                />
              </UField>

              <div>
                <p className="mb-2 text-sm font-bold">Info dasar</p>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <span className="mb-1.5 block text-sm font-bold">Harga (Rp, 0 = gratis)</span>

                    <CurrencyInput
                      value={form.price ?? 0}
                      onChange={(price) => setForm({ ...form, price })}
                      disabled={!editable}
                    />
                    <p className="mb-2 text-xs text-[var(--fg-soft)]">
                      Kursus berbayar minimal Rp1.000. Kupon dapat memberikan diskon hingga 100%.
                    </p>
                  </div>
                  <div>
                    <span className="mb-1.5 block text-sm font-bold">Tingkat kesulitan</span>
                    <Select
                      value={form.difficulty ?? 'beginner'}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          difficulty: e.target.value as CourseUpsertPayload['difficulty'],
                        })
                      }
                      disabled={!editable}
                    >
                      {DIFFICULTY_OPTIONS.map((d) => (
                        <option
                          key={d.value}
                          value={d.value}
                          className="bg-[var(--card)] text-[var(--fg)]"
                        >
                          {d.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <span className="mb-1.5 block text-sm font-bold">Bahasa</span>
                    <Select
                      value={form.language ?? 'id'}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          language: e.target.value as CourseUpsertPayload['language'],
                        })
                      }
                      disabled={!editable}
                    >
                      {LANGUAGE_OPTIONS.map((l) => (
                        <option
                          key={l.value}
                          value={l.value}
                          className="bg-[var(--card)] text-[var(--fg)]"
                        >
                          {l.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
              </div>

              <div>
                <p className="mb-2 text-sm font-bold">Thumbnail kursus</p>
                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="grid aspect-video place-items-center overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--bg-soft)]">
                    {data.course.thumbnailUrl ? (
                      <img
                        src={data.course.thumbnailUrl}
                        alt="Thumbnail kursus"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="p-6 text-center font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                        Belum ada thumbnail
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm text-[var(--fg-soft)]">
                      Unggah gambar thumbnail di sini. Panduan: <b>750×422 piksel</b> (rasio 16:9),
                      format JPG/PNG/WebP — hindari teks di dalam gambar.
                    </p>
                    <div className="mt-3 flex gap-2">
                      {uploading === 'thumb' ? (
                        <div className="grid flex-1 place-items-center rounded-lg border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-4 py-2.5 font-mono text-sm font-bold text-[var(--accent-hard)]">
                          {progress}%
                        </div>
                      ) : data.course.thumbnailKey && editingMedia !== 'thumb' ? (
                        <>
                          {thumbUploadError ? (
                            <div className="grid flex-1 place-items-center rounded-lg border border-[var(--stamp)]/40 bg-[var(--stamp)]/10 px-4 py-2.5 font-mono text-sm font-bold text-[var(--stamp)]">
                              Gagal
                            </div>
                          ) : (
                            <div className="grid flex-1 place-items-center rounded-lg border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-4 py-2.5 font-mono text-sm font-bold text-[var(--accent-hard)]">
                              100%
                            </div>
                          )}
                          <Button
                            variant="outline"
                            className="text-xs"
                            disabled={!editable}
                            onClick={() => setEditingMedia('thumb')}
                          >
                            Ganti
                          </Button>
                        </>
                      ) : (
                        <Input
                          readOnly
                          value="Tidak ada file dipilih — klik untuk memilih"
                          className="flex-1 cursor-pointer"
                          onClick={() => thumbInput.current?.click()}
                          disabled={uploading !== null || !editable}
                        />
                      )}
                    </div>
                    {thumbUploadError && (
                      <p className="mt-2 text-xs text-[var(--stamp)]">{thumbUploadError}</p>
                    )}
                    <input
                      ref={thumbInput}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void uploadMedia('thumb', f);
                        e.target.value = '';
                      }}
                    />
                  </div>
                </div>
              </div>

              <div>
                <p className="mb-2 text-sm font-bold">Video promosi</p>
                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="grid aspect-video place-items-center overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--bg-soft)]">
                    {promoUrlQ.data ? (
                      <video
                        src={promoUrlQ.data}
                        controls
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <span className="p-6 text-center font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                        Belum ada video promosi
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm text-[var(--fg-soft)]">
                      Video promosi adalah cara cepat memberi pratinjau kursus — siswa yang ragu
                      lebih mungkin mendaftar bila video promosinya menarik. Format MP4/WebM.
                    </p>
                    <div className="mt-3 flex gap-2">
                      {uploading === 'promo' ? (
                        <div className="grid flex-1 place-items-center rounded-lg border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-4 py-2.5 font-mono text-sm font-bold text-[var(--accent-hard)]">
                          {progress}%
                        </div>
                      ) : data.course.promoVideoKey && editingMedia !== 'promo' ? (
                        <>
                          <div className="grid flex-1 place-items-center rounded-lg border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-4 py-2.5 font-mono text-sm font-bold text-[var(--accent-hard)]">
                            100%
                          </div>
                          <Button
                            variant="outline"
                            className="text-xs"
                            disabled={!editable}
                            onClick={() => setEditingMedia('promo')}
                          >
                            Ganti
                          </Button>
                        </>
                      ) : (
                        <Input
                          readOnly
                          value="Tidak ada file dipilih — klik untuk memilih"
                          className="flex-1 cursor-pointer"
                          onClick={() => promoInput.current?.click()}
                          disabled={uploading !== null || !editable}
                        />
                      )}
                    </div>
                    <input
                      ref={promoInput}
                      type="file"
                      accept="video/mp4,video/webm"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void uploadMedia('promo', f);
                        e.target.value = '';
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 border-t border-dashed border-[var(--line)] pt-5">
                {editable && (
                  <Button onClick={() => saveDetail.mutate()} disabled={saveDetail.isPending}>
                    {saveDetail.isPending ? 'Menyimpan…' : 'Simpan Detail'}
                  </Button>
                )}
                {editable && (
                  <span className="font-mono text-[11px] text-[var(--fg-soft)]">
                    {autoSave === 'saving' && 'Menyimpan draf…'}
                    {autoSave === 'saved' && 'Draf tersimpan otomatis'}
                    {autoSave === 'error' && 'Gagal menyimpan otomatis'}
                  </span>
                )}
                {msg && <span className="font-mono text-xs text-[var(--accent-hard)]">{msg}</span>}
              </div>
            </div>
          </ChartCard>
        ) : tab === 'kurikulum' ? (
          <CurriculumEditor courseId={courseId} data={data} />
        ) : tab === 'tugas' ? (
          <AssignmentsPanel courseId={courseId} editable={editable} />
        ) : tab === 'ulasan' ? (
          <ReviewsPanel courseId={courseId} />
        ) : tab === 'sertifikat' ? (
          <CertificateTemplatePanel courseId={courseId} data={data} />
        ) : (
          <ParticipantsPanel courseId={courseId} />
        )}
      </div>
    </>
  );
}

/** Field ala Udemy: label tebal di atas, teks bantuan di bawah input. */
function UField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <span className="mb-1.5 block text-sm font-bold">{label}</span>
      {children}
      {hint && <p className="mt-1.5 text-xs text-[var(--fg-soft)]">{hint}</p>}
    </div>
  );
}

/** Counter sisa karakter ala Udemy — absolut di dalam input. */
function InCounter({ value, max }: { value: string; max: number }) {
  return (
    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-xs text-[var(--fg-soft)]">
      {Math.max(0, max - value.length)}
    </span>
  );
}

/** Ubah HTML (instruksi RichEditor) menjadi teks polos: buang semua tag elemen & gambar, decode entity umum. */
function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/g, "'")
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

/** Checklist kelengkapan kursus (ala Udemy) — tampil di atas editor selama belum lengkap. */
function CompletenessChecklist({
  items,
}: {
  items: Array<{ key: string; label: string; done: boolean }>;
}) {
  const doneCount = items.filter((i) => i.done).length;
  return (
    <ChartCard className="mb-5 px-6 py-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--accent-hard)]">
          Checklist Kelengkapan Kursus
        </p>
        <span className="font-mono text-[10px] text-[var(--fg-soft)]">
          {doneCount}/{items.length} selesai
        </span>
      </div>
      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-[var(--bg-soft)]">
        <div
          className="h-full rounded-full bg-[var(--accent)] transition-all"
          style={{ width: `${(doneCount / Math.max(1, items.length)) * 100}%` }}
        />
      </div>
      <ul className="space-y-1.5">
        {items.map((i) => (
          <li key={i.key} className="flex items-start gap-2 text-sm">
            <span
              className={cn(
                'mt-0.5 font-mono text-xs',
                i.done ? 'text-emerald-500' : 'text-[var(--fg-soft)]',
              )}
            >
              {i.done ? '✓' : '○'}
            </span>
            <span className={i.done ? 'text-[var(--fg-soft)] line-through' : ''}>{i.label}</span>
          </li>
        ))}
      </ul>
    </ChartCard>
  );
}

/** Baris tugas terpasang di daftar materi (nomor lanjut setelah materi terakhir) + tombol EDIT. */
function AttachedTugasRow({
  courseIdRef,
  assignment,
  index,
  editable,
  sectionId,
  subSectionId,
}: {
  courseIdRef: string;
  assignment: AssignmentDto;
  index: number;
  editable: boolean;
  sectionId: string;
  subSectionId?: string;
}) {
  const [editing, setEditing] = useState(false);
  const qc = useQueryClient();
  // Hapus dari list = lepas penempatan: tugas kembali ke "Tugas akhir kursus",
  // tidak ikut terhapus (pengelolaan penuh tetap di tab Tugas).
  const detach = useMutation({
    mutationFn: () => updateMentorAssignment(assignment.id, { subSectionId: '', sectionId: '' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['mentor-assignments'] });
      qc.invalidateQueries({ queryKey: ['mentor-course', courseIdRef] });
      qc.invalidateQueries({ queryKey: ['course-completeness', courseIdRef] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <div>
      <div className="flex items-center gap-2 py-1 text-left text-sm">
        {editable && (
          <span
            aria-hidden
            title="Geser untuk mengurutkan materi"
            className="grid w-4 shrink-0 cursor-grab place-items-center text-[var(--fg-soft)] active:cursor-grabbing"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </span>
        )}
        <span className="w-6 shrink-0 font-mono text-[10px] font-bold text-[var(--fg-soft)]">
          {String(index).padStart(2, '0')}
        </span>
        <span className="w-14 shrink-0 font-mono text-[9px] uppercase text-[var(--fg-soft)]">
          tugas
        </span>
        <span className="min-w-0 flex-1 truncate">
          {assignment.title}
          {assignment.isPreview && (
            <span className="ml-2 font-mono text-[9px] text-[var(--accent)]">PRATINJAU</span>
          )}
        </span>
        {editable && (
          <>
            <button
              onClick={() => setEditing(true)}
              className="font-mono text-[10px] text-[var(--accent)] underline"
            >
              UBAH
            </button>
            <button
              onClick={() => {
                void confirmDialog({
                  title: subSectionId
                    ? 'Hapus tugas dari unit ini?'
                    : 'Hapus tugas dari modul ini?',
                  message: `${assignment.title} dilepas dari ${subSectionId ? 'unit' : 'modul'} ini dan kembali ke "Tugas akhir kursus". Tugas beserta pengumpulannya tidak terhapus dan tetap bisa dikelola di tab Tugas.`,
                  confirmText: 'Hapus',
                  danger: true,
                }).then((ok) => ok && detach.mutate());
              }}
              disabled={detach.isPending}
              className="font-mono text-[10px] text-[var(--stamp)] underline"
            >
              {detach.isPending ? 'MENGHAPUS…' : 'HAPUS'}
            </button>
          </>
        )}
      </div>
      {editing && (
        <EditTugasDialog
          courseId={courseIdRef}
          assignment={assignment}
          sectionId={sectionId}
          subSectionId={subSectionId}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}

/** Dialog edit tugas terpasang: ubah judul, ganti tugas di slot ini, atau tandai pratinjau gratis. */
function EditTugasDialog({
  courseId,
  assignment,
  sectionId,
  subSectionId,
  onClose,
}: {
  courseId: string;
  assignment: AssignmentDto;
  sectionId: string;
  subSectionId?: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const assignments = useQuery({
    queryKey: ['mentor-assignments', courseId],
    queryFn: () => listMentorAssignments(courseId),
  });
  const list = assignments.data ?? [];
  const [pickedId, setPickedId] = useState(assignment.id);
  const picked = list.find((a) => a.id === pickedId) ?? assignment;
  const [title, setTitle] = useState(assignment.title);
  const [isPreview, setIsPreview] = useState(Boolean(assignment.isPreview));
  const [error, setError] = useState('');

  const save = useMutation({
    mutationFn: async () => {
      const placement = subSectionId
        ? { subSectionId, sectionId: '' }
        : { subSectionId: '', sectionId };
      // Ganti tugas di slot ini: tugas lama lepas ke akhir kursus, yang baru pindah ke sini.
      if (pickedId !== assignment.id) {
        await updateMentorAssignment(assignment.id, { subSectionId: '', sectionId: '' });
      }
      const body: {
        title?: string;
        isPreview?: boolean;
        subSectionId?: string;
        sectionId?: string;
      } = {};
      if (pickedId !== assignment.id) Object.assign(body, placement);
      if (title.trim() !== picked.title) body.title = title.trim();
      if (isPreview !== Boolean(picked.isPreview)) body.isPreview = isPreview;
      if (Object.keys(body).length === 0) return null;
      return updateMentorAssignment(pickedId, body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['mentor-assignments'] });
      qc.invalidateQueries({ queryKey: ['mentor-course', courseId] });
      qc.invalidateQueries({ queryKey: ['course-completeness', courseId] });
      onClose();
    },
    onError: (e) => setError(errMsg(e)),
  });

  return (
    <Dialog open onClose={onClose} fit="auto">
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--line)] px-5">
          <div>
            <h2 className="text-sm font-extrabold">Ubah Tugas</h2>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--fg-soft)]">
              TUGAS DIPASANG DI AKHIR {subSectionId ? 'UNIT' : 'BAB'} INI
            </p>
          </div>
          <DialogCloseBtn onClose={onClose} />
        </header>
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          <label className="block">
            <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
              Judul materi
            </span>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <div>
            <span className="mb-1.5 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
              Pilih tugas
            </span>
            {list.length === 0 ? (
              <p className="text-xs text-[var(--fg-soft)]">Belum ada tugas lain di kursus ini.</p>
            ) : (
              <Select
                variant="sm"
                value={pickedId}
                onChange={(e) => {
                  const next = list.find((a) => a.id === e.target.value);
                  setPickedId(e.target.value);
                  if (next) {
                    setTitle(next.title);
                    setIsPreview(Boolean(next.isPreview));
                  }
                }}
              >
                {list.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                    {a.subSectionId || a.sectionId ? ' (pindah)' : ' (akhir kursus)'}
                  </option>
                ))}
              </Select>
            )}
            <p className="mt-2 font-mono text-[10px] text-[var(--fg-soft)]">
              Memilih tugas lain akan memindahkannya ke akhir{' '}
              {subSectionId ? 'unit ini' : 'bab ini'}; tugas sebelumnya kembali ke akhir kursus.
            </p>
          </div>
          <label className="flex items-center gap-1.5 text-xs">
            <input
              type="checkbox"
              checked={isPreview}
              onChange={(e) => setIsPreview(e.target.checked)}
            />
            Jadikan pratinjau gratis (bisa dilihat tanpa mendaftar)
          </label>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </div>
        <footer className="flex shrink-0 gap-2 border-t border-[var(--line)] px-5 py-3">
          <Button
            onClick={() => save.mutate()}
            disabled={title.trim().length < 3 || save.isPending}
            className="text-xs"
          >
            {save.isPending ? 'Menyimpan…' : 'Simpan'}
          </Button>
          <Button variant="ghost" onClick={onClose} className="text-xs">
            Batal
          </Button>
        </footer>
      </div>
    </Dialog>
  );
}

function CurriculumEditor({ courseId, data }: { courseId: string; data: MentorCourseDetail }) {
  // Kursus pending_review / published terkunci: hanya bisa dilihat & dipratinjau.
  // Konten hanya bisa diubah saat draft / rejected.
  const editable = ['draft', 'rejected'].includes(data.course.status);
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [sectionError, setSectionError] = useState('');
  const qc = useQueryClient();
  // Tugas yang dipasang ke unit/bab lewat dialog "Tambah Materi" ditampilkan
  // di dalam kurikulum agar mentor bisa melihat hasil pemasangannya.
  const assignments = useQuery({
    queryKey: ['mentor-assignments', courseId],
    queryFn: () => listMentorAssignments(courseId),
  });
  const add = useMutation({
    mutationFn: () => addSection(courseId, { title: newSectionTitle.trim() }),
    onSuccess: () => {
      setNewSectionTitle('');
      setSectionError('');
      qc.invalidateQueries({ queryKey: ['mentor-course', courseId] });
      qc.invalidateQueries({ queryKey: ['course-completeness', courseId] });
    },
    onError: (e) => setSectionError(errMsg(e)),
  });
  const titleValid = newSectionTitle.trim().length >= 2;
  const hasModules = data.curriculum.length > 0;

  // Kosong: form tambah modul di atas. Sudah ada modul: pindah ke bawah daftar.
  const addModuleForm = editable && (
    <div className="max-w-xl">
      <div className="flex gap-2">
        <Input
          placeholder="Judul modul baru… (min. 2 huruf)"
          value={newSectionTitle}
          onChange={(e) => setNewSectionTitle(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && titleValid && add.mutate()}
        />
        <Button
          onClick={() => add.mutate()}
          disabled={!titleValid || add.isPending}
          className="text-xs"
        >
          + Modul
        </Button>
      </div>
      {sectionError && (
        <Alert variant="destructive" className="mt-2">
          <AlertDescription>{sectionError}</AlertDescription>
        </Alert>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {!hasModules && addModuleForm}
      {data.curriculum.map((sec) => (
        <ChartCard key={sec.id} className="px-6 py-6">
          <SectionEditor
            courseId={courseId}
            section={sec}
            editable={editable}
            assignments={assignments.data ?? []}
          />
        </ChartCard>
      ))}
      {hasModules ? (
        addModuleForm
      ) : (
        <p className="font-mono text-sm text-[var(--fg-soft)]">
          Belum ada modul. Tambahkan lewat kolom di atas.
        </p>
      )}
    </div>
  );
}

function SectionEditor({
  courseId,
  section,
  editable,
  assignments,
}: {
  courseId: string;
  section: MentorCourseSection;
  editable: boolean;
  assignments: AssignmentDto[];
}) {
  const qc = useQueryClient();
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['mentor-course', courseId] });
    qc.invalidateQueries({ queryKey: ['course-completeness', courseId] });
  };
  const [title, setTitle] = useState(section.title);
  const renamed = useMutation({
    mutationFn: () => renameSection(section.id, { title }),
    onSuccess: refresh,
  });
  const removed = useMutation({ mutationFn: () => removeSection(section.id), onSuccess: refresh });
  const [newSubTitle, setNewSubTitle] = useState('');
  const subValid = newSubTitle.trim().length >= 2;
  const addSub = useMutation({
    mutationFn: () => addSubSection(section.id, { title: newSubTitle.trim() }),
    onSuccess: () => {
      setNewSubTitle('');
      refresh();
    },
  });

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b border-dashed border-[var(--line)] pb-3">
        <span className="font-mono text-[9px] uppercase tracking-widest text-[var(--fg-soft)]">
          MODUL
        </span>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="max-w-sm"
          disabled={!editable}
        />
        {title !== section.title && (
          <Button variant="ghost" onClick={() => renamed.mutate()} className="text-xs">
            Ubah Nama
          </Button>
        )}
        {editable && (
          <Button
            variant="ghost"
            onClick={() => removed.mutate()}
            className="ml-auto text-xs text-[var(--stamp)]"
          >
            Hapus modul
          </Button>
        )}
      </div>

      {/* Unit */}
      <div className="space-y-4 pt-3">
        {section.subsections.map((sub) => (
          <SubSectionEditor
            key={sub.id}
            courseId={courseId}
            section={section}
            sub={sub}
            editable={editable}
            assignments={assignments}
          />
        ))}
      </div>

      {[...section.lectures, ...section.subsections.flatMap((s) => s.lectures)]
        .filter((l) => l.type === 'quiz')
        .map((ql) => (
          <QuizPanel key={ql.id} courseId={courseId} quizLecture={ql} />
        ))}

      {editable && (
        <div className="mt-4 flex max-w-xl gap-2">
          <Input
            placeholder="Judul unit baru… (min. 2 huruf)"
            value={newSubTitle}
            onChange={(e) => setNewSubTitle(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && subValid && addSub.mutate()}
          />
          <Button
            onClick={() => addSub.mutate()}
            disabled={!subValid || addSub.isPending}
            className="text-xs"
          >
            + Unit
          </Button>
        </div>
      )}
      {addSub.isError && (
        <Alert variant="destructive" className="mt-1">
          <AlertDescription>{errMsg(addSub.error)}</AlertDescription>
        </Alert>
      )}
    </>
  );
}

function SubSectionEditor({
  courseId,
  section,
  sub,
  editable,
  assignments,
}: {
  courseId: string;
  section: MentorCourseSection;
  sub: MentorSubSection;
  editable: boolean;
  assignments: AssignmentDto[];
}) {
  const qc = useQueryClient();
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['mentor-course', courseId] });
    qc.invalidateQueries({ queryKey: ['course-completeness', courseId] });
  };
  const [title, setTitle] = useState(sub.title);
  const renamed = useMutation({
    mutationFn: () => renameSubSection(sub.id, { title }),
    onSuccess: refresh,
  });
  const removed = useMutation({ mutationFn: () => removeSubSection(sub.id), onSuccess: refresh });

  return (
    <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)]/40 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[9px] uppercase tracking-widest text-[var(--fg-soft)]">
          UNIT
        </span>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="max-w-xs text-sm"
          disabled={!editable}
        />
        {title !== sub.title && (
          <Button variant="ghost" onClick={() => renamed.mutate()} className="text-xs">
            Ubah Nama
          </Button>
        )}
        <span className="ml-auto font-mono text-[10px] text-[var(--fg-soft)]">
          {sub.lectures.length} materi
        </span>
        {editable && (
          <Button
            variant="ghost"
            onClick={() => removed.mutate()}
            className="text-xs text-[var(--stamp)]"
          >
            Hapus
          </Button>
        )}
      </div>
      <LectureList
        courseIdRef={courseId}
        lectures={sub.lectures}
        assignments={assignments.filter((a) => a.subSectionId === sub.id)}
        sectionId={section.id}
        subSectionId={sub.id}
        editable={editable}
        className="mt-2"
      />
      {editable && (
        <NewLectureForm courseId={courseId} sectionId={section.id} subSectionId={sub.id} />
      )}
    </div>
  );
}

const LECTURE_TYPE_OPTIONS: Array<{
  value: 'video' | 'article' | 'file' | 'discussion' | 'tugas';
  label: string;
}> = [
  { value: 'video', label: 'Video Rekaman' },
  { value: 'article', label: 'Artikel' },
  { value: 'file', label: 'File (PDF)' },
  { value: 'discussion', label: 'Diskusi' },
  { value: 'tugas', label: 'Tugas' },
];

const LECTURE_TYPE_BADGE: Record<string, string> = {
  video: 'VIDEO',
  article: 'ARTIKEL',
  file: 'FILE',
  discussion: 'DISKUSI',
  quiz: 'KUIS',
  tugas: 'TUGAS',
};

const lectureTypeBadge = (type: string): string => LECTURE_TYPE_BADGE[type] ?? type.toUpperCase();

/** Dropzone file: area dashed, drag-over state, dan chip file terpilih. */
function FileDropzone({
  accept,
  file,
  onFile,
  hint,
}: {
  accept: string;
  file: File | null;
  onFile: (f: File | null) => void;
  hint: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);
  return (
    <div>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f) onFile(f);
        }}
        className={cn(
          'flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-5 text-sm transition',
          dragOver
            ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent-hard)]'
            : 'border-[var(--line-strong)] text-[var(--fg-soft)] hover:border-[var(--accent)]',
        )}
      >
        <UploadCloud aria-hidden className="size-4" />
        {hint}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          onFile(e.target.files?.[0] ?? null);
          e.target.value = '';
        }}
      />
      {file && (
        <div className="mt-2 flex items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--bg-soft)]/50 px-3 py-2">
          <span className="min-w-0 flex-1 truncate font-mono text-xs">
            {file.name} · {Math.round(file.size / 1024)} KB
          </span>
          <button
            type="button"
            onClick={() => onFile(null)}
            className="font-mono text-[10px] text-[var(--stamp)] underline"
          >
            hapus
          </button>
        </div>
      )}
    </div>
  );
}

/** Daftar materi: bernomor, bisa drag untuk ubah urutan (disimpan via updateLecture order). Tugas terpasang ditampilkan di akhir list dengan nomor lanjutan. */
function LectureList({
  courseIdRef,
  lectures,
  assignments = [],
  sectionId = '',
  subSectionId,
  editable,
  className,
}: {
  courseIdRef: string;
  lectures: MentorLectureSummary[];
  /** Tugas terpasang di akhir modul/unit ini (via dialog "Tambah Materi" → Tugas). */
  assignments?: AssignmentDto[];
  sectionId?: string;
  subSectionId?: string;
  editable: boolean;
  className?: string;
}) {
  const qc = useQueryClient();
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  /* Daftar gabungan materi + tugas untuk tampilan & drag — satu ruang urutan.
     Tugas tanpa `order` (data lama) ditempatkan setelah semua materi, perilaku
     sama seperti sebelum adanya penyimpanan urutan tugas. */
  type Item =
    | { kind: 'lecture'; id: string; lecture: MentorLectureSummary }
    | { kind: 'tugas'; id: string; assignment: AssignmentDto };
  const items: Item[] = useMemo(() => {
    const keyed: Array<{ it: Item; k: number }> = [
      ...lectures.map((l, i) => ({
        it: { kind: 'lecture', id: l.id, lecture: l } as Item,
        k: l.order ?? 100000 + i,
      })),
      ...assignments.map((a, i) => ({
        it: { kind: 'tugas', id: a.id, assignment: a } as Item,
        k: a.order ?? 200000 + i,
      })),
    ];
    return keyed.sort((x, y) => x.k - y.k).map((x) => x.it);
  }, [lectures, assignments]);

  const reorder = useMutation({
    mutationFn: async (arr: Item[]) => {
      await Promise.all(
        arr.map((it, i) =>
          it.kind === 'lecture'
            ? updateLecture(it.id, { order: i })
            : updateMentorAssignment(it.id, { order: i }),
        ),
      );
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['mentor-course', courseIdRef] });
      qc.invalidateQueries({ queryKey: ['mentor-assignments', courseIdRef] });
      qc.invalidateQueries({ queryKey: ['course-completeness', courseIdRef] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const commit = (to: number) => {
    if (dragIndex === null || dragIndex === to) {
      setDragIndex(null);
      setOverIndex(null);
      return;
    }
    const arr = [...items];
    const [moved] = arr.splice(dragIndex, 1);
    arr.splice(to, 0, moved);
    reorder.mutate(arr);
    setDragIndex(null);
    setOverIndex(null);
  };

  return (
    <ul className={cn('divide-y divide-[var(--line)]', className)}>
      {items.map((it, i) => (
        <li
          key={it.id}
          draggable={editable}
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = 'move';
            setDragIndex(i);
          }}
          onDragOver={(e) => {
            if (dragIndex !== null && dragIndex !== i) {
              e.preventDefault();
              setOverIndex(i);
            }
          }}
          onDragLeave={() => setOverIndex((v) => (v === i ? null : v))}
          onDrop={(e) => {
            e.preventDefault();
            commit(i);
          }}
          onDragEnd={() => {
            setDragIndex(null);
            setOverIndex(null);
          }}
          className={cn(
            'py-2',
            editable && 'cursor-grab active:cursor-grabbing',
            dragIndex === i && 'opacity-40',
            overIndex === i &&
              dragIndex !== null &&
              dragIndex !== i &&
              'border-t-2 border-[var(--accent)]',
          )}
        >
          {it.kind === 'lecture' ? (
            <LectureEditor
              courseIdRef={courseIdRef}
              lecture={it.lecture}
              index={i + 1}
              editable={editable}
            />
          ) : (
            <AttachedTugasRow
              courseIdRef={courseIdRef}
              assignment={it.assignment}
              index={i + 1}
              editable={editable}
              sectionId={sectionId}
              subSectionId={subSectionId}
            />
          )}
        </li>
      ))}
      {items.length === 0 && (
        <li className="py-2 font-mono text-[11px] text-[var(--fg-soft)]">
          Belum ada materi di sini.
        </li>
      )}
    </ul>
  );
}

function NewLectureForm({
  courseId,
  sectionId,
  subSectionId,
}: {
  courseId: string;
  sectionId: string;
  subSectionId?: string;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [type, setType] = useState<'video' | 'article' | 'file' | 'discussion' | 'tugas'>('video');
  const [body, setBody] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [isPreview, setIsPreview] = useState(false);
  const [allowDownload, setAllowDownload] = useState(false);
  // Jenis 'Tugas' = pasang tugas yang SUDAH dibuat (di tab Tugas) ke unit/bab ini
  const [pickedAssignment, setPickedAssignment] = useState('');
  const assignments = useQuery({
    queryKey: ['mentor-assignments', courseId],
    queryFn: () => listMentorAssignments(courseId),
    enabled: open && type === 'tugas',
  });

  const resetForm = () => {
    setTitle('');
    setBody('');
    setFile(null);
    setIsPreview(false);
    setAllowDownload(false);
    setPickedAssignment('');
  };

  const create = useMutation({
    mutationFn: async () => {
      const extra = subSectionId ? { subSectionId } : { sectionId };
      if (type === 'tugas') {
        return updateMentorAssignment(pickedAssignment, {
          subSectionId: subSectionId ?? '',
          sectionId: subSectionId ? '' : sectionId,
        });
      }
      if (type === 'video' && file) {
        const presign = await presignUpload({
          kind: 'video',
          filename: file.name,
          contentType: file.type,
          size: file.size,
        });
        await fetch(presign.url, {
          method: 'PUT',
          headers: { 'Content-Type': file.type },
          body: file,
        });
        return addLecture(sectionId, {
          title,
          type,
          videoKey: presign.key,
          isPreview,
          ...extra,
        });
      }
      if (type === 'file' && file) {
        const presign = await presignUpload({
          kind: 'material',
          filename: file.name,
          contentType: file.type,
          size: file.size,
        });
        await fetch(presign.url, {
          method: 'PUT',
          headers: { 'Content-Type': file.type },
          body: file,
        });
        return addLecture(sectionId, {
          title,
          type,
          materialKey: presign.key,
          materialName: file.name,
          materialDownloadable: allowDownload,
          isPreview,
          ...extra,
        });
      }
      if (type === 'discussion') {
        // Materi diskusi: hanya judul — forum tampil di posisi materi ini.
        return addLecture(sectionId, { title, type, ...extra });
      }
      return addLecture(sectionId, {
        title,
        type,
        contentBody: body || undefined,
        isPreview,
        materialDownloadable: allowDownload,
        ...extra,
      });
    },
    onSuccess: () => {
      // Reset seluruh field + file setelah sukses, tutup dialog, refresh daftar.
      resetForm();
      setOpen(false);
      qc.invalidateQueries({ queryKey: ['mentor-course', courseId] });
      qc.invalidateQueries({ queryKey: ['mentor-assignments', courseId] });
      qc.invalidateQueries({ queryKey: ['course-completeness', courseId] });
    },
  });

  return (
    <div className="mt-3">
      <Button variant="outline" className="text-xs" onClick={() => setOpen(true)}>
        + Tambah Materi
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} fit="auto">
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--line)] px-5">
            <div>
              <h2 className="text-sm font-extrabold">Tambah Materi</h2>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                PILIH JENIS, LENGKAPI FORM, SIMPAN
              </p>
            </div>
            <DialogCloseBtn onClose={() => setOpen(false)} />
          </header>
          <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
            {type !== 'tugas' && (
              <label className="block">
                <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                  Judul materi
                </span>
                <Input
                  placeholder="Judul materi baru…"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
            )}
            <div>
              <span className="mb-1.5 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                Jenis materi
              </span>
              <div className="flex flex-wrap gap-1.5">
                {LECTURE_TYPE_OPTIONS.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setType(t.value)}
                    className={cn(
                      'rounded-full px-3.5 py-1.5 font-mono text-[11px] font-bold uppercase transition',
                      type === t.value
                        ? 'bg-[image:var(--grad)] text-white shadow-[var(--shadow-lift)]'
                        : 'border border-[var(--line-strong)] text-[var(--fg-soft)] hover:border-[var(--accent)] hover:text-[var(--accent)]',
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
            {type === 'tugas' && (
              <div>
                <span className="mb-1.5 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                  Pilih tugas
                </span>
                {(assignments.data ?? []).length === 0 ? (
                  <p className="text-xs text-[var(--fg-soft)]">
                    Belum ada tugas. Buat dulu lewat tab Tugas → dialog “Tambah Materi” tidak
                    diperlukan; buat tugas baru dari daftar tugas di tab Tugas.
                  </p>
                ) : (
                  <Select
                    variant="sm"
                    value={pickedAssignment}
                    onChange={(e) => setPickedAssignment(e.target.value)}
                  >
                    <option value="">Pilih tugas…</option>
                    {(assignments.data ?? []).map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.title}
                        {a.subSectionId || a.sectionId ? ' (pindah)' : ' (akhir kursus)'}
                      </option>
                    ))}
                  </Select>
                )}
                <p className="mt-2 font-mono text-[10px] text-[var(--fg-soft)]">
                  Tugas terpilih akan dipasang di akhir {subSectionId ? 'unit ini' : 'bab ini'}.
                  Buat tugas baru lewat tab Tugas.
                </p>
              </div>
            )}
            {type === 'video' && (
              <>
                <FileDropzone
                  accept="video/mp4,video/webm,video/quicktime"
                  file={file}
                  onFile={setFile}
                  hint="Tarik & lepas video di sini atau klik untuk memilih (MP4/WebM/MOV)"
                />
              </>
            )}
            {type === 'file' && (
              <FileDropzone
                accept="application/pdf,application/zip"
                file={file}
                onFile={setFile}
                hint="Drop file PDF/ZIP di sini atau klik untuk memilih"
              />
            )}
            {type === 'article' && (
              <>
                <RichEditor value={body} onChange={setBody} />
              </>
            )}
            {type === 'discussion' && (
              <p className="rounded-lg border border-dashed border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs text-[var(--fg-soft)]">
                Materi diskusi menampilkan forum tanya jawab pada posisi materi ini — siswa bisa
                berdiskusi tanpa harus sampai ke akhir unit.
              </p>
            )}
            {type !== 'discussion' && (
              <label className="flex items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={isPreview}
                  onChange={(e) => setIsPreview(e.target.checked)}
                />
                Jadikan pratinjau gratis (bisa dilihat tanpa mendaftar)
              </label>
            )}
            {type === 'file' && (
              <label className="flex items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={allowDownload}
                  onChange={(e) => setAllowDownload(e.target.checked)}
                />
                Izinkan siswa mengunduh file (tanpa ini, siswa hanya bisa pratinjau)
              </label>
            )}
            {create.isError && (
              <Alert variant="destructive">
                <AlertDescription>{errMsg(create.error)}</AlertDescription>
              </Alert>
            )}
          </div>
          <footer className="flex shrink-0 gap-2 border-t border-[var(--line)] px-5 py-3">
            <Button
              onClick={() => create.mutate()}
              disabled={
                (type !== 'tugas' && !title.trim()) ||
                create.isPending ||
                ((type === 'video' || type === 'file') && !file) ||
                (type === 'tugas' && !pickedAssignment)
              }
              className="text-xs"
            >
              {create.isPending ? 'Mengunggah…' : 'Simpan Materi'}
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)} className="text-xs">
              Batal
            </Button>
          </footer>
        </div>
      </Dialog>
    </div>
  );
}

function LectureEditor({
  courseIdRef,
  lecture,
  index,
  editable,
}: {
  courseIdRef: string;
  lecture: MentorLectureSummary;
  index: number;
  editable: boolean;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(lecture.title);
  const [body, setBody] = useState(lecture.contentBody ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [isPreview, setIsPreview] = useState(Boolean(lecture.isPreview));
  const [allowDownload, setAllowDownload] = useState(Boolean(lecture.materialDownloadable));
  const [msg, setMsg] = useState('');

  const save = useMutation({
    mutationFn: async () => {
      if (file && lecture.type === 'video') {
        const presign = await presignUpload({
          kind: 'video',
          filename: file.name,
          contentType: file.type,
          size: file.size,
        });
        await fetch(presign.url, {
          method: 'PUT',
          headers: { 'Content-Type': file.type },
          body: file,
        });
        return updateLecture(lecture.id, {
          title,
          contentBody: body,
          videoKey: presign.key,
          isPreview,
        });
      }
      if (file && lecture.type === 'file') {
        const presign = await presignUpload({
          kind: 'material',
          filename: file.name,
          contentType: file.type,
          size: file.size,
        });
        await fetch(presign.url, {
          method: 'PUT',
          headers: { 'Content-Type': file.type },
          body: file,
        });
        return updateLecture(lecture.id, {
          title,
          materialKey: presign.key,
          materialName: file.name,
          materialDownloadable: allowDownload,
        });
      }
      return updateLecture(lecture.id, {
        title,
        contentBody: body,
        ...(lecture.type !== 'quiz' ? { isPreview } : {}),
        ...(lecture.type === 'file' ? { materialDownloadable: allowDownload } : {}),
      });
    },
    onSuccess: () => {
      setMsg('Tersimpan.');
      setOpen(false);
      qc.invalidateQueries({ queryKey: ['mentor-course', courseIdRef] });
      qc.invalidateQueries({ queryKey: ['course-completeness', courseIdRef] });
    },
    onError: (e) => setMsg(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: () => removeLecture(lecture.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['mentor-course', courseIdRef] });
      qc.invalidateQueries({ queryKey: ['course-completeness', courseIdRef] });
      toast.success('Materi dihapus.');
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <div>
      <div className="flex items-center gap-2 py-1 text-left text-sm">
        {editable && (
          <span
            aria-hidden
            title="Geser untuk mengurutkan materi"
            className="grid w-4 shrink-0 cursor-grab place-items-center text-[var(--fg-soft)] active:cursor-grabbing"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </span>
        )}
        <span className="w-6 shrink-0 font-mono text-[10px] font-bold text-[var(--fg-soft)]">
          {String(index).padStart(2, '0')}
        </span>
        <span className="w-14 shrink-0 font-mono text-[9px] uppercase text-[var(--fg-soft)]">
          {lectureTypeBadge(lecture.type)}
        </span>
        <span className="min-w-0 flex-1 truncate">
          {lecture.title}
          {lecture.isPreview && (
            <span className="ml-2 font-mono text-[9px] text-[var(--accent)]">PRATINJAU</span>
          )}
        </span>
        {editable && (
          <>
            <button
              onClick={() => setOpen(true)}
              className="font-mono text-[10px] text-[var(--accent)] underline"
            >
              UBAH
            </button>
            <button
              onClick={() => {
                void confirmDialog({
                  title: 'Hapus materi ini?',
                  message: lecture.title,
                  confirmText: 'Hapus',
                  danger: true,
                }).then((ok) => ok && del.mutate());
              }}
              disabled={del.isPending}
              className="font-mono text-[10px] text-[var(--stamp)] underline"
            >
              {del.isPending ? 'MENGHAPUS…' : 'HAPUS'}
            </button>
          </>
        )}
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} fit="auto">
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--line)] px-5">
            <div>
              <h2 className="truncate text-sm font-extrabold">Ubah Materi · {lecture.title}</h2>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                JENIS: {lectureTypeBadge(lecture.type)}
              </p>
            </div>
            <DialogCloseBtn onClose={() => setOpen(false)} />
          </header>
          <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
            {lecture.type === 'quiz' ? (
              <QuizPanel courseId={courseIdRef} quizLecture={lecture} />
            ) : (
              <>
                <label className="block">
                  <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                    Judul materi
                  </span>
                  <Input value={title} onChange={(e) => setTitle(e.target.value)} />
                </label>
                {lecture.type === 'article' && <RichEditor value={body} onChange={setBody} />}
                {lecture.type === 'video' && (
                  <>
                    <p className="truncate font-mono text-[10px] text-[var(--fg-soft)]">
                      videoKey: {lecture.videoKey ?? '-'}
                    </p>
                    <FileDropzone
                      accept="video/mp4,video/webm,video/quicktime"
                      file={file}
                      onFile={setFile}
                      hint="Drop video baru di sini atau klik untuk mengganti (opsional)"
                    />
                    {lecture.videoKey && <PreviewLink lectureKey={lecture.videoKey} />}
                  </>
                )}
                {lecture.type === 'file' && (
                  <>
                    <p className="truncate font-mono text-[10px] text-[var(--fg-soft)]">
                      File saat ini: {lecture.materialName ?? lecture.materialKey ?? '-'}
                    </p>
                    <FileDropzone
                      accept="application/pdf,application/zip"
                      file={file}
                      onFile={setFile}
                      hint="Drop file baru (PDF/ZIP) di sini atau klik untuk mengganti (opsional)"
                    />
                  </>
                )}
                {lecture.type === 'discussion' && (
                  <p className="rounded-lg border border-dashed border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs text-[var(--fg-soft)]">
                    Materi diskusi menampilkan forum tanya jawab pada posisi materi ini.
                  </p>
                )}
                {lecture.type !== 'discussion' && (
                  <label className="flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={isPreview}
                      onChange={(e) => setIsPreview(e.target.checked)}
                    />
                    Jadikan pratinjau gratis (bisa dilihat tanpa mendaftar)
                  </label>
                )}
                {lecture.type === 'file' && (
                  <label className="flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={allowDownload}
                      onChange={(e) => setAllowDownload(e.target.checked)}
                    />
                    Izinkan siswa mengunduh file (tanpa ini, siswa hanya bisa pratinjau)
                  </label>
                )}
                {save.isError && (
                  <Alert variant="destructive">
                    <AlertDescription>{errMsg(save.error)}</AlertDescription>
                  </Alert>
                )}
              </>
            )}
            {msg && <p className="font-mono text-[10px] text-[var(--accent-hard)]">{msg}</p>}
          </div>
          {lecture.type !== 'quiz' && (
            <footer className="flex shrink-0 gap-2 border-t border-[var(--line)] px-5 py-3">
              <Button onClick={() => save.mutate()} disabled={save.isPending} className="text-xs">
                {save.isPending ? 'Menyimpan…' : 'Simpan Perubahan'}
              </Button>
              <Button variant="ghost" onClick={() => setOpen(false)} className="text-xs">
                Batal
              </Button>
            </footer>
          )}
        </div>
      </Dialog>
    </div>
  );
}

/** Panel pengelola soal, batas skor minimal, dan batas percobaan untuk materi bertipe kuis. */
function QuizPanel({
  courseId,
  quizLecture,
}: {
  courseId: string;
  quizLecture: MentorLectureSummary;
}) {
  const qc = useQueryClient();
  const quizQuery = useQuery({
    queryKey: ['mentor-quiz', quizLecture.id],
    queryFn: () => getQuizData(quizLecture.id),
  });
  const [draft, setDraft] = useState<QuizSetPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const defaultQuiz: QuizSetPayload = {
    passScore: 70,
    maxAttempts: 3,
    showAnswers: true,
    questions: [
      {
        type: 'mcq',
        prompt: '',
        options: ['Opsi A', 'Opsi B'],
        answerIndex: 0,
      },
    ],
  };
  const state = draft ?? quizQuery.data ?? (quizQuery.isSuccess ? defaultQuiz : null);
  const setState = setDraft;
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['mentor-course', courseId] });
    qc.invalidateQueries({ queryKey: ['mentor-quiz', quizLecture.id] });
    qc.invalidateQueries({ queryKey: ['course-completeness', courseId] });
  };

  const save = async () => {
    if (!state) return;
    const short = state.questions.findIndex(
      (q) => q.prompt.trim().split(/\s+/).filter(Boolean).length < 10,
    );
    if (short >= 0) {
      toast.error(
        `Pertanyaan #${short + 1} terlalu pendek — tulis minimal 10 kata agar siswa paham konteksnya.`,
      );
      return;
    }
    setBusy(true);
    try {
      await setQuizData(quizLecture.id, state);
      toast.success('Kuis tersimpan.');
      refresh();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const wordCount = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

  const patchQ = (qi: number, patch: Partial<QuizSetPayload['questions'][number]>) =>
    setDraft((s) => {
      const base = s ?? state;
      return base
        ? { ...base, questions: base.questions.map((q, i) => (i === qi ? { ...q, ...patch } : q)) }
        : s;
    });

  return (
    <div className="mt-4 rounded-lg border border-dashed border-[var(--line-strong)] p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--fg-soft)]">
          Panel Kuis — {quizLecture.title}
        </p>
        {state && (
          <div className="flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--fg-soft)]">
                Batas nilai lulus (%)
              </span>
              <Input
                type="number"
                min={1}
                max={100}
                value={state.passScore}
                onChange={(e) => setState({ ...state, passScore: Number(e.target.value) })}
                className="max-w-24"
                title="Batas nilai lulus"
              />
            </label>
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--fg-soft)]">
                Maks. percobaan
              </span>
              <Input
                type="number"
                min={1}
                max={20}
                value={state.maxAttempts}
                onChange={(e) => setState({ ...state, maxAttempts: Number(e.target.value) })}
                className="max-w-24"
                title="Maksimal percobaan"
              />
            </label>
            <label className="flex items-center gap-1.5 pb-2 text-xs">
              <input
                type="checkbox"
                checked={state.showAnswers === true}
                onChange={(e) => setState({ ...state, showAnswers: e.target.checked })}
              />
              Tampilkan benar/salah &amp; kunci jawaban ke siswa setelah dikirim
            </label>
          </div>
        )}
      </div>
      {!state ? (
        <p className="font-mono text-xs text-[var(--fg-soft)]">Memuat kuis…</p>
      ) : (
        <div className="space-y-3">
          {state.questions.map((q, qi) => (
            <div key={qi} className="space-y-2 rounded-lg border border-[var(--line)] p-3">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] text-[var(--fg-soft)]">#{qi + 1}</span>
                <button
                  type="button"
                  onClick={() =>
                    patchQ(qi, {
                      type: 'mcq',
                      options: q.options?.length ? q.options : ['Opsi A', 'Opsi B'],
                      answerIndex: q.answerIndex ?? 0,
                    })
                  }
                  className={cn(
                    'rounded-full px-2.5 py-0.5 font-mono text-[10px] uppercase transition',
                    q.type !== 'essay'
                      ? 'bg-[image:var(--grad)] text-white'
                      : 'border border-[var(--line-strong)] text-[var(--fg-soft)] hover:text-[var(--accent)]',
                  )}
                >
                  Pilihan Ganda
                </button>
                <button
                  type="button"
                  onClick={() =>
                    patchQ(qi, { type: 'essay', options: undefined, answerIndex: undefined })
                  }
                  className={cn(
                    'rounded-full px-2.5 py-0.5 font-mono text-[10px] uppercase transition',
                    q.type === 'essay'
                      ? 'bg-[image:var(--grad)] text-white'
                      : 'border border-[var(--line-strong)] text-[var(--fg-soft)] hover:text-[var(--accent)]',
                  )}
                >
                  Esai
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((s) => {
                      const base = s ?? state;
                      return base
                        ? { ...base, questions: base.questions.filter((_, i) => i !== qi) }
                        : s;
                    })
                  }
                  className="ml-auto font-mono text-[10px] text-[var(--stamp)] underline"
                >
                  hapus
                </button>
              </div>
              <Input
                value={q.prompt}
                onChange={(e) => patchQ(qi, { prompt: e.target.value })}
                placeholder={`Pertanyaan ${qi + 1} — tulis minimal 10 kata…`}
              />
              <p
                className={cn(
                  'font-mono text-[10px]',
                  wordCount(q.prompt) >= 10 ? 'text-emerald-600' : 'text-[var(--fg-soft)]',
                )}
              >
                {wordCount(q.prompt)}/10 kata — pertanyaan minimal 10 kata agar konteksnya jelas.
              </p>
              {q.type === 'essay' ? (
                <p className="font-mono text-[10px] text-[var(--fg-soft)]">
                  Soal esai — tidak dinilai otomatis, dikoreksi mentor di tab Peserta.
                </p>
              ) : (
                <>
                  {(q.options ?? []).map((o, oi) => (
                    <div key={oi} className="flex items-center gap-2">
                      <input
                        type="radio"
                        checked={q.answerIndex === oi}
                        onChange={() => patchQ(qi, { answerIndex: oi })}
                      />
                      <Input
                        value={o}
                        onChange={(e) =>
                          patchQ(qi, {
                            options: (q.options ?? []).map((x, i2) =>
                              i2 === oi ? e.target.value : x,
                            ),
                          })
                        }
                        className="text-xs"
                      />
                    </div>
                  ))}
                  <Button
                    variant="ghost"
                    className="text-[10px]"
                    onClick={() =>
                      patchQ(qi, {
                        options: [...(q.options ?? []), `Opsi ${(q.options?.length ?? 0) + 1}`],
                      })
                    }
                  >
                    + Opsi
                  </Button>
                </>
              )}
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="ghost"
              className="text-xs"
              onClick={() =>
                setState({
                  ...state,
                  questions: [
                    ...state.questions,
                    { prompt: '', type: 'mcq', options: ['Opsi A', 'Opsi B'], answerIndex: 0 },
                  ],
                })
              }
            >
              + Pilihan Ganda
            </Button>
            <Button onClick={save} disabled={busy} className="text-xs">
              {busy ? 'Menyimpan…' : 'Simpan Kuis'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Panel Tugas: buat/edit/hapus tugas, lihat pengumpulan, beri nilai + feedback. */
function AssignmentsPanel({
  courseId,
  editable,
}: {
  courseId: string;
  /** false saat kursus pending_review / published — panel hanya baca. */
  editable: boolean;
}) {
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ['mentor-assignments', courseId],
    queryFn: () => listMentorAssignments(courseId),
  });
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['mentor-assignments', courseId] });
    qc.invalidateQueries({ queryKey: ['assignment-submissions'] });
  };
  const items = list.data ?? [];
  const [creating, setCreating] = useState(false);
  // Modal tinggi penuh hanya untuk langkah 2 (editor instruksi); langkah 1 & 3 mengikuti isi.
  const [wizardTall, setWizardTall] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-[var(--fg-soft)]">
          Tugas dikumpulkan siswa lewat halaman belajar; Anda menilai dan memberi umpan balik di
          bawah. Tugas dipasang ke unit/bab lewat dialog “Tambah Materi” → jenis Tugas. Tugas{' '}
          <strong>pilihan ganda</strong> berfungsi sebagai kuis kursus — memenuhi syarat pengajuan
          peninjauan.
        </p>
        {editable && (
          <Button
            className="ml-auto text-xs"
            onClick={() => {
              setWizardTall(false);
              setCreating((v) => !v);
            }}
          >
            {creating ? 'Tutup Form' : '+ Tugas Baru'}
          </Button>
        )}
      </div>
      {editable && (
        <Dialog
          open={creating}
          onClose={() => setCreating(false)}
          fit={wizardTall ? 'tall' : 'auto'}
        >
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--line)] px-5">
              <div>
                <h2 className="text-sm font-extrabold">Tugas Baru</h2>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                  Posisi tugas diatur lewat dialog “Tambah Materi” → jenis Tugas
                </p>
              </div>
              <DialogCloseBtn onClose={() => setCreating(false)} />
            </header>
            <div className="flex min-h-0 flex-1 flex-col px-5 py-4">
              <AssignmentForm
                courseId={courseId}
                onStepChange={(s) => setWizardTall(s === 2)}
                onDone={() => {
                  setCreating(false);
                  invalidate();
                }}
              />
            </div>
          </div>
        </Dialog>
      )}
      {list.isLoading ? (
        <div className="h-32 animate-pulse rounded-xl bg-[var(--bg-soft)]" />
      ) : items.length === 0 ? (
        <ChartCard className="px-6 py-10 text-center">
          <p className="font-mono text-xs text-[var(--fg-soft)]">
            Belum ada tugas. Buat lewat tombol “+ Tugas Baru”.
          </p>
        </ChartCard>
      ) : (
        items.map((a) => (
          <AssignmentRow
            key={a.id}
            courseId={courseId}
            assignment={a}
            editable={editable}
            onChanged={invalidate}
          />
        ))
      )}
    </div>
  );
}

interface McqQuestionDraft {
  prompt: string;
  options: string[];
  /** Kunci tunggal (multi=false). */
  correctIndex: number;
  /** true = Multiple Selection: beberapa jawaban benar via correctIndexes. */
  multi?: boolean;
  correctIndexes: number[];
}

/** Pembuat draft soal kosong per jenis. */
const blankQuestion = (multi: boolean): McqQuestionDraft => ({
  prompt: '',
  options: ['', ''],
  correctIndex: 0,
  multi,
  correctIndexes: multi ? [0] : [],
});

/** Kebijakan quiz (langkah 1): skor lulus, batas percobaan, tampilkan kunci. */
function McqPolicyInputs({
  passScore,
  maxAttempts,
  showAnswers,
  unlimited,
  onChangePassScore,
  onChangeMaxAttempts,
  onChangeShowAnswers,
  onChangeUnlimited,
}: {
  passScore: number;
  maxAttempts: number;
  showAnswers: boolean;
  /** true = percobaan tanpa batas (∞) — input angka dinonaktifkan, dikirim sebagai 0. */
  unlimited: boolean;
  onChangePassScore: (v: number) => void;
  onChangeMaxAttempts: (v: number) => void;
  onChangeShowAnswers: (v: boolean) => void;
  onChangeUnlimited: (v: boolean) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
            Minimal Skor Lulus (0–100)
          </span>
          <Input
            type="number"
            min={0}
            max={100}
            value={passScore}
            onChange={(e) =>
              onChangePassScore(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
            }
          />
        </label>
        <label className="block">
          <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
            Batas Maksimal Percobaan (1–20)
          </span>
          <Input
            type="number"
            min={1}
            max={20}
            value={unlimited ? '' : maxAttempts}
            placeholder={unlimited ? '∞' : undefined}
            disabled={unlimited}
            onChange={(e) =>
              onChangeMaxAttempts(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
            }
          />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex items-center gap-1.5 text-xs">
          <input
            type="checkbox"
            checked={showAnswers}
            onChange={(e) => onChangeShowAnswers(e.target.checked)}
          />
          Tampilkan jawaban benar ke siswa setelah mengumpulkan
        </label>
        <label className="flex items-center gap-1.5 text-xs">
          <input
            type="checkbox"
            checked={unlimited}
            onChange={(e) => {
              onChangeUnlimited(e.target.checked);
              if (e.target.checked) onChangeMaxAttempts(0);
              else onChangeMaxAttempts(3);
            }}
          />
          Percobaan tanpa batas (∞)
        </label>
      </div>
    </div>
  );
}

function AssignmentForm({
  courseId,
  initial,
  onDone,
  onStepChange,
}: {
  courseId: string;
  initial?: AssignmentDto;
  onDone: () => void;
  /** Beri tahu pemanggil setiap pergantian langkah wizard (mis. untuk menyesuaikan tinggi modal). */
  onStepChange?: (step: number) => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [instructions, setInstructions] = useState(initial?.instructions ?? '');
  const [type] = useState<'mcq'>('mcq');
  const [maxScore] = useState(initial?.maxScore ?? 100);
  const [passScore, setPassScore] = useState(initial?.passScore ?? 70);
  const [maxAttempts, setMaxAttempts] = useState(initial?.maxAttempts ?? 3);
  // 0 = percobaan tanpa batas (∞).
  const [unlimited, setUnlimited] = useState((initial?.maxAttempts ?? 3) === 0);
  const [showAnswers, setShowAnswers] = useState(initial?.showAnswers ?? false);
  const [due] = useState(initial?.dueAt ? new Date(initial.dueAt).toISOString().slice(0, 10) : '');
  const [questions, setQuestions] = useState<McqQuestionDraft[]>(
    initial?.questions?.length
      ? initial.questions.map((q) => ({
          prompt: q.prompt,
          options: q.options,
          correctIndex: q.correctIndex ?? 0,
          multi: q.multi ?? false,
          correctIndexes: q.correctIndexes ?? (q.multi ? [0] : []),
        }))
      : [],
  );
  /** Picker jenis soal ("seperti gambar 2"): tampil di awal & saat + Tambah Soal. */
  const [pickingType, setPickingType] = useState(!initial?.questions?.length);
  const showTypePicker = pickingType || questions.length === 0;
  const [error, setError] = useState('');
  const save = useMutation({
    mutationFn: () => {
      const dueAt = due ? new Date(`${due}T23:59:00`).toISOString() : '';
      const cleanQuestions = questions.map((q) => {
        const base = {
          prompt: q.prompt.trim(),
          options: q.options.map((o) => o.trim()).filter((o) => o.length > 0),
        };
        if (q.multi) {
          return {
            ...base,
            multi: true,
            correctIndexes: [...new Set(q.correctIndexes)],
            correctIndex: q.correctIndexes[0] ?? 0,
          };
        }
        return { ...base, correctIndex: q.correctIndex };
      });
      const body = {
        title: title.trim(),
        instructions: instructions.trim(),
        type,
        questions: type === 'mcq' ? cleanQuestions : undefined,
        maxScore,
        passScore: type === 'mcq' ? passScore : undefined,
        maxAttempts: type === 'mcq' ? (unlimited ? 0 : maxAttempts) : undefined,
        showAnswers: type === 'mcq' ? showAnswers : undefined,
        dueAt,
      };
      return initial
        ? updateMentorAssignment(initial.id, body)
        : createMentorAssignment(courseId, body);
    },
    onSuccess: onDone,
    onError: (e) => setError(errMsg(e)),
  });
  const mcqValid =
    type !== 'mcq' ||
    (questions.length > 0 &&
      questions.every((q) => {
        const liveOptions = q.options.filter((o) => o.trim().length > 0);
        if (q.prompt.trim().length < 3 || liveOptions.length < 2) return false;
        if (q.multi) {
          const keys = [...new Set(q.correctIndexes)];
          return keys.length >= 1 && keys.every((i) => i >= 0 && i < liveOptions.length);
        }
        return q.correctIndex >= 0 && q.correctIndex < liveOptions.length;
      }));

  const setQ = (i: number, patch: Partial<McqQuestionDraft>) =>
    setQuestions((qs) => qs.map((q, idx) => (idx === i ? { ...q, ...patch } : q)));

  const [step, setStep] = useState(1);
  const onStepChangeRef = useRef(onStepChange);
  onStepChangeRef.current = onStepChange;
  useEffect(() => {
    onStepChangeRef.current?.(step);
  }, [step]);
  const go = (s: number) => {
    setStep(s);
    onStepChange?.(s);
  };
  const totalSteps = type === 'mcq' ? 3 : 2;
  const stepLabels =
    type === 'mcq' ? ['Judul', 'Instruksi', 'Soal Pilihan Ganda'] : ['Judul', 'Instruksi'];
  const stepValid =
    step === 1
      ? title.trim().length >= 3
      : step === 2
        ? instructions.trim().length >= 10
        : mcqValid;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-3 pb-3">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--accent-hard)]">
          Langkah {step} dari {totalSteps} — {stepLabels[step - 1]}
        </p>
        <div className="flex gap-1">
          {Array.from({ length: totalSteps }, (_, i) => (
            <span
              key={i}
              aria-hidden
              className={cn(
                'h-1.5 w-8 rounded-full transition',
                i + 1 <= step ? 'bg-[var(--accent)]' : 'bg-[var(--line-strong)]',
              )}
            />
          ))}
        </div>
      </div>
      <div className="flex flex-1 flex-col overflow-y-auto pr-1">
        <div className={cn('w-full space-y-3', step === 2 && 'flex h-full flex-col')}>
          {step === 1 && (
            <>
              <label className="block">
                <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                  Judul
                </span>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Laporan Kasus 1"
                />
              </label>
              <McqPolicyInputs
                passScore={passScore}
                maxAttempts={maxAttempts}
                showAnswers={showAnswers}
                unlimited={unlimited}
                onChangePassScore={setPassScore}
                onChangeMaxAttempts={setMaxAttempts}
                onChangeShowAnswers={setShowAnswers}
                onChangeUnlimited={setUnlimited}
              />
            </>
          )}

          {step === 2 && (
            <div className="flex flex-1 flex-col [&_.article-html]:min-h-[440px]">
              <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                Instruksi
              </span>
              <RichEditor value={instructions} onChange={setInstructions} fill />
              <p className="mt-1 font-mono text-[10px] text-[var(--fg-soft)]">
                Minimum 10 karakter.
              </p>
            </div>
          )}

          {step === 3 && type === 'mcq' && (
            <div className="space-y-3 rounded-lg border border-dashed border-[var(--line-strong)] p-4">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                Soal pilihan ganda
              </p>

              {/* Picker jenis soal — muncul di awal & setiap kali menambah soal. */}
              {showTypePicker ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      ['single', 'Pilihan Tunggal', 'Satu jawaban benar — dinilai otomatis.'],
                      ['multi', 'Pilihan Jamak', 'Beberapa jawaban benar — dinilai otomatis.'],
                    ] as Array<['single' | 'multi', string, string]>
                  ).map(([value, label, desc]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => {
                        setQuestions((qs) => [...qs, blankQuestion(value === 'multi')]);
                        setPickingType(false);
                      }}
                      className="flex flex-col items-center gap-2 rounded-xl border border-[var(--line-strong)] bg-[var(--card)] px-4 py-6 transition hover:border-[var(--accent)] hover:bg-[var(--accent)]/5"
                    >
                      <span
                        aria-hidden
                        className="grid size-10 place-items-center rounded-full bg-[var(--chip)] text-lg font-bold text-[var(--accent)]"
                      >
                        ?
                      </span>
                      <span className="rounded bg-[var(--chip)] px-2 py-0.5 text-xs font-bold">
                        {label}
                      </span>
                      <span className="text-center font-mono text-[10px] text-[var(--fg-soft)]">
                        {desc}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <>
                  {questions.map((q, qi) => (
                    <div
                      key={qi}
                      className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)]/40 p-3"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-bold text-[var(--fg-soft)]">
                          SOAL {qi + 1}
                          <span className="ml-2 rounded bg-[var(--chip)] px-1.5 py-0.5 text-[var(--accent)]">
                            {q.multi ? 'PILIHAN JAMAK' : 'PILIHAN TUNGGAL'}
                          </span>
                        </span>
                        {questions.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setQuestions((qs) => qs.filter((_, i) => i !== qi))}
                            className="font-mono text-[10px] text-[var(--stamp)] underline"
                          >
                            hapus
                          </button>
                        )}
                      </div>
                      <Input
                        value={q.prompt}
                        onChange={(e) => setQ(qi, { prompt: e.target.value })}
                        placeholder="Tulis pertanyaan…"
                        className="mb-2"
                      />
                      <div className="space-y-1.5">
                        {q.options.map((opt, oi) => (
                          <div key={oi} className="flex items-center gap-2">
                            <input
                              type={q.multi ? 'checkbox' : 'radio'}
                              name={q.multi ? undefined : `correct-${qi}`}
                              checked={
                                q.multi ? q.correctIndexes.includes(oi) : q.correctIndex === oi
                              }
                              onChange={() => {
                                if (q.multi) {
                                  const next = q.correctIndexes.includes(oi)
                                    ? q.correctIndexes.filter((v) => v !== oi)
                                    : [...q.correctIndexes, oi];
                                  setQ(qi, { correctIndexes: next });
                                } else {
                                  setQ(qi, { correctIndex: oi });
                                }
                              }}
                              title="Tandai sebagai jawaban benar"
                            />
                            <Input
                              value={opt}
                              onChange={(e) => {
                                const opts = [...q.options];
                                opts[oi] = e.target.value;
                                setQ(qi, { options: opts });
                              }}
                              placeholder={`Opsi ${String.fromCharCode(65 + oi)}`}
                              className="text-sm"
                            />
                            {q.options.length > 2 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const opts = q.options.filter((_, i) => i !== oi);
                                  if (q.multi) {
                                    setQ(qi, {
                                      options: opts,
                                      correctIndexes: q.correctIndexes
                                        .filter((v) => v !== oi)
                                        .map((v) => (v > oi ? v - 1 : v)),
                                    });
                                  } else {
                                    const correctIndex =
                                      q.correctIndex === oi
                                        ? 0
                                        : q.correctIndex > oi
                                          ? q.correctIndex - 1
                                          : q.correctIndex;
                                    setQ(qi, { options: opts, correctIndex });
                                  }
                                }}
                                className="font-mono text-[10px] text-[var(--stamp)]"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                      {q.options.length < 6 && (
                        <button
                          type="button"
                          onClick={() => setQ(qi, { options: [...q.options, ''] })}
                          className="mt-2 font-mono text-[10px] text-[var(--accent)] underline"
                        >
                          + opsi
                        </button>
                      )}
                      <p className="mt-1 font-mono text-[10px] text-[var(--fg-soft)]">
                        {q.multi
                          ? 'Centang semua opsi yang merupakan jawaban benar.'
                          : 'Pilih bulatan untuk menandai jawaban benar.'}
                      </p>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-xs"
                    onClick={() => setPickingType(true)}
                  >
                    + Tambah Soal
                  </Button>
                </>
              )}
            </div>
          )}

          {step === 3 && type !== 'mcq' && (
            <p className="rounded-lg border border-dashed border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 font-mono text-[10px] text-[var(--fg-soft)]">
              Tugas esai tidak memerlukan soal. Klik “Simpan Tugas” untuk menyimpan.
            </p>
          )}

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </div>
      </div>
      <div className="mt-3 flex shrink-0 items-center gap-2 border-t border-[var(--line)] pt-3">
        <Button variant="ghost" onClick={onDone} className="text-xs">
          Batal
        </Button>
        {step > 1 && (
          <Button
            variant="outline"
            className="text-xs"
            disabled={save.isPending}
            onClick={() => go(Math.max(1, step - 1))}
          >
            ← Kembali
          </Button>
        )}
        <Button
          className="ml-auto text-xs"
          disabled={!stepValid || save.isPending}
          onClick={() => (step < totalSteps ? go(step + 1) : save.mutate())}
        >
          {save.isPending ? 'Menyimpan…' : step < totalSteps ? 'Lanjut →' : 'Simpan Tugas'}
        </Button>
      </div>
    </div>
  );
}

function AssignmentRow({
  courseId,
  assignment,
  editable,
  onChanged,
}: {
  courseId: string;
  assignment: AssignmentDto;
  /** false saat kursus pending_review / published — tombol edit/hapus disembunyikan. */
  editable: boolean;
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState(false);
  // Modal tinggi penuh hanya untuk langkah 2 (editor instruksi); langkah lain mengikuti isi.
  const [wizardTall, setWizardTall] = useState(false);
  const del = useMutation({
    mutationFn: () => deleteMentorAssignment(assignment.id),
    onSuccess: onChanged,
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <ChartCard className="px-6 py-5">
      <>
        {/* Judul di kiri (truncate saat panjang), tombol selalu di kanan satu baris */}
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-sm font-bold">{assignment.title}</p>
          {assignment.dueAt && (
            <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--fg-soft)]">
              tenggat{' '}
              {new Date(assignment.dueAt).toLocaleDateString('id-ID', {
                day: 'numeric',
                month: 'short',
              })}
            </span>
          )}
          {editable && (
            <div className="flex shrink-0 items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="text-xs"
                onClick={() => setEditing(true)}
              >
                Ubah
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="text-xs text-[var(--stamp)] hover:bg-[var(--stamp)]/10"
                onClick={async () => {
                  const ok = await confirmDialog({
                    title: 'Hapus tugas ini?',
                    message: `${assignment.title} beserta semua pengumpulannya akan terhapus.`,
                    confirmText: 'Hapus',
                    danger: true,
                  });
                  if (ok) del.mutate();
                }}
              >
                Hapus
              </Button>
            </div>
          )}
        </div>
        <p className="mt-1.5 line-clamp-2 whitespace-pre-line text-sm leading-relaxed text-[var(--fg-soft)]">
          {htmlToText(assignment.instructions)}
        </p>
      </>
      {editing && (
        <Dialog
          open
          onClose={() => {
            setEditing(false);
            setWizardTall(false);
          }}
          fit={wizardTall ? 'tall' : 'auto'}
        >
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--line)] px-5">
              <div>
                <h2 className="text-sm font-extrabold">Ubah Tugas</h2>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                  Posisi tugas diatur lewat dialog “Tambah Materi” → jenis Tugas
                </p>
              </div>
              <DialogCloseBtn
                onClose={() => {
                  setEditing(false);
                  setWizardTall(false);
                }}
              />
            </header>
            <div className="flex min-h-0 flex-1 flex-col px-5 py-4">
              <AssignmentForm
                courseId={courseId}
                initial={assignment}
                onStepChange={(s) => setWizardTall(s === 2)}
                onDone={() => {
                  setEditing(false);
                  setWizardTall(false);
                  onChanged();
                }}
              />
            </div>
          </div>
        </Dialog>
      )}
    </ChartCard>
  );
}

/** Panel Peserta: rekap progres siswa + antrian koreksi esai. */
function ParticipantsPanel({ courseId }: { courseId: string }) {
  const qc = useQueryClient();
  const progress = useQuery({
    queryKey: ['mentor-progress', courseId],
    queryFn: () => getCourseProgress(courseId),
  });
  const essays = useQuery({
    queryKey: ['mentor-essays', courseId],
    queryFn: () => listPendingEssays(courseId),
  });

  return (
    <div className="space-y-5">
      {progress.isLoading ? (
        <ScreenLoading />
      ) : (
        <>
          {/* Ringkasan progres */}
          {progress.data && progress.data.items.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)]/40 px-4 py-3">
                <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--fg-soft)]">
                  Rata-rata progres
                </p>
                <p className="mt-1 font-mono text-lg font-bold">
                  {progress.data!.summary.avgProgress}%
                </p>
              </div>
              <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)]/40 px-4 py-3">
                <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--fg-soft)]">
                  Lulus / selesai
                </p>
                <p className="mt-1 font-mono text-lg font-bold">
                  {progress.data!.summary.completedCount}{' '}
                  <span className="text-sm font-semibold text-[var(--fg-soft)]">
                    ({progress.data!.summary.completionRate}%)
                  </span>
                </p>
              </div>
              <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)]/40 px-4 py-3">
                <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--fg-soft)]">
                  Rata-rata kuis lulus
                </p>
                <p className="mt-1 font-mono text-lg font-bold">
                  {progress.data!.summary.avgQuizPassed}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)]/40 px-4 py-3">
                <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--fg-soft)]">
                  Perlu perhatian (&lt;50%)
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-amber-500">
                  {progress.data!.summary.strugglingCount}
                </p>
              </div>
            </div>
          )}
          <DataTable
            title="Progres Peserta"
            headerExtra={
              progress.data
                ? `${progress.data.totalStudents} peserta · ${progress.data.totalLectures} materi`
                : undefined
            }
            headerActions={
              progress.data && progress.data.items.length > 0 ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs"
                  onClick={() =>
                    downloadCsv(
                      `/mentor/courses/${courseId}/progress/export`,
                      `progress-${courseId}.csv`,
                    ).catch(() => toast.error('Gagal mengunduh CSV'))
                  }
                >
                  Ekspor CSV
                </Button>
              ) : undefined
            }
            skin="adminlte"
            searchable
            paginated
            minW="min-w-[620px]"
            emptyMessage="Belum ada peserta yang mendaftar."
            rows={progress.data?.items ?? []}
            rowKey={(r) => r.userId}
            columns={[
              {
                key: 'student',
                header: 'Peserta',
                searchValue: (r) => `${r.name} ${r.email}`,
                render: (r) => (
                  <span>
                    <span className="block font-semibold">{r.name}</span>
                    <span className="block font-mono text-[10px] text-[var(--fg-soft)]">
                      {r.email}
                    </span>
                  </span>
                ),
              },
              {
                key: 'progress',
                header: 'Progres',
                render: (r) => (
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-28 overflow-hidden rounded-full bg-[var(--bg-soft)]">
                      <div
                        className="h-full rounded-full bg-[image:var(--grad)]"
                        style={{ width: `${r.percent}%` }}
                      />
                    </div>
                    <span className="font-mono text-xs">{r.percent}%</span>
                  </div>
                ),
              },
              {
                key: 'lectures',
                header: 'Materi Selesai',
                headerClassName: 'text-center',
                cellClassName: 'text-center',
                render: (r) => (
                  <span className="font-mono text-xs">
                    {r.completedLectures}/{r.totalLectures}
                  </span>
                ),
              },
              {
                key: 'quiz',
                header: 'Kuis Lulus',
                headerClassName: 'text-center',
                cellClassName: 'text-center',
                render: (r) => <span className="font-mono text-xs">{r.quizPassed}</span>,
              },
              {
                key: 'activity',
                header: 'Aktivitas',
                headerClassName: 'text-center',
                cellClassName: 'text-center',
                render: (r) => (
                  <span className="font-mono text-[11px] text-[var(--fg-soft)]">
                    {r.lastActivityAt
                      ? new Date(r.lastActivityAt).toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                        })
                      : '—'}
                  </span>
                ),
              },
            ]}
          />
        </>
      )}

      <QuizStatsCard courseId={courseId} />

      <ChartCard className="px-6 py-6">
        <h3 className="mb-1 text-base font-extrabold">Koreksi Esai</h3>
        <p className="mb-4 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--fg-soft)]">
          JAWABAN ESAI YANG MENUNGGU PENILAIAN
        </p>
        {essays.isLoading ? (
          <div className="h-16 animate-pulse rounded bg-[var(--bg-soft)]" />
        ) : (essays.data?.length ?? 0) === 0 ? (
          <p className="font-mono text-xs text-[var(--fg-soft)]">
            Tidak ada esai yang menunggu penilaian. 🎉
          </p>
        ) : (
          <div className="space-y-4">
            {essays.data!.map((e) => (
              <EssayGradeRow
                key={e.attemptId}
                courseId={courseId}
                item={e}
                onGraded={() => {
                  qc.invalidateQueries({ queryKey: ['mentor-essays', courseId] });
                  qc.invalidateQueries({ queryKey: ['mentor-progress', courseId] });
                }}
              />
            ))}
          </div>
        )}
      </ChartCard>
    </div>
  );
}

/** Kartu statistik kelulusan kuis: rata-rata attempt lulus/total + rata-rata skor per kuis. */
function QuizStatsCard({ courseId }: { courseId: string }) {
  const stats = useQuery({
    queryKey: ['mentor-quiz-stats', courseId],
    queryFn: () => getQuizStats(courseId),
  });
  if (stats.isLoading) {
    return <ScreenLoading />;
  }
  if (!stats.data || stats.data.items.length === 0) return null;
  const { summary, items } = stats.data;
  return (
    <DataTable
      title="Statistik Kuis"
      headerExtra={`Rata-rata lulus ${summary.overallPassRate}% · ${summary.totalPassed}/${summary.totalAttempts} percobaan · skor ${summary.avgScore}`}
      skin="adminlte"
      searchable
      paginated
      minW="min-w-[560px]"
      emptyMessage="Belum ada data kuis."
      rows={items}
      rowKey={(r) => r.lectureId}
      columns={[
        {
          key: 'title',
          header: 'Kuis',
          searchValue: (r) => r.title,
          render: (r) => <span className="font-semibold">{r.title}</span>,
        },
        {
          key: 'attempts',
          header: 'Percobaan',
          headerClassName: 'text-center',
          cellClassName: 'text-center',
          render: (r) => <span className="font-mono text-xs">{r.attempts}</span>,
        },
        {
          key: 'passed',
          header: 'Lulus',
          headerClassName: 'text-center',
          cellClassName: 'text-center',
          render: (r) => <span className="font-mono text-xs">{r.passed}</span>,
        },
        {
          key: 'passRate',
          header: 'Rata-rata Lulus',
          headerClassName: 'text-center',
          cellClassName: 'text-center',
          render: (r) => (
            <div className="flex items-center justify-center gap-2">
              <div className="h-2 w-20 overflow-hidden rounded-full bg-[var(--bg-soft)]">
                <div
                  className="h-full rounded-full bg-[image:var(--grad)]"
                  style={{ width: `${r.passRate}%` }}
                />
              </div>
              <span className="font-mono text-xs">{r.passRate}%</span>
            </div>
          ),
        },
        {
          key: 'avgScore',
          header: 'Rata-rata Skor',
          headerClassName: 'text-center',
          cellClassName: 'text-center',
          render: (r) => <span className="font-mono text-xs">{r.avgScore}</span>,
        },
        {
          key: 'pending',
          header: 'Esai Menunggu Dinilai',
          headerClassName: 'text-center',
          cellClassName: 'text-center',
          render: (r) =>
            r.pendingEssays > 0 ? (
              <span className="font-mono text-xs text-amber-500">{r.pendingEssays}</span>
            ) : (
              <span className="font-mono text-xs text-[var(--fg-soft)]">0</span>
            ),
        },
      ]}
    />
  );
}

function EssayGradeRow({
  courseId,
  item,
  onGraded,
}: {
  courseId: string;
  item: PendingEssayDto;
  onGraded: () => void;
}) {
  const [score, setScore] = useState(item.mcqScore);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const grade = useMutation({
    mutationFn: () =>
      gradeEssayAttempt(courseId, item.attemptId, {
        score,
        feedback: feedback.trim() || undefined,
      }),
    onSuccess: onGraded,
    onError: (e) => setError(errMsg(e)),
  });

  return (
    <div className="rounded-lg border border-[var(--line)] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-bold">{item.studentName}</p>
        <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--fg-soft)]">
          kuis: {item.lectureTitle}
        </span>
        <span className="font-mono text-[10px] text-[var(--fg-soft)]">
          skor pilihan ganda otomatis: {item.mcqScore}
        </span>
      </div>
      <div className="mt-2 space-y-2">
        {item.essays.map((es: { prompt: string; answer: string }, i: number) => (
          <div key={i} className="rounded-lg bg-[var(--bg-soft)] px-3 py-2">
            <p className="text-xs font-semibold text-[var(--fg-soft)]">{es.prompt}</p>
            <p className="mt-1 whitespace-pre-line text-sm leading-relaxed">
              {es.answer || <i className="text-[var(--fg-soft)]">(kosong)</i>}
            </p>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="block">
          <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
            Nilai akhir (0-100)
          </span>
          <Input
            type="number"
            min={0}
            max={100}
            value={score}
            onChange={(e) => setScore(Number(e.target.value))}
            className="w-24"
          />
        </label>
        <label className="block flex-1">
          <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
            Umpan Balik (opsional)
          </span>
          <Input
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder="Masukan untuk siswa…"
          />
        </label>
        <Button
          onClick={() => grade.mutate()}
          disabled={grade.isPending}
          size="sm"
          className="text-xs"
        >
          {grade.isPending ? 'Menyimpan…' : 'Nilai Esai'}
        </Button>
      </div>
      <p className="mt-2 font-mono text-[10px] text-[var(--fg-soft)]">
        Lulus bila nilai ≥ batas nilai kuis; progres materi kuis akan tercentang otomatis.
      </p>
      {error && (
        <Alert variant="destructive" className="mt-1">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}

function FormGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 md:grid-cols-2">{children}</div>;
}

function Field({
  label,
  children,
  full,
}: {
  label: string;
  children: React.ReactNode;
  full?: boolean;
}) {
  return (
    <div className={cn(full && 'md:col-span-2')}>
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function ReviewsPanel({ courseId }: { courseId: string }) {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['reviews', courseId], queryFn: () => listReviews(courseId) });
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const replyMut = useMutation({
    mutationFn: (p: { id: string; reply: string }) => replyReview(p.id, p.reply),
    onSuccess: (_data, p) => {
      toast.success('Balasan terkirim.');
      setDrafts((d) => ({ ...d, [p.id]: '' }));
      qc.invalidateQueries({ queryKey: ['reviews', courseId] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  if (list.isLoading) return <SkeletonRows />;
  const items = list.data?.items ?? [];

  return (
    <div className="space-y-4">
      <ChartCard className="px-6 py-6">
        <h3 className="text-base font-extrabold">Ulasan Peserta</h3>
        <p className="mt-1 text-sm text-[var(--fg-soft)]">
          Lihat dan balas ulasan dari peserta kursus ini.
        </p>
      </ChartCard>
      {items.length === 0 ? (
        <ChartCard className="px-6 py-8">
          <p className="text-sm text-[var(--fg-soft)]">Belum ada ulasan untuk kursus ini.</p>
        </ChartCard>
      ) : (
        items.map((r: ReviewDto) => (
          <ChartCard key={r.id} className="px-6 py-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold">{r.authorName}</p>
                <p className="font-mono text-[11px] text-amber-500">
                  {'★'.repeat(r.rating)}
                  {'☆'.repeat(5 - r.rating)}
                </p>
              </div>
              <span className="font-mono text-[10px] text-[var(--fg-soft)]">
                {r.createdAt ? new Date(r.createdAt).toLocaleDateString('id-ID') : ''}
              </span>
            </div>
            {r.review && (
              <p className="mt-2 text-sm leading-relaxed text-[var(--fg-soft)]">{r.review}</p>
            )}
            {r.mentorReply ? (
              <div className="mt-3 rounded-lg border-l-2 border-[var(--accent)] bg-[var(--bg-soft)]/60 px-3 py-2">
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
                  Balasan Anda
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[var(--fg-soft)]">
                  {r.mentorReply}
                </p>
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                <Textarea
                  rows={2}
                  value={drafts[r.id] ?? ''}
                  onChange={(e) => setDrafts((d) => ({ ...d, [r.id]: e.target.value }))}
                  placeholder="Tulis balasan untuk ulasan ini…"
                />
                <Button
                  size="sm"
                  className="text-xs"
                  onClick={() => {
                    const text = (drafts[r.id] ?? '').trim();
                    if (!text) return;
                    replyMut.mutate({ id: r.id, reply: text });
                  }}
                  disabled={replyMut.isPending || !(drafts[r.id] ?? '').trim()}
                >
                  {replyMut.isPending ? 'Mengirim…' : 'Kirim Balasan'}
                </Button>
              </div>
            )}
          </ChartCard>
        ))
      )}
    </div>
  );
}

function PreviewLink({ lectureKey }: { lectureKey: string }) {
  const [url, setUrl] = useState('');
  const [show, setShow] = useState(false);
  const load = async () => {
    const { data } = await api.get('/media/playback', { params: { key: lectureKey } });
    setUrl(data.url);
    setShow(true);
  };
  return (
    <div className="w-full">
      <button onClick={load} className="font-mono text-[10px] text-[var(--accent)] underline">
        uji tautan presigned
      </button>
      {show && url && (
        <p className="mt-1 w-full break-all font-mono text-[9px] text-[var(--fg-soft)]">
          {url.slice(0, 120)}…
        </p>
      )}
    </div>
  );
}

/* ===== Panel Sertifikat: upload desain + editor posisi nama & kode ===== */

const CERT_NAME_DEFAULT_SIZE = 24;
const CERT_CODE_DEFAULT_SIZE = 12;

function CertificateTemplatePanel({
  courseId,
  data,
}: {
  courseId: string;
  data: MentorCourseDetail;
}) {
  const qc = useQueryClient();
  // Kursus pending_review / published terkunci — template tidak bisa diubah.
  const editable = ['draft', 'rejected'].includes(data.course.status);
  const saved = data.course.certificateTemplate ?? null;
  const [imageKey, setImageKey] = useState<string>(saved?.imageKey ?? '');
  const [imageUrl, setImageUrl] = useState<string>('');
  const [namePos, setNamePos] = useState<{ x: number; y: number }>(
    saved?.namePos ?? { x: 50, y: 45 },
  );
  const [codePos, setCodePos] = useState<{ x: number; y: number }>(
    saved?.codePos ?? { x: 50, y: 85 },
  );
  const [nameFontSize, setNameFontSize] = useState<number>(
    saved?.nameFontSize ?? CERT_NAME_DEFAULT_SIZE,
  );
  const [codeFontSize, setCodeFontSize] = useState<number>(
    saved?.codeFontSize ?? CERT_CODE_DEFAULT_SIZE,
  );
  const [busy, setBusy] = useState(false);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ target: 'name' | 'code'; offsetX: number; offsetY: number } | null>(
    null,
  );
  const [imgError, setImgError] = useState(false);

  // Muat URL preview gambar desain (presigned playback).
  useEffect(() => {
    if (!imageKey) {
      setImageUrl('');
      return;
    }
    let alive = true;
    getMediaPlaybackUrl(imageKey)
      .then((url) => alive && setImageUrl(url))
      .catch(() => alive && setImgError(true));
    return () => {
      alive = false;
    };
  }, [imageKey]);

  const upload = async (file: File) => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      toast.error('Desain harus JPG/PNG/WebP.');
      return;
    }
    setBusy(true);
    try {
      const presign = await presignUpload({
        kind: 'thumbnail',
        filename: file.name,
        contentType: file.type,
        size: file.size,
      });
      await fetch(presign.url, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      setImageKey(presign.key);
      setImgError(false);
      toast.success('Desain sertifikat diunggah.');
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (!dragRef.current || !previewRef.current) return;
      const rect = previewRef.current.getBoundingClientRect();
      const clamp = (v: number) => Math.min(Math.max(v, 0), 100);
      const pos = {
        x: clamp(((e.clientX - rect.left) / rect.width) * 100 - dragRef.current.offsetX),
        y: clamp(((e.clientY - rect.top) / rect.height) * 100 - dragRef.current.offsetY),
      };
      if (dragRef.current.target === 'name') setNamePos(pos);
      else setCodePos(pos);
    };
    const up = () => {
      dragRef.current = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, []);

  const save = useMutation({
    mutationFn: () =>
      setCertificateTemplate(courseId, {
        imageKey,
        namePos,
        codePos,
        nameFontSize,
        codeFontSize,
      }),
    onSuccess: () => {
      toast.success('Template sertifikat tersimpan.');
      qc.invalidateQueries({ queryKey: ['mentor-course', courseId] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const reset = useMutation({
    mutationFn: () => clearCertificateTemplate(courseId),
    onSuccess: () => {
      setImageKey('');
      setImageUrl('');
      toast.success('Template direset ke desain bawaan.');
      qc.invalidateQueries({ queryKey: ['mentor-course', courseId] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const inputRef = useRef<HTMLInputElement | null>(null);

  return (
    <ChartCard className="px-6 py-8">
      <h2 className="text-lg font-extrabold">Template Sertifikat</h2>
      <p className="mt-1 max-w-2xl text-sm text-[var(--fg-soft)]">
        Unggah desain sertifikat (JPG/PNG), lalu geser chip “NAMA SISWA” dan “KODE SERTIFIKAT” ke
        posisi yang diinginkan. Siswa yang mengambil sertifikat akan mendapat PDF dengan desain ini.
      </p>

      <div className="mt-4">
        <button
          type="button"
          disabled={busy || !editable}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) void upload(f);
          }}
          className="flex w-full max-w-md items-center gap-3 rounded-lg border-2 border-dashed border-[var(--line-strong)] bg-[var(--bg-soft)]/40 px-4 py-3 text-left transition hover:border-[var(--accent)]"
        >
          <UploadCloud aria-hidden className="size-5 shrink-0 text-[var(--fg-soft)]" />
          <span className="text-sm">
            {busy ? 'Mengunggah desain…' : 'Pilih / drop gambar desain (JPG/PNG/WebP)'}
          </span>
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
            e.target.value = '';
          }}
        />
      </div>

      {imageUrl ? (
        <div className="mt-5">
          <div
            ref={previewRef}
            className="relative w-full max-w-2xl select-none overflow-hidden rounded-lg border border-[var(--line)]"
          >
            <img src={imageUrl} alt="Desain sertifikat" className="block w-full" />
            <CertificateChip
              label="NAMA SISWA"
              sample="Nama Siswa Contoh"
              pos={namePos}
              fontSize={nameFontSize}
              tone="name"
              onPointerDown={(e) => {
                e.preventDefault();
                if (!editable || !previewRef.current) return;
                const rect = previewRef.current.getBoundingClientRect();
                dragRef.current = {
                  target: 'name',
                  offsetX: ((e.clientX - rect.left) / rect.width) * 100 - namePos.x,
                  offsetY: ((e.clientY - rect.top) / rect.height) * 100 - namePos.y,
                };
              }}
            />
            <CertificateChip
              label="KODE"
              sample="CERT-AB2C-9K7X"
              pos={codePos}
              fontSize={codeFontSize}
              tone="code"
              onPointerDown={(e) => {
                e.preventDefault();
                if (!editable || !previewRef.current) return;
                const rect = previewRef.current.getBoundingClientRect();
                dragRef.current = {
                  target: 'code',
                  offsetX: ((e.clientX - rect.left) / rect.width) * 100 - codePos.x,
                  offsetY: ((e.clientY - rect.top) / rect.height) * 100 - codePos.y,
                };
              }}
            />
          </div>
          <p className="mt-2 font-mono text-[10px] text-[var(--fg-soft)]">
            NAMA {namePos.x.toFixed(0)}%, {namePos.y.toFixed(0)}% · KODE {codePos.x.toFixed(0)}%,{' '}
            {codePos.y.toFixed(0)}% — geser chip untuk mengatur posisi.
          </p>
        </div>
      ) : (
        imgError && (
          <p className="mt-4 text-xs text-[var(--stamp)]">
            Pratinjau tidak dapat dimuat — unggah ulang desain.
          </p>
        )
      )}

      <div className="mt-4 flex flex-wrap items-end gap-4">
        <div>
          <Label>UKURAN NAMA (PT)</Label>
          <Input
            type="number"
            min={6}
            max={120}
            value={nameFontSize}
            onChange={(e) => setNameFontSize(Number(e.target.value))}
            className="w-28"
          />
        </div>
        <div>
          <Label>UKURAN KODE (PT)</Label>
          <Input
            type="number"
            min={4}
            max={80}
            value={codeFontSize}
            onChange={(e) => setCodeFontSize(Number(e.target.value))}
            className="w-28"
          />
        </div>
        {editable && (
          <>
            <Button
              onClick={() => save.mutate()}
              disabled={save.isPending || !imageKey}
              className="text-xs"
            >
              {save.isPending ? 'Menyimpan…' : 'Simpan Template'}
            </Button>
            <Button
              variant="outline"
              onClick={() => reset.mutate()}
              disabled={reset.isPending || (!saved && !imageKey)}
              className="text-xs"
            >
              Reset
            </Button>
          </>
        )}
      </div>
    </ChartCard>
  );
}

function CertificateChip({
  label,
  sample,
  pos,
  fontSize,
  tone,
  onPointerDown,
}: {
  label: string;
  sample: string;
  pos: { x: number; y: number };
  fontSize: number;
  tone: 'name' | 'code';
  onPointerDown: (e: React.PointerEvent) => void;
}) {
  return (
    <svg
      onPointerDown={onPointerDown}
      aria-label={label}
      viewBox={`0 0 842 ${fontSize * 1.4}`}
      className="absolute left-0 w-full overflow-visible pointer-events-none"
      style={{
        top: `${pos.y}%`,
      }}
    >
      <rect
        x={(842 * pos.x) / 100 - fontSize * sample.length * 0.34 - 4}
        y={-fontSize * 0.15}
        width={fontSize * sample.length * 0.68 + 8}
        height={fontSize * 1.3}
        fill="transparent"
        stroke="#46677a"
        strokeWidth={0.8}
        strokeDasharray="3 2"
        pointerEvents="all"
        className="cursor-grab touch-none active:cursor-grabbing"
      />
      <text
        x={(842 * pos.x) / 100}
        y={-fontSize * 0.15 - 5}
        textAnchor="middle"
        fontSize={10}
        fill="#46677a"
      >
        {label}
      </text>
      <text
        x={(842 * pos.x) / 100}
        y={fontSize * (tone === 'name' ? 0.683 : 0.629)}
        textAnchor="middle"
        fontSize={fontSize}
        fill="#12233B"
        fontFamily={
          tone === 'name' ? 'Times New Roman, Times, serif' : 'Courier New, Courier, monospace'
        }
        fontWeight={tone === 'name' ? 'bold' : 'normal'}
        pointerEvents="bounding-box"
        className="pointer-events-auto cursor-grab touch-none active:cursor-grabbing"
      >
        {sample}
      </text>
    </svg>
  );
}
export function MentorParticipantsPage() {
  const navigate = useNavigate();
  const [selected, setSelected] = useState<{ id: string; title: string } | null>(null);
  const courses = useQuery({
    queryKey: ['mentor-courses-participants'],
    // Hanya kursus terbit — peserta hanya ada pada kursus terbit.
    queryFn: () => listMentorCourses('published'),
  });
  const participants = useQuery({
    queryKey: ['mentor-participants'],
    queryFn: () => listMentorParticipants(),
  });

  const rows = participants.data ?? [];
  const countByCourse = new Map<string, MentorParticipantRow[]>();
  for (const p of rows) {
    const list = countByCourse.get(p.courseId) ?? [];
    list.push(p);
    countByCourse.set(p.courseId, list);
  }
  const selectedParticipants = selected
    ? (countByCourse.get(selected.id) ?? []).sort((a, b) => b.percent - a.percent)
    : [];

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <DashboardSidebar
        caption="Panel Mentor"
        items={MENTOR_NAV}
        activeKey="peserta"
        onSelect={(key) => {
          const item = MENTOR_NAV.find((n) => n.key === key);
          if (item) navigate(item.to);
        }}
      />
      <div className="min-w-0 flex-1">
        <PanelHeader caption="Panel Mentor" activeLabel="Peserta" />
        <div className="w-full px-4 py-8 lg:px-8 lg:py-10">
          <div className="mt-8">
            {selected ? (
              <>
                <div className="mb-4 flex items-center justify-end gap-3">
                  <Button variant="outline" className="text-xs" onClick={() => setSelected(null)}>
                    ← Kembali ke daftar kursus
                  </Button>
                </div>
                {participants.isLoading ? (
                  <SkeletonRows />
                ) : (
                  <DataTable
                    title="Daftar Peserta"
                    headerExtra={`${selectedParticipants.length} peserta terdaftar`}
                    skin="adminlte"
                    searchable
                    paginated
                    minW="min-w-[680px]"
                    emptyMessage="Belum ada siswa terdaftar di kursus ini."
                    rows={selectedParticipants}
                    rowKey={(p) => p.enrollmentId}
                    columns={[
                      {
                        key: 'siswa',
                        header: 'Nama Siswa',
                        searchValue: (p) => p.userName,
                        render: (p) => <span className="font-semibold">{p.userName}</span>,
                      },
                      {
                        key: 'progres',
                        header: 'Progres',
                        render: (p) => (
                          <span className="inline-flex min-w-[120px] items-center gap-2">
                            <span className="h-1.5 w-20 overflow-hidden rounded-full bg-[var(--bg-soft)]">
                              <span
                                className="block h-full rounded-full bg-[image:var(--grad)]"
                                style={{ width: `${p.percent}%` }}
                              />
                            </span>
                            <span className="font-mono text-xs">{p.percent}%</span>
                          </span>
                        ),
                      },
                      {
                        key: 'status',
                        header: 'Status',
                        render: (p) =>
                          p.completedAt ? (
                            <Stamp tone="terbit">LULUS</Stamp>
                          ) : p.percent > 0 ? (
                            <Stamp tone="review">BERJALAN</Stamp>
                          ) : (
                            <Stamp tone="draft">BELUM MULAI</Stamp>
                          ),
                      },
                      {
                        key: 'daftar',
                        header: 'Tanggal Daftar',
                        render: (p) => (
                          <span className="font-mono text-xs text-[var(--fg-soft)]">
                            {p.enrolledAt
                              ? new Date(p.enrolledAt).toLocaleDateString('id-ID')
                              : '—'}
                          </span>
                        ),
                      },
                    ]}
                  />
                )}
              </>
            ) : courses.isLoading || participants.isLoading ? (
              <SkeletonRows />
            ) : (courses.data?.items ?? []).length === 0 ? (
              <ChartCard className="px-6 py-10 text-center">
                <p className="font-mono text-xs text-[var(--fg-soft)]">
                  Anda belum punya kursus. Buat kursus dahulu di tab Kursus Dikelola.
                </p>
              </ChartCard>
            ) : (
              <DataTable
                title="Daftar Kursus"
                headerExtra={`${courses.data!.items.length} kursus`}
                skin="adminlte"
                searchable
                paginated
                minW="min-w-[640px]"
                emptyMessage="Belum ada kursus."
                rows={courses.data!.items}
                rowKey={(c) => c.id}
                columns={[
                  {
                    key: 'judul',
                    header: 'Judul Kursus',
                    searchValue: (c) => `${c.title} ${c.slug}`,
                    render: (c) => (
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{c.title}</p>
                        <p className="font-mono text-[10px] text-[var(--fg-soft)]">/{c.slug}</p>
                      </div>
                    ),
                  },
                  {
                    key: 'peserta',
                    header: 'Jumlah Peserta',
                    render: (c) => (
                      <span className="font-mono font-bold">
                        {(countByCourse.get(c.id) ?? []).length}
                      </span>
                    ),
                  },
                  {
                    key: 'status',
                    header: 'Status Kursus',
                    render: (c) => (
                      <Stamp
                        tone={
                          c.status === 'published'
                            ? 'terbit'
                            : c.status === 'rejected'
                              ? 'ditolak'
                              : c.status === 'pending_review'
                                ? 'review'
                                : 'draft'
                        }
                      >
                        {courseStatusLabel(c.status)}
                      </Stamp>
                    ),
                  },
                  {
                    key: 'aksi',
                    header: 'Aksi',
                    headerClassName: 'text-center',
                    cellClassName: 'text-center',
                    render: (c) => (
                      <Button
                        variant="outline"
                        className="text-xs"
                        onClick={() => setSelected({ id: c.id, title: c.title })}
                      >
                        Detail
                      </Button>
                    ),
                  },
                ]}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** ===== Halaman Kupon mentor: kupon hanya berlaku di kursus yang dipilih ===== */
export function MentorCouponsPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [modalOpen, setModalOpen] = useState(false);
  const list = useQuery({
    queryKey: ['mentor-coupons'],
    queryFn: listMentorCoupons,
  });

  const toggle = useMutation({
    mutationFn: (c: AdminCouponRow) => updateMentorCoupon(c.id, { isActive: !c.isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['mentor-coupons'] }),
    onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: (id: string) => deleteMentorCoupon(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['mentor-coupons'] }),
    onError: (e) => toast.error(errMsg(e)),
  });

  const items = list.data?.items ?? [];

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <DashboardSidebar
        caption="Panel Mentor"
        items={MENTOR_NAV}
        activeKey="kupon"
        onSelect={(key) => {
          const item = MENTOR_NAV.find((n) => n.key === key);
          // navigate() SPA — window.location.assign() akan reload penuh
          // seluruh aplikasi setiap pindah dari halaman ini.
          if (item) navigate(item.to);
        }}
      />
      <div className="min-w-0 flex-1">
        <PanelHeader caption="Panel Mentor" activeLabel="Kupon" />
        <div className="w-full px-4 py-8 lg:px-8 lg:py-10">
          <div className="mt-8 space-y-4">
            <CreateMentorCouponDialog open={modalOpen} onClose={() => setModalOpen(false)} />
            {list.isLoading ? (
              <SkeletonRows />
            ) : (
              <DataTable
                title="Kupon Saya"
                headerActions={
                  <Button onClick={() => setModalOpen(true)} className="text-xs">
                    <Plus aria-hidden className="mr-1 inline size-3.5" /> Tambah Kupon
                  </Button>
                }
                skin="adminlte"
                paginated
                minW="min-w-[820px]"
                emptyMessage="Belum ada kupon. Buat kupon lalu pilih kursus tempat kupon berlaku."
                rows={items}
                rowKey={(c) => c.id}
                columns={[
                  {
                    key: 'code',
                    header: 'Kode',
                    render: (c) => (
                      <span className="font-mono text-xs font-bold text-[var(--accent)]">
                        {c.code}
                      </span>
                    ),
                  },
                  {
                    key: 'value',
                    header: 'Diskon',
                    render: (c) => (
                      <span className="font-semibold">
                        {c.discountType === 'percent'
                          ? `${c.discountValue}%`
                          : formatIDR(c.discountValue)}
                      </span>
                    ),
                  },
                  {
                    key: 'scope',
                    header: 'Berlaku di Kursus',
                    render: (c) =>
                      c.courseTitles && c.courseTitles.length > 0 ? (
                        <span className="block text-xs">{c.courseTitles.join(', ')}</span>
                      ) : (
                        <span className="font-mono text-[10px] text-[var(--fg-soft)]">
                          tanpa cakupan
                        </span>
                      ),
                  },
                  {
                    key: 'uses',
                    header: 'Pakai',
                    render: (c) => {
                      const pct =
                        c.maxUses > 0
                          ? Math.min(100, Math.round((c.usedCount / c.maxUses) * 100))
                          : 0;
                      return (
                        <span className="inline-flex flex-col gap-1 whitespace-nowrap">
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
                    render: (c) => (
                      <span className="font-mono text-xs">
                        {c.validUntil
                          ? new Date(c.validUntil).toLocaleDateString('id-ID')
                          : 'Tanpa batas'}
                      </span>
                    ),
                  },
                  {
                    key: 'status',
                    header: 'Status',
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
                          onClick={() => toggle.mutate(c)}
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
        </div>
      </div>
    </div>
  );
}

function CreateMentorCouponDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [code, setCode] = useState('');
  const [type, setType] = useState<'percent' | 'fixed'>('percent');
  const [value, setValue] = useState(10);
  const [maxUses, setMaxUses] = useState(0);
  const [validUntil, setValidUntil] = useState('');
  const [applyAllCourses, setApplyAllCourses] = useState(false);
  const [courseIds, setCourseIds] = useState<string[]>([]);

  const courses = useQuery({
    queryKey: ['mentor-courses-for-coupon'],
    // Kupon hanya untuk kursus terbit.
    queryFn: () => listMentorCourses('published'),
    enabled: open,
  });

  const create = useMutation({
    mutationFn: () =>
      createMentorCoupon({
        code: code.trim().toUpperCase(),
        courseIds: applyAllCourses ? [] : courseIds,
        discountType: type,
        discountValue: value,
        maxUses,
        validUntil: validUntil || undefined,
      }),
    onSuccess: () => {
      setCode('');
      setApplyAllCourses(false);
      setCourseIds([]);
      setMaxUses(0);
      setValidUntil('');
      toast.success('Kupon berhasil dibuat.');
      onClose();
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <Dialog open={open} onClose={onClose} fit="auto">
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--line)] px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-extrabold">Buat Kupon Baru</h2>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
              {applyAllCourses
                ? 'KUPON BERLAKU UNTUK SEMUA KURSUS ANDA'
                : 'KUPON HANYA BERLAKU UNTUK KURSUS YANG DIPILIH'}
            </p>
          </div>
          <DialogCloseBtn onClose={onClose} />
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          <div className="mt-4 space-y-4">
            <div>
              <Label htmlFor="mc-code">Kode Kupon</Label>
              <Input
                id="mc-code"
                placeholder="DISKON10"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
              />
            </div>

            <div>
              <Label>Cakupan Kursus</Label>
              <label className="mb-2 mt-1 flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--bg-soft)]/40 px-3 py-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={applyAllCourses}
                  onChange={(e) => setApplyAllCourses(e.target.checked)}
                />
                <span>Berlaku untuk semua kursus saya</span>
              </label>
              {!applyAllCourses &&
                (courses.isLoading ? (
                  <SkeletonRows />
                ) : (courses.data?.items ?? []).length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[var(--line)] px-3 py-3 font-mono text-xs text-[var(--fg-soft)]">
                    Anda belum punya kursus. Buat kursus dahulu.
                  </p>
                ) : (
                  <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-lg border border-[var(--line)] p-3">
                    {courses.data!.items.map((c) => (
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
                          {courseStatusLabel(c.status)}
                        </span>
                      </label>
                    ))}
                  </div>
                ))}
              {!applyAllCourses && courseIds.length > 0 && (
                <p className="mt-1 font-mono text-[10px] text-[var(--accent)]">
                  {courseIds.length} kursus dipilih
                </p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="mc-type">Tipe Diskon</Label>
                <Select
                  id="mc-type"
                  value={type}
                  onChange={(e) => setType(e.target.value as 'percent' | 'fixed')}
                >
                  <option value="percent" className="bg-[var(--card)] text-[var(--fg)]">
                    Persen (%)
                  </option>
                  <option value="fixed" className="bg-[var(--card)] text-[var(--fg)]">
                    Nominal (Rp)
                  </option>
                </Select>
              </div>
              <div>
                <Label htmlFor="mc-value">Nilai Diskon</Label>
                <Input
                  id="mc-value"
                  type="number"
                  min={1}
                  value={value}
                  onChange={(e) => setValue(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="mc-uses">Kuota (0 = ∞)</Label>
                <Input
                  id="mc-uses"
                  type="number"
                  min={0}
                  value={maxUses}
                  onChange={(e) => setMaxUses(Number(e.target.value))}
                />
              </div>
              <div>
                <Label htmlFor="mc-until">Berlaku Sampai (opsional)</Label>
                <Input
                  id="mc-until"
                  type="date"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] pt-4">
              <Button type="button" variant="ghost" onClick={onClose} className="text-xs">
                Batal
              </Button>
              <Button
                onClick={() => create.mutate()}
                disabled={
                  code.trim().length < 3 ||
                  (!applyAllCourses && courseIds.length === 0) ||
                  create.isPending
                }
                className="text-xs"
              >
                {create.isPending ? 'Menyimpan…' : '+ Buat Kupon'}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
