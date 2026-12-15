import { sanitizeHtml } from '../lib/sanitize.js';
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import {
  courseDetail,
  enroll,
  createPayment,
  syncCoursePayments,
  myEnrollment,
  lecturePreview,
  listReviews,
  createReview,
  deleteReview,
  type CourseDetailLecture,
  type CourseDetailSubSection,
} from '../lib/api.js';
import { Header } from '../components/Header.js';
import { Chip } from '../components/ui/Panel.js';
import { Button, Input } from '../components/ui/inputs.js';
import { Panel } from '../components/ui/Panel.js';
import { Ekg } from '../components/ui/Ekg.js';
import { formatIDR, cn } from '../lib/utils.js';
import { difficultyLabel, languageLabel } from '../lib/constants.js';
import { useAuthStore } from '../lib/auth-store.js';
import type { ReviewDto } from '../lib/types.js';
import { toast } from '../lib/toast.js';

export function CourseDetail() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const [coupon, setCoupon] = useState('');
  const [preview, setPreview] = useState<{ lectureId: string; title: string } | null>(null);

  const detail = useQuery({ queryKey: ['course', slug], queryFn: () => courseDetail(slug!) });
  const enrolled = useQuery({
    queryKey: ['enrollment-of', detail.data?.course.id],
    enabled: Boolean(user && detail.data?.course.id),
    queryFn: () => myEnrollment(detail.data!.course.id),
    retry: () => false,
  });

  // Pesanan pending course ini disinkronkan langsung ke Midtrans tiap 5 detik —
  // begitu terkonfirmasi settlement, tombol "Beli Sekarang" berubah jadi terbeli.
  // Diletakkan sebelum early-return agar urutan hook selalu sama (Rules of Hooks).
  const courseId = detail.data?.course.id;
  const pendingPayments = useQuery({
    queryKey: ['pending-payments', courseId],
    enabled: Boolean(user && courseId && !enrolled.data && !detail.data?.course.isFree),
    queryFn: () => syncCoursePayments(courseId!),
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.some((p) => p.status === 'pending') ? 5_000 : false,
  });
  const hasPendingPayment = Boolean(pendingPayments.data?.some((p) => p.status === 'pending'));
  useEffect(() => {
    if (courseId && pendingPayments.data?.some((p) => p.status === 'settlement')) {
      qc.invalidateQueries({ queryKey: ['enrollment-of', courseId] });
      qc.invalidateQueries({ queryKey: ['my-enrollments'] });
    }
  }, [pendingPayments.data, qc, courseId]);

  const doEnroll = useMutation({
    mutationFn: () => enroll(detail.data!.course.id),
    onSuccess: () => {
      // Invalidate semua cache terkait agar halaman belajar langsung mengenali enrollment baru.
      qc.invalidateQueries({ queryKey: ['enrollment-of'] });
      qc.invalidateQueries({ queryKey: ['my-enrollments'] });
      qc.invalidateQueries({ queryKey: ['progress'] });
      navigate(`/belajar/${detail.data!.course.id}`);
    },
    onError: (e) => toast.error(errText(e)),
  });

  const doBuy = useMutation({
    mutationFn: () => createPayment(detail.data!.course.id, coupon.trim() || undefined),
    onSuccess: (payload) => {
      if (payload.settled) {
        qc.invalidateQueries({ queryKey: ['enrollment-of'] });
        qc.invalidateQueries({ queryKey: ['my-enrollments'] });
        navigate(`/belajar/${detail.data!.course.id}`);
        return;
      }
      if (payload.redirectUrl) {
        window.location.href = payload.redirectUrl;
        return;
      }
      const potongan = payload.discountAmount
        ? ` (potongan ${formatIDR(payload.discountAmount)})`
        : '';
      toast.info(
        `Metode lokalan aktif (gateway belum dikonfigurasi). Order: ${payload.orderId} · Nilai ${formatIDR(payload.grossAmount)}${potongan}`,
      );
    },
    onError: (e) => toast.error(errText(e)),
  });

  if (detail.isLoading) {
    return (
      <div className="min-h-screen">
        <Header />
        <div className="mx-auto max-w-7xl px-4 py-16 xl:px-6">
          <div className="h-72 animate-pulse rounded-xl bg-[var(--bg-soft)]" />
        </div>
      </div>
    );
  }
  if (detail.isError || !detail.data) {
    return (
      <div className="min-h-screen">
        <Header />
        <div className="mx-auto max-w-5xl px-4 py-24 text-center text-sm text-[var(--fg-soft)]">
          Kursus tidak ditemukan.{' '}
          <Link className="font-semibold text-[var(--accent)] underline" to="/courses">
            kembali ke katalog
          </Link>
        </div>
      </div>
    );
  }

  const course = detail.data.course;

  const countAll = (s: { lectures: unknown[]; subsections: { lectures: unknown[] }[] }) =>
    s.lectures.length + s.subsections.reduce((a, sub) => a + sub.lectures.length, 0);
  const sumDur = (s: {
    lectures: { durationSec: number }[];
    subsections: { lectures: { durationSec: number }[] }[];
  }) =>
    s.lectures.reduce((a, l) => a + l.durationSec, 0) +
    s.subsections.reduce((a, sub) => a + sub.lectures.reduce((x, l) => x + l.durationSec, 0), 0);
  const totalLectures = detail.data.curriculum.reduce((acc, s) => acc + countAll(s), 0);
  const totalDuration = detail.data.curriculum.reduce((acc, s) => acc + sumDur(s), 0);
  const minutes = Math.ceil(totalDuration / 60);

  return (
    <div className="min-h-screen">
      <Header />

      {/* HERO */}
      <section className="bg-[var(--color-heading)] pb-24 pt-10 text-white dark:bg-[#0a101d]">
        <div className="mx-auto max-w-7xl px-4 xl:px-6">
          <nav className="mb-5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#8b98b5]">
            <Link to="/" className="hover:text-white">
              Home
            </Link>
            <span aria-hidden> · </span>
            <Link to="/courses" className="hover:text-white">
              Katalog
            </Link>
            <span aria-hidden> · </span>
            <span className="text-white">{course.categoryName}</span>
          </nav>
          <h1 className="max-w-3xl text-3xl font-extrabold leading-tight tracking-tight md:text-[40px] md:leading-[1.15]">
            {course.title}
          </h1>
          <p className="mt-4 max-w-3xl leading-relaxed text-[#c5cede]">{course.summary}</p>
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#8b98b5]">
            <span className="flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-white/10 font-mono text-[11px]">
                {course.mentor.name.slice(0, 1).toUpperCase()}
              </span>
              Oleh <b className="text-white">{course.mentor.name}</b>
            </span>
            <span>👥 {course.studentsCount} siswa</span>
            {minutes > 0 && <span>⏱ ~{minutes} menit</span>}
          </div>
        </div>
      </section>

      {/* BODY */}
      <div className="mx-auto -mt-16 max-w-7xl pb-20 px-4 xl:px-6">
        <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
          {/* KIRI */}
          <div className="min-w-0 space-y-6">
            <Panel className="p-6">
              <h2 className="mb-2 text-xl font-extrabold">Deskripsi</h2>
              <ExpandableDescription text={course.description || ''} />
              <h3 className="mb-3 mt-6 text-lg font-extrabold">Apa yang akan Anda kuasai</h3>
              <ul className="grid gap-2.5 sm:grid-cols-2">
                {(course.learnings?.length
                  ? course.learnings
                  : ['Materi disusun bertahap sesuai kurikulum']
                ).map((l) => (
                  <li
                    key={l}
                    className="flex gap-2.5 text-sm leading-relaxed text-[var(--fg-soft)]"
                  >
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-100 text-[10px] font-bold text-emerald-600">
                      ✓
                    </span>
                    {l}
                  </li>
                ))}
              </ul>
              <h3 className="mb-3 mt-6 text-lg font-extrabold">Prasyarat</h3>
              <ul className="list-inside list-disc space-y-1 text-sm text-[var(--fg-soft)]">
                {(course.requirements?.length
                  ? course.requirements
                  : ['Tidak ada prasyarat khusus']
                ).map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </Panel>

            <Panel className="p-6">
              <h2 className="mb-4 text-xl font-extrabold">Kurikulum</h2>
              <div className="space-y-3">
                {detail.data.curriculum.map((section, si) => (
                  <CurriculumRow
                    key={section.id}
                    index={si + 1}
                    title={section.title}
                    lectures={section.lectures}
                    subsections={section.subsections}
                    enrolled={Boolean(enrolled.data)}
                    courseId={course.id}
                    onPreview={(l) => setPreview({ lectureId: l.id, title: l.title })}
                  />
                ))}
                {totalLectures === 0 && (
                  <p className="text-sm text-[var(--fg-soft)]">Materi menyusul.</p>
                )}
              </div>
            </Panel>

            <CourseReviews courseId={course.id} enrolled={Boolean(enrolled.data)} />
          </div>

          {/* KANAN - sticky beli */}
          <aside className="h-fit lg:sticky lg:top-24">
            <Panel className="overflow-hidden">
              <CourseMedia
                key={course.id}
                title={course.title}
                videoUrl={course.promoVideoUrl}
                thumbnailUrl={course.thumbnailUrl}
              />
              <div className="p-5">
                <div className="flex items-baseline gap-3">
                  <span className="text-[28px] font-extrabold tracking-tight">
                    {course.isFree ? 'Gratis' : formatIDR(course.price)}
                  </span>
                  {!course.isFree && <Chip tone="violet">Akses selamanya</Chip>}
                </div>

                {user && enrolled.data && (
                  <div className="mt-4 rounded-lg bg-[var(--chip)] p-3.5">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--accent)]">
                      Progres belajarmu
                    </p>
                    <div className="mt-2">
                      <Ekg percent={enrolled.data.progressPercent} showBeat={false} />
                    </div>
                  </div>
                )}

                <div className="mt-4">
                  {!user && (
                    <Button
                      className="w-full"
                      size="lg"
                      onClick={() =>
                        navigate('/login?next=' + encodeURIComponent(location.pathname))
                      }
                    >
                      Masuk untuk mendaftar
                    </Button>
                  )}
                  {user && enrolled.data && (
                    <Link to={`/belajar/${course.id}`}>
                      <Button className="w-full" size="lg">
                        {enrolled.data.progressPercent === 0
                          ? 'Mulai Belajar'
                          : 'Lanjutkan Belajar'}
                      </Button>
                    </Link>
                  )}
                  {user &&
                    !enrolled.data &&
                    !enrolled.isLoading &&
                    (course.isFree ? (
                      <Button
                        className="w-full"
                        size="lg"
                        onClick={() => doEnroll.mutate()}
                        disabled={doEnroll.isPending}
                      >
                        {doEnroll.isPending ? 'Mendaftar…' : 'Daftar Sekarang'}
                      </Button>
                    ) : hasPendingPayment ? (
                      <div className="rounded-lg border border-amber-300/40 bg-amber-100/20 px-3 py-2.5 text-xs font-semibold text-amber-600 dark:text-amber-300">
                        Pembayaran tercatat — menunggu konfirmasi. Halaman ini diperbarui otomatis.
                      </div>
                    ) : (
                      <>
                        <Input
                          placeholder="Punya kode kupon? (opsional)"
                          value={coupon}
                          onChange={(e) => setCoupon(e.target.value.toUpperCase())}
                          className="mb-2"
                          aria-label="Kode kupon"
                        />
                        <Button
                          className="w-full"
                          size="lg"
                          onClick={() => doBuy.mutate()}
                          disabled={doBuy.isPending}
                        >
                          {doBuy.isPending ? 'Menyiapkan…' : 'Beli Sekarang'}
                        </Button>
                      </>
                    ))}
                </div>

                <dl className="mt-5 space-y-2.5 border-t border-dashed border-[var(--line)] pt-5 text-sm">
                  <Spec label="Total materi" value={`${totalLectures} materi`} />
                  <Spec label="Kategori" value={course.categoryName} />
                  <Spec label="Tingkat" value={difficultyLabel(course.difficulty)} />
                  <Spec label="Bahasa" value={languageLabel(course.language)} />
                  <Spec label="Mentor" value={course.mentor.name} />
                  <Spec label="Akses" value="Selama platform aktif" />
                </dl>

                <div className="mt-5 border-t border-dashed border-[var(--line)] pt-5">
                  <p className="mb-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                    MANFAAT
                  </p>
                  <ul className="space-y-2 text-sm text-[var(--fg-soft)]">
                    <li className="flex gap-2">
                      <span className="text-emerald-500">✓</span> Sertifikat berkode unik
                    </li>
                    <li className="flex gap-2">
                      <span className="text-emerald-500">✓</span> Kuis berbobot penilaian otomatis
                    </li>
                    <li className="flex gap-2">
                      <span className="text-emerald-500">✓</span> Progres belajar terpantau
                    </li>
                  </ul>
                </div>
              </div>
            </Panel>
          </aside>
        </div>
      </div>

      {preview && <PreviewModal slug={slug!} preview={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}

function CourseMedia({
  title,
  videoUrl,
  thumbnailUrl,
}: {
  title: string;
  videoUrl?: string;
  thumbnailUrl?: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [active, setActive] = useState(0);
  const count = Number(Boolean(videoUrl)) + Number(Boolean(thumbnailUrl));
  if (!count) return null;
  const goTo = (index: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: index * el.clientWidth, behavior: 'instant' });
  };
  return (
    <div role="region" aria-label="Pratinjau kursus" className="relative overflow-hidden">
      <div
        ref={track}
        tabIndex={count > 1 ? 0 : undefined}
        className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault();
            goTo(Math.max(0, Math.min(count - 1, active + (e.key === 'ArrowRight' ? 1 : -1))));
          }
        }}
        onScroll={(e) => {
          const index = Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth);
          setActive(index);
          if (index > 0) video.current?.pause();
        }}
      >
        {videoUrl && (
          <div className="aspect-[16/9] w-full shrink-0 snap-center bg-black">
            <video
              ref={video}
              aria-label="Video pengenalan kursus"
              autoPlay
              muted
              controls
              playsInline
              preload="metadata"
              poster={thumbnailUrl}
              src={videoUrl}
              className="h-full w-full object-contain"
            />
          </div>
        )}
        {thumbnailUrl && (
          <img
            src={thumbnailUrl}
            alt={title}
            className="aspect-[16/9] w-full shrink-0 snap-center object-cover"
          />
        )}
      </div>
      {count > 1 && (
        <>
          <button
            type="button"
            aria-label="Media sebelumnya"
            disabled={active === 0}
            onClick={() => goTo(active - 1)}
            className="absolute left-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-black/60 text-xl text-white disabled:invisible"
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="Media berikutnya"
            disabled={active === count - 1}
            onClick={() => goTo(active + 1)}
            className="absolute right-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-black/60 text-xl text-white disabled:invisible"
          >
            ›
          </button>
          <div className="absolute left-1/2 top-2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/60 px-1.5 py-0.5">
            {Array.from({ length: count }, (_, index) => (
              <button
                key={index}
                type="button"
                aria-label={index === 0 ? 'Tampilkan video promosi' : 'Tampilkan gambar kursus'}
                aria-pressed={active === index}
                onClick={() => goTo(index)}
                className="grid size-2 place-items-center"
              >
                <span
                  className={cn(
                    'h-[3px] w-[3px] rounded-full',
                    active === index ? 'bg-white' : 'bg-white/40',
                  )}
                />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-[var(--fg-soft)]">{label}</dt>
      <dd className="text-right font-semibold">{value}</dd>
    </div>
  );
}

function Stars({ value, size = 'sm' }: { value: number; size?: 'sm' | 'lg' }) {
  return (
    <span
      className={cn('tracking-[0.2em] text-amber-500', size === 'lg' && 'text-xl')}
      aria-label={`Rating ${value} dari 5`}
    >
      {'★'.repeat(Math.round(value)) || '☆'}
      <span className="text-[var(--line-strong)]">{'★'.repeat(5 - Math.round(value))}</span>
    </span>
  );
}

function CourseReviews({ courseId, enrolled }: { courseId: string; enrolled: boolean }) {
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');

  const list = useQuery({ queryKey: ['reviews', courseId], queryFn: () => listReviews(courseId) });

  const upsert = useMutation({
    mutationFn: () => createReview(courseId, rating, text.trim() || undefined),
    onSuccess: () => {
      toast.success('Ulasan tersimpan, terima kasih!');
      setRating(0);
      setText('');
      qc.invalidateQueries({ queryKey: ['reviews', courseId] });
      qc.invalidateQueries({ queryKey: ['course'] });
    },
    onError: (e) => toast.error(errText(e)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteReview(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reviews', courseId] });
      qc.invalidateQueries({ queryKey: ['course'] });
    },
  });

  const myReview = user ? list.data?.items.find((r) => r.userId === user.id) : undefined;
  const canReview = enrolled && Boolean(user);

  return (
    <Panel className="p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-extrabold">Ulasan & Rating</h2>
        {(list.data?.total ?? 0) > 0 && (
          <span className="flex items-center gap-2 text-sm">
            <Stars value={detailAvg(list.data?.items ?? [])} size="lg" />
            <b>{detailAvg(list.data?.items ?? []).toFixed(1)}</b>
            <span className="text-[var(--fg-soft)]">· {list.data?.total} ulasan</span>
          </span>
        )}
      </div>

      {canReview && (
        <div className="mb-6 rounded-[12px] border border-dashed border-[var(--line-strong)] p-4">
          <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
            {myReview ? 'Perbarui ulasan Anda' : 'Tulis ulasan Anda'}
          </p>
          <div className="mb-2 flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                onClick={() => setRating(n)}
                aria-label={`Beri ${n} bintang`}
                className={cn(
                  'text-2xl transition',
                  n <= rating ? 'text-amber-500' : 'text-[var(--line-strong)] hover:text-amber-300',
                )}
              >
                ★
              </button>
            ))}
          </div>
          <textarea
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={myReview?.review ? '' : 'Bagaimana pengalaman belajar Anda? (opsional)'}
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--card)] p-3 text-sm outline-none focus:border-[var(--accent)]"
          />
          <div className="mt-2 flex items-center gap-3">
            <Button
              onClick={() => upsert.mutate()}
              disabled={upsert.isPending || rating === 0}
              className="text-xs"
            >
              {upsert.isPending ? 'Menyimpan…' : myReview ? 'Perbarui Ulasan' : 'Kirim Ulasan'}
            </Button>
          </div>
        </div>
      )}
      {!canReview && (
        <p className="mb-4 font-mono text-[11px] tracking-widest text-[var(--fg-soft)]">
          {user
            ? 'ULASAN KHUSUS PESERTA YANG SUDAH MENDAFTAR'
            : 'MASUK DAN DAFTAR UNTUK MENULIS ULASAN'}
        </p>
      )}

      {list.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg bg-[var(--bg-soft)]" />
          ))}
        </div>
      ) : (list.data?.items.length ?? 0) === 0 ? (
        <p className="text-sm text-[var(--fg-soft)]">Belum ada ulasan untuk kursus ini.</p>
      ) : (
        <ul className="space-y-4">
          {list.data?.items.map((r) => (
            <li key={r.id} className="rounded-lg border border-[var(--line)] p-4">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--chip)] font-mono text-xs font-bold text-[var(--accent)]">
                  {r.authorName.slice(0, 1).toUpperCase()}
                </span>
                <p className="min-w-0 flex-1 truncate text-sm font-bold">{r.authorName}</p>
                <Stars value={r.rating} />
                {user?.id === r.userId && (
                  <button
                    onClick={() => remove.mutate(r.id)}
                    disabled={remove.isPending}
                    className="shrink-0 font-mono text-[10px] text-[var(--stamp)] underline"
                  >
                    hapus
                  </button>
                )}
              </div>
              {r.review && (
                <p className="mt-2 text-sm leading-relaxed text-[var(--fg-soft)]">{r.review}</p>
              )}
              {r.mentorReply && (
                <div className="mt-3 rounded-lg border border-[var(--line)] bg-[var(--bg-soft)]/60 px-3 py-2">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
                    Balasan Instructor
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-[var(--fg-soft)]">
                    {r.mentorReply}
                  </p>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function detailAvg(items: ReviewDto[]): number {
  if (items.length === 0) return 0;
  return items.reduce((a, r) => a + r.rating, 0) / items.length;
}

function CurriculumRow({
  index,
  title,
  lectures,
  subsections,
  enrolled,
  courseId,
  onPreview,
}: {
  index: number;
  title: string;
  lectures: CourseDetailLecture[];
  subsections: CourseDetailSubSection[];
  enrolled: boolean;
  courseId: string;
  onPreview: (lecture: { id: string; title: string }) => void;
}) {
  const [open, setOpen] = useState(index === 1);
  const navigate = useNavigate();
  const all = [...subsections.flatMap((s) => s.lectures), ...lectures];
  const total = all.reduce((a, l) => a + l.durationSec, 0);
  const subOffsets = subsections.map((_s, i) =>
    subsections.slice(0, i).reduce((a, s2) => a + s2.lectures.length, 0),
  );
  const directOffset = subsections.reduce((a, s) => a + s.lectures.length, 0);
  const row = (l: CourseDetailLecture, li: number) => {
    const clickable = enrolled || (l.isPreview && !enrolled);
    return (
      <li
        key={l.id}
        className={cn(
          'flex flex-wrap items-center gap-2 px-4 py-3 text-sm sm:flex-nowrap sm:gap-3',
          clickable && 'cursor-pointer hover:bg-[var(--bg-soft)]',
        )}
        onClick={
          enrolled
            ? () => navigate(`/belajar/${courseId}?lectureId=${l.id}`)
            : l.isPreview
              ? () => onPreview({ id: l.id, title: l.title })
              : undefined
        }
      >
        <span className="w-16 shrink-0 font-mono text-[10px] text-[var(--fg-soft)]">
          T01·L{String(li + 1).padStart(2, '0')}
        </span>
        <span className="order-first w-full min-w-0 break-words font-medium sm:order-none sm:w-auto sm:flex-1">
          {l.title}
        </span>
        {l.isPreview && !enrolled && <Chip tone="brand">▶ PRATINJAU</Chip>}
        <Chip tone={l.type === 'quiz' ? 'violet' : 'gray'}>
          {l.type === 'quiz'
            ? 'KUIS'
            : l.type === 'file'
              ? 'PDF'
              : l.type === 'video'
                ? 'VIDEO'
                : 'ARTIKEL'}
        </Chip>
      </li>
    );
  };
  return (
    <div className="overflow-hidden rounded-[12px] border border-[var(--line)]">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full flex-wrap items-center gap-2 px-4 py-3.5 text-left bg-[var(--bg-soft)]/60 sm:flex-nowrap sm:gap-3"
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[var(--chip)] font-mono text-xs font-bold text-[var(--accent)]">
          S{index}
        </span>
        <span className="min-w-0 flex-1 break-words font-bold">{title}</span>
        <span className="order-last w-full font-mono text-[11px] text-[var(--fg-soft)] sm:order-none sm:w-auto">
          {all.length} materi{total ? ` · ${Math.round(total / 60)}m` : ''}
        </span>
        <span className={cn('text-[var(--accent)] transition', open && 'rotate-180')}>▾</span>
      </button>
      {open && (
        <div className="divide-y divide-[var(--line)]">
          {subsections.map((sub, si) => (
            <div key={sub.id}>
              <p className="flex items-center gap-2 bg-[var(--bg-soft)]/40 px-4 py-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                <span aria-hidden>↳</span> {sub.title}
              </p>
              <ul className="divide-y divide-[var(--line)]">
                {sub.lectures.map((l, li) => row(l, subOffsets[si] + li))}
              </ul>
            </div>
          ))}
          {lectures.length > 0 && (
            <div>
              {subsections.length > 0 && (
                <p className="flex items-center gap-2 bg-[var(--bg-soft)]/40 px-4 py-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                  <span aria-hidden>↳</span> Materi langsung
                </p>
              )}
              <ul className="divide-y divide-[var(--line)]">
                {lectures.map((l, li) => row(l, directOffset + li))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Deskripsi kursus: bungkus kata panjang, batasi tinggi, dan sediakan "baca selengkapnya". */
function ExpandableDescription({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  if (!text.trim()) {
    return <p className="text-sm text-[var(--fg-soft)]">Belum ada deskripsi.</p>;
  }
  const long = text.length > 450 || text.split('\n').length > 6;
  return (
    <div>
      <p
        className={cn(
          'whitespace-pre-line break-words [overflow-wrap:anywhere] leading-relaxed text-[var(--fg-soft)]',
          !expanded && long && 'line-clamp-6',
        )}
      >
        {text}
      </p>
      {long && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-2 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--accent)] transition hover:brightness-90"
        >
          {expanded ? 'Sembunyikan' : 'Baca selengkapnya'}
        </button>
      )}
    </div>
  );
}

function PreviewModal({
  slug,
  preview,
  onClose,
}: {
  slug: string;
  preview: { lectureId: string; title: string };
  onClose: () => void;
}) {
  const q = useQuery({
    queryKey: ['lecture-preview', slug, preview.lectureId],
    queryFn: () => lecturePreview(slug, preview.lectureId),
    retry: false,
  });
  /**
   * Pratinjau materi file selalu inline (previewUrl). Saat unduh dinonaktifkan,
   * fragmen `#toolbar=0` menyembunyikan toolbar viewer PDF bawaan browser
   * (tombol unduh/cetak) di Chromium sehingga pengunjung hanya bisa melihat.
   */
  const fileUrl = q.data?.type === 'file' ? (q.data.previewUrl ?? q.data.downloadUrl) : undefined;
  const fileSrc = fileUrl
    ? `${fileUrl}${q.data?.materialDownloadable ? '' : '#toolbar=0&navpanes=0&scrollbar=1'}`
    : undefined;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau ${preview.title}`}
    >
      <div
        className="w-full max-w-3xl overflow-hidden rounded-[12px] bg-[var(--card)] shadow-[var(--shadow-lift)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
          <p className="truncate text-sm font-bold">
            <Chip tone="brand" className="mr-2">
              PRATINJAU
            </Chip>
            {preview.title}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau"
            className="font-mono text-xs text-[var(--fg-soft)] underline"
          >
            tutup ✕
          </button>
        </div>
        {q.isLoading ? (
          <div className="aspect-video w-full animate-pulse bg-black" />
        ) : q.data?.type === 'video' && q.data.videoUrl ? (
          <video
            key={q.data.id}
            src={q.data.videoUrl}
            controls
            autoPlay
            className="aspect-video w-full bg-black"
          />
        ) : q.data?.type === 'article' ? (
          <div className="max-h-[70vh] overflow-y-auto px-6 py-6">
            <div
              className="article-html"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(q.data.body) ?? '' }}
            />
          </div>
        ) : q.data?.type === 'file' && fileSrc ? (
          <div className="px-6 py-4">
            {q.data.materialDownloadable && q.data.downloadUrl ? (
              <div className="mb-3 flex items-center justify-between gap-3">
                <p className="truncate text-sm font-bold">{q.data.materialName || 'Materi'}</p>
                <a href={q.data.downloadUrl} target="_blank" rel="noreferrer">
                  <Button size="sm" className="text-xs">
                    ⬇ Unduh Materi
                  </Button>
                </a>
              </div>
            ) : (
              <p className="mb-3 text-center text-sm font-bold">
                {q.data.materialName || 'Materi'}
              </p>
            )}
            <iframe
              src={fileSrc}
              title={q.data.materialName || 'Pratinjau materi'}
              onContextMenu={q.data.materialDownloadable ? undefined : (e) => e.preventDefault()}
              className="h-[60vh] w-full rounded-lg border border-[var(--line)] bg-white"
            />
          </div>
        ) : (
          <div className="aspect-video w-full place-content-center bg-black text-center text-sm text-white/70">
            Pratinjau tidak tersedia.
          </div>
        )}
      </div>
    </div>
  );
}

function errText(e: unknown): string {
  const ax = e as { response?: { data?: { message?: string } } };
  return ax.response?.data?.message ?? String(e);
}
