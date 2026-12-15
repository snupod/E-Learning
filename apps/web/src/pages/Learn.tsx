import { LessonYoutube } from '../components/LessonYoutube.js';
import { VideoWatch } from '../lib/video-watch.js';
import { sanitizeHtml } from '../lib/sanitize.js';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  FileText,
  HelpCircle,
  Lock,
  Maximize2,
  MessagesSquare,
  Minimize2,
  MoreVertical,
  Paperclip,
  Pause,
  Play,
  StickyNote,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  courseDetail,
  learningCourse,
  myEnrollments,
  learningLecture,
  attemptQuiz,
  markComplete,
  getProgress,
  savePosition,
  mentorCourseDetail,
  listStudentAssignments,
  submitAssignment,
  presignUpload,
  getMediaPlaybackUrl,
  type MySubmissionDto,
  type StudentAssignmentDto,
  type CourseDetailLecture,
  type CourseDetailResponse,
  type CourseDetailSection,
  type MentorCourseDetail,
} from '../lib/api.js';
import { Header } from '../components/Header.js';
import { ChartCard } from '../components/ui/ChartCard.js';
import { Stamp } from '../components/ui/Stamp.js';
import { Button, Input, Textarea } from '../components/ui/inputs.js';
import { IssueButton } from './Belajar.js';
import { useAuthStore } from '../lib/auth-store.js';
import { cn, errMsg, formatDuration } from '../lib/utils.js';
import {
  createDiscussion,
  deleteDiscussion,
  deleteDiscussionReply,
  getMyNote,
  listDiscussions,
  replyDiscussion,
  saveMyNote,
  type DiscussionReplyDto,
  type DiscussionThreadDto,
} from '../lib/api.js';
import type { QuizAttemptResult } from '../lib/types.js';
import { Alert, AlertDescription } from '../components/ui/alert.js';
import { toast } from '../lib/toast.js';

/** Unduh materi via Blob URL — atribut `download` diabaikan browser untuk URL
 * lintas-origin (presigned object storage ≠ origin web), sehingga tanpa Blob
 * nama file menjadi key UUID, bukan judul materi. */
async function downloadMaterial(url: string, name: string): Promise<void> {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 30_000);
  } catch {
    // Cadangan: buka URL presigned di tab baru agar unduhan tetap bisa dilanjutkan.
    window.open(url, '_blank', 'noopener');
  }
}

interface FlatLecture {
  id: string;
  title: string;
  type: 'video' | 'article' | 'quiz' | 'file' | 'discussion';
  durationSec: number;
  sectionTitle: string;
  sectionId: string;
  subSectionId?: string;
  index: number;
  isLastInSubSection: boolean;
  isLastInSection: boolean;
  isLastInCourse: boolean;
}

/** Ubah tautan YouTube (watch / youtu.be / embed / shorts) menjadi URL embed, atau null jika bukan YouTube. */
function toYoutubeEmbedUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    let id = '';
    if (host === 'youtu.be') {
      id = u.pathname.split('/').filter(Boolean)[0] ?? '';
    } else if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      if (u.pathname.startsWith('/embed/')) {
        id = u.pathname.split('/')[2] ?? '';
      } else if (u.pathname.startsWith('/shorts/')) {
        id = u.pathname.split('/')[2] ?? '';
      } else {
        id = u.searchParams.get('v') ?? '';
      }
    }
    return /^[\w-]{6,}$/.test(id) ? `https://www.youtube.com/embed/${id}` : null;
  } catch {
    return null;
  }
}

function isAssignmentDone(a: StudentAssignmentDto): boolean {
  const sub = a.mySubmission;
  if (!sub || sub.status !== 'graded') return false;
  if (a.type !== 'mcq') return true;
  const passed = Boolean(sub.passed ?? (sub.score ?? 0) >= (a.passScore ?? 70));
  if (passed) return true;
  const maxAttempts = a.maxAttempts ?? 3;
  const attemptsUsed = sub.attemptsUsed ?? 1;
  const attemptsLeft =
    typeof sub.attemptsLeft === 'number'
      ? sub.attemptsLeft
      : Math.max(0, maxAttempts - attemptsUsed);
  return attemptsLeft <= 0 || (maxAttempts > 0 && attemptsUsed >= maxAttempts);
}

export function Learn() {
  const { courseId } = useParams<{ courseId: string }>();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playerWrapRef = useRef<HTMLDivElement | null>(null);
  const lastSavedSecRef = useRef(-1);

  const videoWatchRef = useRef(new VideoWatch());
  const videoSaveQueue = useRef<Promise<unknown>>(Promise.resolve());
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [videoTimeSec, setVideoTimeSec] = useState(0);
  const [videoDurationSec, setVideoDurationSec] = useState(0);
  const [showSubtitle, setShowSubtitle] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<'curriculum' | 'notes'>('curriculum');
  const [progressPopoverOpen, setProgressPopoverOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});

  const [noteDraft, setNoteDraft] = useState('');
  const [noteDirty, setNoteDirty] = useState(false);

  const [activeAssignmentId, setActiveAssignmentId] = useState<string | null>(null);
  const isPreview = params.get('preview') === '1';
  const user = useAuthStore((s) => s.user);

  const enrolledList = useQuery({
    queryKey: ['my-enrollments'],
    queryFn: () => myEnrollments(1, 50),
    enabled: Boolean(user),
  });
  const myRow = enrolledList.data?.items.find((r) => r.course.id === courseId);

  const previewDetail = useQuery({
    queryKey: ['mentor-course-preview', courseId],
    enabled: Boolean(
      courseId &&
      (isPreview ||
        (!enrolledList.isLoading && !myRow) ||
        user?.role === 'mentor' ||
        user?.role === 'admin'),
    ),
    queryFn: () => mentorCourseDetail(courseId!),
    retry: false,
  });

  const slug = myRow?.course.slug ?? previewDetail.data?.course.slug;
  const isPreviewMode = Boolean(
    ((user?.role === 'admin' || user?.role === 'mentor') && isPreview) ||
    (!myRow && (isPreview || previewDetail.data)),
  );

  const buildPreviewCourseDetail = (p: MentorCourseDetail): CourseDetailResponse => ({
    course: {
      id: p.course.id,
      title: p.course.title,
      slug: p.course.slug,
      summary: p.course.summary ?? '',
      price: p.course.price,
      currency: 'IDR',
      status: p.course.status,
      difficulty: (p.course.difficulty as 'beginner' | 'intermediate' | 'advanced') ?? 'beginner',
      language: (p.course.language as 'id' | 'en') ?? 'id',
      studentsCount: p.course.studentsCount ?? 0,
      isFree: p.course.isFree ?? p.course.price === 0,
      mentorName: p.course.mentorName,
      categoryName: p.course.categoryName ?? '-',
      hasThumbnail: Boolean(p.course.thumbnailUrl || p.course.thumbnailKey),
      thumbnailUrl: p.course.thumbnailUrl,
      featured: p.course.featured,
      createdAt: (p.course as { createdAt?: string }).createdAt ?? new Date().toISOString(),
      description: p.course.description,
      learnings: p.course.learnings ?? [],
      requirements: p.course.requirements ?? [],
      mentor: { id: '', name: p.course.mentorName, bio: '' },
      category: p.course.categoryName ? { id: '', name: p.course.categoryName, slug: '' } : null,
      thumbnailKey: p.course.thumbnailKey,
    },
    curriculum: p.curriculum as unknown as CourseDetailSection[],
  });

  const detail = useQuery({
    queryKey: [
      'course-curriculum',
      courseId,
      isPreview || isPreviewMode ? 'preview' : 'student',
      previewDetail.dataUpdatedAt,
    ],
    enabled: Boolean(courseId),
    queryFn: async () => {
      if ((isPreview || isPreviewMode) && previewDetail.data) {
        return buildPreviewCourseDetail(previewDetail.data);
      }
      try {
        return await learningCourse(courseId!);
      } catch (err) {
        if (slug) {
          try {
            return await courseDetail(slug);
          } catch {
            /* ignore */
          }
        }
        if (previewDetail.data) return buildPreviewCourseDetail(previewDetail.data);
        if (user?.role === 'mentor' || user?.role === 'admin') {
          const m = await mentorCourseDetail(courseId!);
          return buildPreviewCourseDetail(m);
        }
        throw err;
      }
    },
  });

  const progress = useQuery({
    queryKey: ['progress', courseId],
    enabled: Boolean(courseId) && !isPreviewMode,
    queryFn: () => getProgress(courseId!),
  });

  const flat = useMemo<FlatLecture[]>(() => {
    const rows: Array<
      Omit<FlatLecture, 'index' | 'isLastInSubSection' | 'isLastInSection' | 'isLastInCourse'> & {
        _lastInSub: boolean;
        _lastInSec: boolean;
      }
    > = [];
    detail.data?.curriculum.forEach((sec) => {
      const sectionLectureCount =
        sec.subsections.reduce((a, sub) => a + sub.lectures.length, 0) + sec.lectures.length;
      let sectionSeen = 0;
      sec.subsections.forEach((sub) => {
        sub.lectures.forEach((l, li) => {
          sectionSeen += 1;
          rows.push({
            id: l.id,
            title: l.title,
            type: l.type,
            durationSec: l.durationSec,
            sectionTitle: `${sec.title} › ${sub.title}`,
            sectionId: sec.id,
            subSectionId: sub.id,
            _lastInSub: li === sub.lectures.length - 1,
            _lastInSec: sectionSeen === sectionLectureCount,
          });
        });
      });
      sec.lectures.forEach((l) => {
        sectionSeen += 1;
        rows.push({
          id: l.id,
          title: l.title,
          type: l.type,
          durationSec: l.durationSec,
          sectionTitle: sec.title,
          sectionId: sec.id,
          subSectionId: undefined,
          _lastInSub: true,
          _lastInSec: sectionSeen === sectionLectureCount,
        });
      });
    });
    return rows.map((r, index) => {
      const { _lastInSub, _lastInSec, ...rest } = r;
      return {
        ...rest,
        index,
        isLastInSubSection: Boolean(_lastInSub),
        isLastInSection: Boolean(_lastInSec),
        isLastInCourse: index === rows.length - 1,
      } satisfies FlatLecture;
    });
  }, [detail.data]);

  const firstLectureId = flat[0]?.id ?? '';
  const lastLectureId = myRow?.enrollment.lastLectureId;
  const activeId =
    params.get('lectureId') ||
    (!isPreviewMode && !myRow?.enrollment.completedAt ? lastLectureId : '') ||
    firstLectureId ||
    '';
  const activeLecture = flat.find((l) => l.id === activeId);

  /** Catatan pribadi siswa per materi (tab Catatan). */
  const noteQ = useQuery({
    queryKey: ['my-note', courseId, activeId],
    queryFn: () => getMyNote(courseId!, activeId!),
    enabled: Boolean(courseId && activeId) && !isPreviewMode,
  });
  const saveNote = useMutation({
    mutationFn: () => saveMyNote(courseId!, activeId!, noteDraft),
    onSuccess: () => {
      setNoteDirty(false);
      qc.invalidateQueries({ queryKey: ['my-note', courseId, activeId] });
      toast.success('Catatan tersimpan.');
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  // Muat catatan pribadi saat berpindah materi (draft direset agar tidak tertukar).
  useEffect(() => {
    setNoteDraft(noteQ.data?.body ?? '');
    setNoteDirty(false);
  }, [noteQ.data, activeId]);

  /** Tugas yang dipasang mentor ke bab/unit — tampil di sidebar & bisa dikumpulkan siswa.
   *  Endpoint mengizinkan peserta enroll, mentor pemilik, dan admin — jadi tetap diambil
   *  saat mode pratinjau (read-only) agar mentor bisa memverifikasi penempatan tugas. */
  const assignmentsQ = useQuery({
    queryKey: ['student-assignments', courseId, isPreviewMode ? 'preview' : 'student'],
    queryFn: () => listStudentAssignments(courseId!),
    enabled: Boolean(courseId),
    retry: false,
  });
  const studentAssignments = useMemo(
    () => (assignmentsQ.data ?? []).filter((a) => Boolean(a.subSectionId || a.sectionId)),
    [assignmentsQ.data],
  );
  const activeAssignment = useMemo(
    () => studentAssignments.find((a) => a.id === activeAssignmentId) ?? null,
    [studentAssignments, activeAssignmentId],
  );

  const lecture = useQuery({
    queryKey: ['lecture', courseId, activeId, isPreviewMode ? 'preview' : 'learn'],
    enabled: Boolean(courseId && activeId) && !activeId.startsWith('tugas:'),
    queryFn: () => learningLecture(courseId!, activeId!),
  });

  const mark = useMutation({
    mutationFn: () => markComplete(courseId!, activeId!),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['progress', courseId] });
      qc.invalidateQueries({ queryKey: ['my-enrollments'] });
    },
  });

  const completedIds = useMemo(
    () => new Set(isPreviewMode ? [] : (progress.data?.lectureIds ?? [])),
    [progress.data, isPreviewMode],
  );
  const apiPercent = isPreviewMode
    ? 0
    : (progress.data?.percent ?? myRow?.enrollment.progressPercent ?? 0);
  const isDone = !isPreviewMode && completedIds.has(activeId);

  /**
   * Pratinjau materi file selalu memakai URL inline (previewUrl). Saat unduh
   * dinonaktifkan, fragmen `#toolbar=0` menyembunyikan toolbar viewer PDF
   * bawaan browser (tombol unduh/cetak) di Chromium sehingga siswa benar-benar
   * hanya bisa melihat pratinjau.
   */
  const filePreviewUrl = lecture.data?.previewUrl ?? lecture.data?.downloadUrl;
  const filePreviewSrc = filePreviewUrl ? `${filePreviewUrl}#toolbar=0&navpanes=0&scrollbar=1` : undefined;

  useEffect(() => {
    videoWatchRef.current = new VideoWatch();
    lastSavedSecRef.current = -1;
    setIsPlaying(false);
    setVideoTimeSec(0);
    setVideoDurationSec(lecture.data?.durationSec ?? 0);
  }, [activeId, lecture.data?.id, lecture.data?.durationSec]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const recordVideo = (position: number, duration: number, finished = false) => {
    setVideoTimeSec(position);
    setVideoDurationSec(duration);
    if (isPreviewMode) return;
    const sec = finished ? Math.ceil(position) : Math.floor(position);
    if (
      !finished &&
      ((sec === 0 && lastSavedSecRef.current === 0) ||
        (sec !== 0 && sec - lastSavedSecRef.current < 10))
    )
      return;
    lastSavedSecRef.current = sec;
    const id = activeId;
    const course = courseId!;
    videoSaveQueue.current = videoSaveQueue.current
      .catch(() => undefined)
      .then(async () => {
        await savePosition(course, id, sec, { durationSec: duration, finished });
        if (finished) {
          await markComplete(course, id);
          void qc.invalidateQueries({ queryKey: ['progress', course] });
          void qc.invalidateQueries({ queryKey: ['my-enrollments'] });
        }
      })
      .catch((e) => toast.error(errMsg(e)));
  };

  const toggleVideoPlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      if (v.ended) {
        videoWatchRef.current = new VideoWatch();
        lastSavedSecRef.current = -1;
        v.currentTime = 0;
        recordVideo(0, v.duration);
      }
      void v.play().catch(() => undefined);
    } else {
      v.pause();
    }
  };

  const toggleMute = () => {
    const v = videoRef.current;
    if (v) v.muted = !v.muted;
    setIsMuted((m) => !m);
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void playerWrapRef.current?.requestFullscreen?.().catch(() => undefined);
    } else {
      void document.exitFullscreen?.().catch(() => undefined);
    }
  };

  /** Urutan navigasi lengkap mengikuti sidebar: materi + tugas per unit.
   *  Materi terakhir unit bisa lanjut ke tugas unit (mis. setelah materi diskusi). */
  type NavEntry =
    | { kind: 'lecture'; id: string; title: string }
    | { kind: 'assignment'; id: string; title: string; assignment: StudentAssignmentDto };
  const navSequence = useMemo<NavEntry[]>(() => {
    const entries: NavEntry[] = [];
    const curriculum = detail.data?.curriculum ?? [];
    curriculum.forEach((sec) => {
      sec.subsections.forEach((sub) => {
        sub.lectures.forEach((l) => entries.push({ kind: 'lecture', id: l.id, title: l.title }));
        studentAssignments
          .filter((a) => a.subSectionId === sub.id)
          .forEach((a) =>
            entries.push({ kind: 'assignment', id: a.id, title: a.title, assignment: a }),
          );
      });
      sec.lectures.forEach((l) => entries.push({ kind: 'lecture', id: l.id, title: l.title }));
      studentAssignments
        .filter((a) => !a.subSectionId && a.sectionId === sec.id)
        .forEach((a) =>
          entries.push({ kind: 'assignment', id: a.id, title: a.title, assignment: a }),
        );
    });
    return entries;
  }, [detail.data, studentAssignments]);

  const navIndex = activeAssignmentId
    ? navSequence.findIndex((e) => e.kind === 'assignment' && e.id === activeAssignmentId)
    : navSequence.findIndex((e) => e.kind === 'lecture' && e.id === activeId);
  const navPrev = navIndex > 0 ? navSequence[navIndex - 1] : undefined;
  const navNext =
    navIndex >= 0 && navIndex < navSequence.length - 1 ? navSequence[navIndex + 1] : undefined;
  const openNavEntry = (e: NavEntry) => {
    if (e.kind === 'lecture') goto(e.id);
    else openAssignment(e.assignment);
  };
  const goto = (id: string) => {
    setActiveAssignmentId(null);
    const nextParams = new URLSearchParams(params);
    nextParams.set('lectureId', id);
    setParams(nextParams);
  };

  const openAssignment = (assignment: StudentAssignmentDto) => {
    setActiveAssignmentId(assignment.id);
  };

  /**
   * Gating berurutan lintas materi & tugas (urutan = sidebar): item terkunci
   * selama ada item sebelumnya yang belum selesai. Materi selesai = ditandai
   * selesai; tugas selesai = sudah ada pengumpulan. Item pertama yang belum
   * selesai tetap bisa dibuka; yang sudah selesai bebas ditinjau ulang.
   * Pratinjau bebas menavigasi seluruh materi tanpa syarat progres.
   */
  const lockedIds = useMemo(() => {
    const locked = new Set<string>();
    if (isPreviewMode) return locked;
    let blocked = false;
    for (const e of navSequence) {
      if (blocked) locked.add(e.id);
      const done =
        e.kind === 'lecture' ? completedIds.has(e.id) : isAssignmentDone(e.assignment);
      if (!done) blocked = true;
    }
    return locked;
  }, [navSequence, completedIds, isPreviewMode]);

  const toggleSection = (secId: string) => {
    setOpenSections((prevMap) => ({ ...prevMap, [secId]: !(prevMap[secId] ?? true) }));
  };

  if (!isPreviewMode && (enrolledList.isLoading || detail.isLoading)) {
    return (
      <div className="min-h-screen">
        <Header />
        <div className="mx-auto max-w-6xl px-4 py-16">
          <div className="h-48 animate-pulse rounded bg-[var(--bg-soft)]" />
        </div>
      </div>
    );
  }
  if (isPreviewMode && (previewDetail.isLoading || detail.isLoading)) {
    return (
      <div className="min-h-screen">
        <Header />
        <div className="mx-auto max-w-6xl px-4 py-16">
          <div className="h-48 animate-pulse rounded bg-[var(--bg-soft)]" />
        </div>
      </div>
    );
  }

  if (!isPreviewMode && !myRow) {
    if (previewDetail.isLoading || enrolledList.isFetching) {
      return (
        <div className="min-h-screen">
          <Header />
          <div className="mx-auto max-w-6xl px-4 py-16">
            <div className="h-48 animate-pulse rounded bg-[var(--bg-soft)]" />
          </div>
        </div>
      );
    }
    return (
      <div className="min-h-screen">
        <Header />
        <div className="mx-auto max-w-4xl px-4 py-24 text-center">
          <p className="font-mono text-sm text-[var(--fg-soft)]">
            Kursus tidak ada dalam daftar belajar Anda.
          </p>
          <Link to="/belajar" className="mt-4 inline-block text-sm text-[var(--accent)] underline">
            Kembali ke lembar belajar
          </Link>
        </div>
      </div>
    );
  }

  if (isPreviewMode && previewDetail.isError) {
    return (
      <div className="min-h-screen">
        <Header />
        <div className="mx-auto max-w-4xl px-4 py-24 text-center">
          <p className="font-mono text-sm text-[var(--fg-soft)]">
            Pratinjau tidak tersedia. Hanya mentor pemilik atau admin yang dapat membuka
            pratinjau kursus ini.
          </p>
          <Link to="/mentor" className="mt-4 inline-block text-sm text-[var(--accent)] underline">
            Kembali ke panel
          </Link>
        </div>
      </div>
    );
  }

  if (!isPreviewMode && detail.isError && !detail.data) {
    return (
      <div className="min-h-screen">
        <Header />
        <div className="mx-auto max-w-4xl px-4 py-24 text-center">
          <p className="font-mono text-sm text-[var(--fg-soft)]">
            Gagal memuat materi kursus. Silakan coba beberapa saat lagi.
          </p>
          <Link to="/belajar" className="mt-4 inline-block text-sm text-[var(--accent)] underline">
            Kembali ke lembar belajar
          </Link>
        </div>
      </div>
    );
  }

  const courseTitle =
    myRow?.course.title ?? detail.data?.course.title ?? previewDetail.data?.course.title ?? 'Kursus';
  const gradedAssignmentsCount = studentAssignments.filter(isAssignmentDone).length;
  const totalItemsCount = flat.length + studentAssignments.length;
  const completedCount = flat.filter((l) => completedIds.has(l.id)).length + gradedAssignmentsCount;
  const percent = isPreviewMode
    ? 0
    : studentAssignments.length > 0 && totalItemsCount > 0
      ? Math.min(apiPercent, Math.floor((completedCount / totalItemsCount) * 100))
      : apiPercent;

  const renderCurriculumAccordion = () => {
    const curriculumList = detail.data?.curriculum ?? [];
    return (
      <div className="divide-y divide-[var(--line)]">
        {curriculumList.map((sec, si) => {
          const secDirectAssignments = studentAssignments.filter(
            (a) => !a.subSectionId && a.sectionId === sec.id,
          );
          const secAllAssignments = [
            ...sec.subsections.flatMap((sub) =>
              studentAssignments.filter((a) => a.subSectionId === sub.id),
            ),
            ...secDirectAssignments,
          ];
          const secLectures = [...sec.subsections.flatMap((sub) => sub.lectures), ...sec.lectures];
          const secDone =
            secLectures.filter((l) => completedIds.has(l.id)).length +
            secAllAssignments.filter(isAssignmentDone).length;
          const secTotal = secLectures.length + secAllAssignments.length;
          const secDuration = secLectures.reduce((a, l) => a + (l.durationSec || 0), 0);
          const isOpen = openSections[sec.id] ?? true;
          return (
            <div key={sec.id}>
              <button
                type="button"
                onClick={() => toggleSection(sec.id)}
                aria-expanded={isOpen}
                className="flex w-full items-start justify-between gap-3 border-b border-[var(--line)] bg-[var(--bg-soft)]/70 px-4 py-3 text-left transition hover:bg-[var(--bg-soft)]"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-bold leading-snug text-[var(--fg)]">
                    Bagian {si + 1}: {sec.title}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[var(--fg-soft)]">
                    {secDone} / {secTotal} |{' '}
                    {secDuration > 0 ? formatDuration(secDuration) : 'Evaluasi'}
                  </p>
                </div>
                <ChevronDown
                  className={cn(
                    'mt-0.5 h-4 w-4 shrink-0 text-[var(--fg-soft)] transition-transform duration-200',
                    isOpen && 'rotate-180',
                  )}
                />
              </button>
              {isOpen && (
                <div>
                  {sec.subsections.map((sub, bi) => {
                    const offset = sec.subsections
                      .slice(0, bi)
                      .reduce((a, s2) => a + s2.lectures.length, 0);
                    const isSubOpen = openSections[sub.id] ?? true;
                    return (
                      <div key={sub.id}>
                        <button
                          type="button"
                          onClick={() => toggleSection(sub.id)}
                          aria-expanded={isSubOpen}
                          className="flex w-full items-center justify-between gap-2 border-b border-[var(--line)]/60 bg-[var(--bg-soft)]/35 px-4 py-1.5 text-left font-mono text-[11px] font-semibold text-[var(--fg-soft)] transition hover:bg-[var(--bg-soft)]/60 hover:text-[var(--fg)]"
                        >
                          <span className="truncate">
                            {si + 1}.{bi + 1} · {sub.title}
                          </span>
                          <ChevronDown
                            className={cn(
                              'h-3.5 w-3.5 shrink-0 transition-transform duration-200',
                              isSubOpen && 'rotate-180',
                            )}
                          />
                        </button>
                        {isSubOpen && (
                          <SidebarLectures
                            indexPrefix={`${si + 1}.`}
                            indexOffset={offset}
                            lectures={sub.lectures}
                            assignments={studentAssignments.filter(
                              (a) => a.subSectionId === sub.id,
                            )}
                            activeAssignmentId={activeAssignmentId}
                            onSelectAssignment={(a) => openAssignment(a)}
                            activeId={activeId}
                            completedIds={completedIds}
                            lockedIds={lockedIds}
                            goto={(id) => goto(id)}
                          />
                        )}
                      </div>
                    );
                  })}
                  {(sec.lectures.length > 0 || secDirectAssignments.length > 0) && (
                    <SidebarLectures
                      indexPrefix={`${si + 1}.`}
                      indexOffset={sec.subsections.reduce((a, s2) => a + s2.lectures.length, 0)}
                      lectures={sec.lectures}
                      assignments={secDirectAssignments}
                      activeAssignmentId={activeAssignmentId}
                      onSelectAssignment={(a) => openAssignment(a)}
                      activeId={activeId}
                      completedIds={completedIds}
                      lockedIds={lockedIds}
                      goto={(id) => goto(id)}
                    />
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const isVideoFile =
    lecture.data?.type === 'video' &&
    Boolean(lecture.data.videoUrl) &&
    !toYoutubeEmbedUrl(lecture.data.videoUrl ?? '');
  const progressRatio =
    videoDurationSec > 0 ? Math.min(100, Math.round((videoTimeSec / videoDurationSec) * 100)) : 0;

  const ringRadius = 12;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (percent / 100) * ringCirc;

  return (
    // overflow-x-clip (bukan hidden): hidden membuat ancestor jadi scroll container
    // yang mematikan position: sticky pada sidebar konten kursus.
    <div className="min-h-screen overflow-x-clip bg-[var(--bg)] text-[var(--fg)]">
      {/* Header Kursus (seragam dengan Header utama aplikasi) */}
      <header className="sticky top-0 z-40 h-16 border-b border-[var(--line)] bg-[var(--card)]/95 pt-[env(safe-area-inset-top)] backdrop-blur supports-[backdrop-filter]:bg-[var(--card)]/80">
        <div className="flex h-full items-center justify-between gap-2 px-4 sm:gap-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link to="/" className="flex shrink-0 items-center gap-2 sm:gap-2.5">
              <img
                src="/logo.png"
                alt="Arjuna Insight"
                className="h-9 w-9 rounded-xl object-contain sm:h-10 sm:w-10"
              />
              <span className="hidden text-base font-extrabold leading-tight tracking-tight text-[var(--fg)] sm:inline sm:text-xl">
                Arjuna <span className="grad-text">Insight</span>
              </span>
            </Link>
            <span aria-hidden className="hidden h-5 w-px bg-[var(--line)] sm:block" />
            {slug ? (
              <Link
                to={`/courses/${slug}`}
                className="truncate text-[14px] font-semibold text-[var(--fg)] hover:text-[var(--accent)]"
              >
                {courseTitle}
              </Link>
            ) : (
              <span className="truncate text-[14px] font-semibold text-[var(--fg)]">
                {courseTitle}
              </span>
            )}
            {isPreviewMode && (
              <span className="hidden shrink-0 rounded bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 sm:inline-block">
                Pratinjau
              </span>
            )}
          </div>

          <div className="relative flex shrink-0 items-center gap-2 sm:gap-3">
            {!isPreviewMode && (
              <div className="relative">
                <button
                  type="button"
                  aria-label="Kemajuan Anda"
                  onClick={() => setProgressPopoverOpen((v) => !v)}
                  aria-expanded={progressPopoverOpen}
                  className="inline-flex h-10 items-center gap-2 rounded-full px-2 text-xs font-semibold text-[var(--fg)] transition hover:bg-[var(--bg-soft)]"
                >
                  <span className="relative grid h-8 w-8 place-items-center">
                    <svg className="h-8 w-8 -rotate-90" viewBox="0 0 32 32" aria-hidden>
                      <circle
                        cx="16"
                        cy="16"
                        r={ringRadius}
                        stroke="var(--line-strong)"
                        strokeWidth="2.5"
                        fill="none"
                      />
                      <circle
                        cx="16"
                        cy="16"
                        r={ringRadius}
                        stroke="var(--accent)"
                        strokeWidth="2.5"
                        fill="none"
                        strokeDasharray={ringCirc}
                        strokeDashoffset={ringOffset}
                        strokeLinecap="round"
                      />
                    </svg>
                    <Trophy className="absolute h-3.5 w-3.5 text-[var(--accent)]" />
                  </span>
                  <span className="hidden sm:inline">Kemajuan Anda</span>
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--fg-soft)]" />
                </button>

                {progressPopoverOpen && (
                  <div className="absolute right-0 top-12 z-50 w-72 rounded-xl border border-[var(--line-strong)] bg-[var(--card)] p-4 text-[var(--fg)] shadow-[var(--shadow-lift)]">
                    <p className="text-sm font-bold">
                      {completedCount} dari {totalItemsCount} pelajaran selesai
                    </p>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-soft)]">
                      <div
                        className="h-full bg-[image:var(--grad)] transition-all"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                    <p className="mt-2 text-xs text-[var(--fg-soft)]">
                      {percent === 100
                        ? 'Selamat! Seluruh materi selesai dan sertifikat siap diambil.'
                        : 'Selesaikan semua pelajaran untuk mendapatkan sertifikat kelulusan.'}
                    </p>
                    {percent === 100 && (
                      <div className="mt-3">
                        <IssueButton courseId={courseId!} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="relative">
              <button
                type="button"
                aria-label="Menu lainnya"
                onClick={() => setMoreMenuOpen((v) => !v)}
                className="grid h-9 w-9 place-items-center rounded-lg border border-[var(--line-strong)] text-[var(--fg)] transition hover:bg-[var(--bg-soft)]"
              >
                <MoreVertical className="h-4 w-4" />
              </button>
              {moreMenuOpen && (
                <div className="absolute right-0 top-11 z-50 w-52 rounded-lg border border-[var(--line-strong)] bg-[var(--card)] py-1.5 text-sm text-[var(--fg)] shadow-[var(--shadow-lift)]">
                  {isPreviewMode && (user?.role === 'admin' || user?.role === 'mentor') ? (
                    <Link
                      to={user.role === 'admin' ? '/admin/review' : '/mentor'}
                      onClick={() => setMoreMenuOpen(false)}
                      className="block px-4 py-2 hover:bg-[var(--bg-soft)]"
                    >
                      {user.role === 'admin' ? 'Review Kursus' : 'Panel Mentor'}
                    </Link>
                  ) : (
                    <>
                      <Link
                        to="/belajar"
                        onClick={() => setMoreMenuOpen(false)}
                        className="block px-4 py-2 hover:bg-[var(--bg-soft)]"
                      >
                        Belajar Saya
                      </Link>
                      {slug && (
                        <Link
                          to={`/courses/${slug}`}
                          onClick={() => setMoreMenuOpen(false)}
                          className="block px-4 py-2 hover:bg-[var(--bg-soft)]"
                        >
                          Halaman Detail Kursus
                        </Link>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Layout Utama: Stage Full Kiri-Kanan, Sidebar Konten Kursus (~416px) di Kanan */}
      <div
        className={cn(
          'grid min-h-[calc(100vh-4rem)] w-full min-w-0',
          desktopSidebarOpen ? 'lg:grid-cols-[minmax(0,1fr)_416px]' : 'lg:grid-cols-1',
        )}
      >
        <div className="flex min-w-0 flex-1 flex-col">
          {isPreviewMode && (
            <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>
                  Mode pratinjau: Anda melihat kursus sebagai siswa (tanpa pendaftaran). Progres &
                  kuis penuh dinonaktifkan.
                </span>
                {user?.role === 'mentor' ? (
                  <Link to="/mentor/kursus">
                    <Button type="button" variant="outline" size="sm" className="text-xs">
                      ← Kembali ke Panel Mentor
                    </Button>
                  </Link>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-xs"
                    onClick={() => {
                      if (window.history.length > 1) navigate(-1);
                      else navigate(user?.role === 'admin' ? '/admin/review' : '/mentor');
                    }}
                  >
                    ← Kembali
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* PLAYER STAGE KANVAS GELAP FULL */}
          <section
            ref={playerWrapRef}
            className="relative flex flex-1 flex-col bg-[var(--color-heading)] text-white dark:bg-[var(--color-night)]"
            aria-label="Area pemutar materi"
          >
            {activeAssignment ? (
              <div className="mx-auto flex w-full flex-1 flex-col">
                <div className="w-full px-4 py-8 sm:px-8">
                  <div className="text-[var(--fg)]">
                    <AssignmentRunner
                      key={activeAssignment.id}
                      assignment={activeAssignment}
                      preview={isPreviewMode || user?.role === 'admin'}
                      onNext={
                        navNext && !lockedIds.has(navNext.id)
                          ? () => openNavEntry(navNext)
                          : undefined
                      }
                      nextLocked={Boolean(navNext && lockedIds.has(navNext.id))}
                      onSubmitted={() => {
                        qc.invalidateQueries({ queryKey: ['student-assignments', courseId] });
                        qc.invalidateQueries({ queryKey: ['progress', courseId] });
                        qc.invalidateQueries({ queryKey: ['my-enrollments'] });
                      }}
                    />
                  </div>
                </div>
                {/* Strip navigasi bawah sama seperti tampilan materi */}
                <div className="mt-auto border-t border-[var(--color-night-hairline)] bg-[var(--color-night-card)] px-4 py-3 sm:px-6">
                  <div className="flex w-full flex-wrap items-center justify-between gap-2.5">
                    <div>
                      {navPrev && (
                        <Button
                          variant="outline"
                          onClick={() => openNavEntry(navPrev)}
                          className="border-white/30 bg-white/10 text-xs text-white hover:bg-white/20"
                        >
                          ← {navPrev.title.slice(0, 24)}
                        </Button>
                      )}
                    </div>
                    <div>
                      {navNext && (
                        <Button
                          variant="outline"
                          onClick={() => openNavEntry(navNext)}
                          disabled={lockedIds.has(navNext.id)}
                          title={
                            lockedIds.has(navNext.id)
                              ? 'Selesaikan materi sebelumnya terlebih dahulu'
                              : undefined
                          }
                          className="border-white/30 bg-white/10 text-xs text-white hover:bg-white/20"
                        >
                          {navNext.title.slice(0, 24)} →
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : lecture.data ? (
              <div className="mx-auto flex w-full flex-1 flex-col">
                {/* Isi Player Video / YouTube / Artikel / File / Kuis */}
                {lecture.data.type === 'video' &&
                  lecture.data.videoUrl &&
                  (() => {
                    const ytUrl = toYoutubeEmbedUrl(lecture.data.videoUrl);
                    if (ytUrl) {
                      return (
                        <LessonYoutube
                          key={lecture.data.id}
                          url={ytUrl}
                          title={lecture.data.title}
                          allowSeeking={isDone}
                          onProgress={(position, duration) => recordVideo(position, duration)}
                          onFinished={(position, duration) => recordVideo(position, duration, true)}
                        />
                      );
                    }
                    return (
                      <div className="relative bg-black">
                        <video
                          key={lecture.data.id}
                          ref={videoRef}
                          src={lecture.data.videoUrl}
                          playsInline
                          controlsList="noplaybackrate nodownload"
                          disablePictureInPicture
                          className="aspect-video w-full max-h-[68vh] bg-black"
                          onPlay={() => {
                            videoWatchRef.current.playing();
                            setIsPlaying(true);
                          }}
                          onPause={() => setIsPlaying(false)}
                          onLoadedMetadata={(e) => {
                            const el = e.currentTarget;
                            videoWatchRef.current = new VideoWatch();
                            el.currentTime = 0;
                            el.defaultPlaybackRate = 1;
                            el.playbackRate = 1;
                            recordVideo(0, el.duration);
                          }}
                          onRateChange={(e) => {
                            if (e.currentTarget.playbackRate !== 1)
                              e.currentTarget.playbackRate = 1;
                          }}
                          onSeeking={(e) => {
                            const el = e.currentTarget;
                            if (
                              !isDone &&
                              Math.abs(el.currentTime - videoWatchRef.current.position) > 0.05
                            ) {
                              el.currentTime = videoWatchRef.current.position;
                            }
                          }}
                          onTimeUpdate={(e) => {
                            const el = e.currentTarget;
                            const watch = videoWatchRef.current;
                            if (el.seeking) return;
                            if (!isDone && !watch.update(el.currentTime, !el.paused || el.ended)) {
                              el.currentTime = watch.position;
                              return;
                            }
                            recordVideo(el.currentTime, el.duration);
                          }}
                          onEnded={(e) => {
                            setIsPlaying(false);
                            const el = e.currentTarget;
                            const watch = videoWatchRef.current;
                            if (
                              isDone ||
                              (watch.update(el.currentTime, true) && watch.finished(el.duration))
                            ) {
                              recordVideo(el.currentTime, el.duration, true);
                            } else {
                              el.currentTime = watch.position;
                            }
                          }}
                        />
                        {!isPlaying && (
                          <button
                            type="button"
                            aria-label="Putar materi"
                            onClick={toggleVideoPlay}
                            className="pointer-events-auto absolute left-1/2 top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-[var(--color-heading)] shadow-2xl transition hover:scale-105"
                          >
                            <Play className="ml-0.5 h-7 w-7 fill-current" />
                          </button>
                        )}
                        {showSubtitle && (
                          <div className="pointer-events-none absolute bottom-14 left-1/2 -translate-x-1/2 rounded bg-black/80 px-3 py-1 text-center text-xs text-white">
                            {lecture.data.title} — Subtitle otomatis aktif
                          </div>
                        )}
                      </div>
                    );
                  })()}

                {/* Progres pemutaran dan kontrol tanpa percepatan atau lompat waktu. */}
                {lecture.data.type === 'video' && (
                  <div className="border-t border-[var(--color-night-hairline)] bg-[var(--color-heading)] px-3 pb-2.5 pt-2 dark:bg-[var(--color-night)] sm:px-5">
                    {isDone && isVideoFile && (
                      <input
                        type="range"
                        aria-label="Posisi video"
                        min={0}
                        max={videoDurationSec || 0}
                        step={0.1}
                        value={videoTimeSec}
                        onChange={(e) => {
                          if (videoRef.current)
                            videoRef.current.currentTime = Number(e.target.value);
                        }}
                        className="mb-2 w-full"
                      />
                    )}
                    <div className="mb-2 h-1 w-full overflow-hidden rounded-full bg-white/20">
                      <div
                        className="h-full bg-[image:var(--grad)] transition-all"
                        style={{ width: `${isDone ? 100 : progressRatio}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/90">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        {isVideoFile && (
                          <>
                            <button
                              type="button"
                              aria-label={isPlaying ? 'Jeda video' : 'Putar video'}
                              onClick={toggleVideoPlay}
                              className="rounded p-1.5 hover:bg-white/10"
                            >
                              {isPlaying ? (
                                <Pause className="h-4 w-4" />
                              ) : (
                                <Play className="h-4 w-4" />
                              )}
                            </button>
                          </>
                        )}
                        <span className="text-[11px] text-white/70">
                          {isDone
                            ? '1× · Video selesai, boleh lewati waktu'
                            : '1× · Tonton sampai selesai'}
                        </span>
                        <span className="font-mono text-[11px] text-white/70">
                          {formatDuration(Math.floor(videoTimeSec))} /{' '}
                          {formatDuration(videoDurationSec || lecture.data.durationSec || 0)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {isVideoFile && (
                          <button
                            type="button"
                            aria-label="Suara"
                            onClick={toggleMute}
                            className="rounded p-1.5 hover:bg-white/10"
                          >
                            {isMuted ? (
                              <VolumeX className="h-4 w-4" />
                            ) : (
                              <Volume2 className="h-4 w-4" />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowSubtitle((v) => !v)}
                          className={cn(
                            'rounded px-2 py-1 font-mono text-[11px] transition',
                            showSubtitle
                              ? 'bg-white text-[var(--color-heading)]'
                              : 'text-white/80 hover:bg-white/10',
                          )}
                        >
                          CC
                        </button>
                        <button
                          type="button"
                          aria-label="Layar penuh"
                          onClick={toggleFullscreen}
                          className="rounded p-1.5 hover:bg-white/10"
                        >
                          {isFullscreen ? (
                            <Minimize2 className="h-4 w-4" />
                          ) : (
                            <Maximize2 className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {lecture.data.type === 'article' && (
                  <div className="px-4 py-6 sm:px-10 sm:py-8">
                    <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-6 text-[var(--fg)] shadow-lg sm:p-8">
                      <h2 className="mb-4 text-2xl font-extrabold">{lecture.data.title}</h2>
                      <div
                        className="article-html"
                        dangerouslySetInnerHTML={{
                          __html: sanitizeHtml(lecture.data.body) ?? '',
                        }}
                      />
                    </div>
                  </div>
                )}

                {lecture.data.type === 'file' && (
                  <div className="px-4 py-6 sm:px-10">
                    <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-6 text-[var(--fg)] shadow-lg">
                      <div className="mb-4 flex flex-wrap items-center gap-3">
                        <h2 className="text-lg font-extrabold">
                          {lecture.data.materialName || 'Materi'}
                        </h2>
                        {lecture.data.materialDownloadable ? (
                          lecture.data.downloadUrl ? (
                            <Button
                              size="sm"
                              className="ml-auto text-xs"
                              onClick={() => {
                                const url = lecture.data.downloadUrl;
                                if (url)
                                  void downloadMaterial(url, lecture.data.materialName || 'materi');
                              }}
                            >
                              ⬇ Unduh Materi
                            </Button>
                          ) : null
                        ) : (
                          <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                            Unduh dinonaktifkan — hanya pratinjau
                          </span>
                        )}
                      </div>
                      {filePreviewSrc ? (
                        <iframe
                          src={filePreviewSrc}
                          title={lecture.data.materialName || 'Pratinjau materi'}
                          onContextMenu={
                            lecture.data.materialDownloadable
                              ? undefined
                              : (e) => e.preventDefault()
                          }
                          className="h-[60vh] w-full rounded-lg border border-[var(--line)] bg-white"
                        />
                      ) : (
                        <p className="py-8 text-center text-sm text-[var(--fg-soft)]">
                          Materi belum tersedia.
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {lecture.data.type === 'discussion' && (
                  <div className="px-4 py-6 sm:px-10">
                    <div className="text-[var(--fg)]">
                      <CourseDiscussions
                        courseId={courseId!}
                        activeLectureId={lecture.data.id}
                        title={`Diskusi — ${lecture.data.title}`}
                        composerPlaceholder="Mulai diskusi pada materi ini…"
                        // Chip path ./diskusi/... tidak relevan di ruang lingkup materi.
                        hidePathChips
                        // Admin read-only juga di jalur siswa terdaftar —
                        // konsisten dengan gating kuis (komplen QC).
                        preview={isPreviewMode || user?.role === 'admin'}
                      />
                    </div>
                  </div>
                )}

                {lecture.data.type === 'quiz' && lecture.data.quiz && (
                  <div className="px-4 py-6 sm:px-10">
                    <div className="text-[var(--fg)]">
                      <QuizRunner
                        key={lecture.data.id}
                        lectureId={lecture.data.id}
                        courseId={courseId!}
                        quizMeta={{
                          passScore: lecture.data.quiz.passScore,
                          maxAttempts: lecture.data.quiz.maxAttempts,
                          attemptsUsed: lecture.data.quiz.attemptsUsed,
                          attemptsLeft: lecture.data.quiz.attemptsLeft,
                          passed: lecture.data.quiz.passed,
                          bestScore: lecture.data.quiz.bestScore,
                          pendingReview: lecture.data.quiz.pendingReview,
                          questions: lecture.data.quiz.questions,
                        }}
                        preview={isPreviewMode}
                        onNext={
                          navNext && !lockedIds.has(navNext.id)
                            ? () => openNavEntry(navNext)
                            : undefined
                        }
                        nextLocked={Boolean(navNext && lockedIds.has(navNext.id))}
                        onFinished={() => {
                          if (isPreviewMode) return;
                          void markComplete(courseId!, activeId!).catch(() => undefined);
                          qc.invalidateQueries({ queryKey: ['progress', courseId] });
                          qc.invalidateQueries({ queryKey: ['my-enrollments'] });
                          qc.invalidateQueries({ queryKey: ['lecture', courseId, activeId!] });
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* Strip Aksi Navigasi Pelajaran & Tandai Selesai di Bawah Stage */}
                <div className="mt-auto border-t border-[var(--color-night-hairline)] bg-[var(--color-night-card)] px-4 py-3 sm:px-6">
                  <div className="flex w-full flex-wrap items-center justify-between gap-2.5">
                    <div>
                      {navPrev && (
                        <Button
                          variant="outline"
                          onClick={() => openNavEntry(navPrev)}
                          className="border-white/30 bg-white/10 text-xs text-white hover:bg-white/20"
                        >
                          ← {navPrev.title.slice(0, 24)}
                        </Button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      {!isPreviewMode &&
                        !isDone &&
                        lecture.data.type !== 'quiz' &&
                        lecture.data.type !== 'video' && (
                          <Button
                            onClick={() => mark.mutate()}
                            disabled={mark.isPending}
                            className="h-10 bg-[var(--accent)] px-4 text-xs font-bold text-white hover:opacity-90"
                          >
                            {mark.isPending ? 'Menyimpan...' : 'Tandai Selesai'}
                          </Button>
                        )}
                      {!isPreviewMode && percent === 100 && <IssueButton courseId={courseId!} />}
                      {navNext && (
                        <Button
                          variant="outline"
                          onClick={() => openNavEntry(navNext)}
                          disabled={lockedIds.has(navNext.id)}
                          title={
                            lockedIds.has(navNext.id)
                              ? 'Selesaikan materi sebelumnya terlebih dahulu'
                              : undefined
                          }
                          className="border-white/30 bg-white/10 text-xs text-white hover:bg-white/20"
                        >
                          {navNext.title.slice(0, 24)} →
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="px-6 py-20 text-center">
                <p className="font-mono text-xs text-white/70">
                  Pilih materi pada Konten kursus untuk mulai belajar.
                </p>
              </div>
            )}
          </section>
        </div>

        {/* SIDEBAR KANAN (~416px DESKTOP) */}
        {!desktopSidebarOpen && (
          <button
            type="button"
            aria-label="Buka konten kursus"
            title="Buka konten kursus"
            onClick={() => setDesktopSidebarOpen(true)}
            className="fixed right-0 top-40 z-30 flex items-center gap-1.5 rounded-l-lg border border-r-0 border-[var(--line-strong)] bg-[var(--card)] py-2.5 pl-3 pr-2.5 text-xs font-bold text-[var(--fg)] shadow-[var(--shadow-lift)] transition hover:bg-[var(--bg-soft)] hover:text-[var(--accent)]"
          >
            <ChevronLeft className="h-4 w-4 text-[var(--accent)]" />
            <span>Konten kursus</span>
          </button>
        )}
        {desktopSidebarOpen && (
          <aside
            id="learn-curriculum"
            className="flex flex-col border-t border-[var(--line)] bg-[var(--card)] lg:sticky lg:top-16 lg:h-[calc(100vh-4rem)] lg:border-l lg:border-t-0"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] px-4 py-3">
              <div className="flex min-w-0 items-center gap-3 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setSidebarTab('curriculum')}
                  className={cn(
                    'shrink-0 whitespace-nowrap border-b-2 pb-1 text-[13px] font-bold transition',
                    sidebarTab === 'curriculum'
                      ? 'border-[var(--fg)] text-[var(--fg)]'
                      : 'border-transparent text-[var(--fg-soft)] hover:text-[var(--fg)]',
                  )}
                >
                  Konten kursus
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarTab('notes')}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1 whitespace-nowrap border-b-2 pb-1 text-[13px] font-bold transition',
                    sidebarTab === 'notes'
                      ? 'border-[var(--fg)] text-[var(--fg)]'
                      : 'border-transparent text-[var(--fg-soft)] hover:text-[var(--fg)]',
                  )}
                >
                  <StickyNote className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>Catatan</span>
                </button>
              </div>
              <button
                type="button"
                aria-label="Tutup konten kursus"
                onClick={() => setDesktopSidebarOpen(false)}
                className="grid h-8 w-8 shrink-0 place-items-center rounded text-[var(--fg-soft)] hover:bg-[var(--bg-soft)] hover:text-[var(--fg)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {sidebarTab === 'curriculum' ? (
              <div className="flex-1 overflow-y-auto">{renderCurriculumAccordion()}</div>
            ) : sidebarTab === 'notes' ? (
              <div className="flex flex-1 flex-col overflow-hidden p-4">
                <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                  Catatan pribadi — {activeLecture?.title ?? courseTitle}
                </p>
                {isPreviewMode ? (
                  <div className="rounded-lg border border-[var(--line-strong)] bg-[var(--chip)] p-4 text-xs text-[var(--fg)]">
                    <p className="font-bold">Catatan tersedia setelah mendaftar</p>
                    <p className="mt-1">
                      Daftar pada kursus ini untuk membuat catatan pribadi di setiap materi.
                    </p>
                  </div>
                ) : !activeLecture ? (
                  <div className="rounded-lg border border-[var(--line-strong)] bg-[var(--chip)] p-4 text-xs text-[var(--fg)]">
                    <p className="font-bold">Belum ada materi terpilih</p>
                    <p className="mt-1">
                      Pilih materi pada tab Konten kursus untuk mulai menulis catatan.
                    </p>
                  </div>
                ) : (
                  <>
                    <Textarea
                      value={noteDraft}
                      onChange={(e) => {
                        setNoteDraft(e.target.value);
                        setNoteDirty(true);
                      }}
                      rows={14}
                      placeholder="Tulis catatan pribadi Anda untuk materi ini…"
                      className="flex-1 resize-none text-sm"
                    />
                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--line)] pt-3">
                      <span className="font-mono text-[10px] text-[var(--fg-soft)]">
                        {noteDirty
                          ? 'Belum disimpan'
                          : noteQ.data?.updatedAt
                            ? `Tersimpan ${new Date(noteQ.data.updatedAt).toLocaleString('id-ID')}`
                            : 'Belum ada catatan'}
                      </span>
                      <Button
                        onClick={() => saveNote.mutate()}
                        disabled={saveNote.isPending || !noteDirty}
                        className="h-9 shrink-0 px-3 text-xs"
                      >
                        {saveNote.isPending ? 'Menyimpan…' : 'Simpan Catatan'}
                      </Button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto">{renderCurriculumAccordion()}</div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}

function lectureTypeMeta(type: CourseDetailLecture['type'], durationSec: number) {
  const icon =
    type === 'video' ? (
      <Play className="h-3 w-3" />
    ) : type === 'quiz' ? (
      <HelpCircle className="h-3 w-3" />
    ) : type === 'file' ? (
      <Paperclip className="h-3 w-3" />
    ) : type === 'discussion' ? (
      <MessagesSquare className="h-3 w-3" />
    ) : (
      <FileText className="h-3 w-3" />
    );
  const label =
    type === 'video'
      ? 'Video'
      : type === 'quiz'
        ? 'Kuis'
        : type === 'file'
          ? 'Dokumen'
          : type === 'discussion'
            ? 'Diskusi'
            : 'Artikel';
  return (
    <span className="mt-1 inline-flex items-center gap-1.5 font-mono text-[12px] text-[var(--fg-soft)]">
      {icon}
      <span>
        {label}
        {durationSec > 0 ? ` · ${formatDuration(durationSec)}` : ''}
      </span>
    </span>
  );
}

function SidebarLectures({
  lectures,
  assignments = [],
  activeAssignmentId,
  onSelectAssignment,
  activeId,
  completedIds,
  lockedIds,
  goto,
  indexPrefix,
  indexOffset = 0,
}: {
  lectures: CourseDetailLecture[];
  assignments?: StudentAssignmentDto[];
  activeAssignmentId?: string | null;
  onSelectAssignment?: (assignment: StudentAssignmentDto) => void;
  activeId: string;
  completedIds: Set<string>;
  lockedIds: Set<string>;
  goto: (id: string) => void;
  /** Prefix nomor hierarkis (mis. "1.") — saat ada, nomor jadi 1.1, 1.2, … dan baris menjorok. */
  indexPrefix?: string;
  indexOffset?: number;
}) {
  return (
    <ul>
      {lectures.map((l, li) => {
        const done = completedIds.has(l.id);
        const active = l.id === activeId && !activeAssignmentId;
        const locked = lockedIds.has(l.id);
        const numLabel = indexPrefix ? `${indexPrefix}${li + 1 + indexOffset}` : String(li + 1);

        return (
          <li key={l.id}>
            <button
              type="button"
              onClick={() => goto(l.id)}
              disabled={locked}
              title={locked ? 'Selesaikan materi sebelumnya untuk membuka materi ini' : undefined}
              className={cn(
                'flex w-full items-start gap-3 border-l-4 px-4 py-3 text-left transition',
                active
                  ? 'border-[var(--accent)] bg-[var(--chip)]'
                  : 'border-transparent hover:bg-[var(--bg-soft)]/70',
                locked && 'cursor-not-allowed opacity-55',
              )}
            >
              {/* Indikator Selesai / Terkunci terpisah dari Highlight Materi Aktif */}
              <span
                aria-hidden
                className={cn(
                  'mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-[3px] border text-[10px]',
                  done
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                    : locked
                      ? 'border-[var(--line-strong)] bg-[var(--bg-soft)] text-[var(--fg-soft)]'
                      : 'border-[var(--line-strong)] bg-transparent',
                )}
              >
                {done ? (
                  <Check className="h-3 w-3 stroke-[3]" />
                ) : locked ? (
                  <Lock className="h-2.5 w-2.5" />
                ) : null}
              </span>

              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    'text-[14px] leading-snug',
                    active ? 'font-bold text-[var(--fg)]' : 'font-medium text-[var(--fg)]',
                  )}
                >
                  {numLabel}. {l.title}
                </p>
                {lectureTypeMeta(l.type, l.durationSec)}
              </div>

              {l.isPreview && (
                <span className="mt-0.5 shrink-0 font-mono text-[10px] font-bold text-[var(--accent)]">
                  ▶
                </span>
              )}
            </button>
          </li>
        );
      })}
      {assignments.map((a) => {
        const done = isAssignmentDone(a);
        const submitted = a.mySubmission?.status === 'submitted';
        const active = activeAssignmentId === a.id;
        const locked = lockedIds.has(a.id);
        return (
          <li key={`asg-${a.id}`}>
            <button
              type="button"
              onClick={() => !locked && onSelectAssignment?.(a)}
              disabled={locked}
              title={locked ? 'Selesaikan materi & tugas sebelumnya untuk membuka ini' : undefined}
              className={cn(
                'flex w-full items-start gap-3 border-l-4 px-4 py-3 text-left transition',
                active
                  ? 'border-[var(--accent)] bg-[var(--chip)]'
                  : 'border-transparent hover:bg-[var(--bg-soft)]/70',
                locked && 'cursor-not-allowed opacity-55',
              )}
            >
              <span
                aria-hidden
                className={cn(
                  'mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-[3px] border text-[10px]',
                  done
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                    : submitted
                      ? 'border-[var(--accent)] text-[var(--accent)]'
                      : locked
                        ? 'border-[var(--line-strong)] bg-[var(--bg-soft)] text-[var(--fg-soft)]'
                        : 'border-[var(--line-strong)] bg-transparent',
                )}
              >
                {done ? (
                  <Check className="h-3 w-3 stroke-[3]" />
                ) : locked ? (
                  <Lock className="h-2.5 w-2.5" />
                ) : submitted ? (
                  '•'
                ) : null}
              </span>
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    'text-[14px] leading-snug',
                    active ? 'font-bold text-[var(--fg)]' : 'font-medium text-[var(--fg)]',
                  )}
                >
                  Tugas: {a.title}
                </p>
                <span className="mt-1 inline-flex items-center gap-1.5 font-mono text-[12px] text-[var(--fg-soft)]">
                  <FileText className="h-3 w-3" />
                  <span>
                    {a.type === 'mcq' ? 'Pilihan Ganda' : 'Esai'} · Maks {a.maxScore}
                    {done && typeof a.mySubmission?.score === 'number'
                      ? ` · Nilai ${a.mySubmission.score}`
                      : submitted
                        ? ' · Menunggu nilai'
                        : ''}
                  </span>
                </span>
              </div>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

interface EvaluationReviewItem {
  index: number;
  correct: boolean;
  correctIndex?: number;
  /** Kunci jamak (soal multi-jawaban) — hanya bila kunci boleh ditampilkan. */
  answerIndexes?: number[];
}

interface EvaluationQuestionItem {
  prompt: string;
  options?: string[];
  type?: 'mcq' | 'essay';
  /** true = pilihan ganda kompleks: beberapa jawaban benar (jawaban siswa array). */
  multi?: boolean;
}

function shuffleOrder(n: number): number[] {
  const arr = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Kuis gaya flashcard: satu kartu soal + kotak nomor kecil di samping.
 *  Mode `review`: kotak hijau/merah, kunci jawaban tampil di bawah soal bila diizinkan.
 *  Urutan opsi diacak setiap `shuffleSeed` berganti (Coba Lagi). */
function FlashcardDeck({
  questions,
  answers,
  onAnswer,
  nameKey,
  shuffleSeed = 0,
  review,
  sideActions,
  onSubmit,
  submitLabel,
  submitDisabled,
  readOnly = false,
}: {
  questions: EvaluationQuestionItem[];
  answers: Array<number | string | number[] | undefined>;
  onAnswer?: (qi: number, value: number | string | number[]) => void;
  nameKey: string;
  shuffleSeed?: number;
  review?: EvaluationReviewItem[];
  sideActions?: ReactNode;
  /** Saat diisi: soal terakhir menampilkan tombol kirim menggantikan "Berikutnya". */
  onSubmit?: () => void;
  submitLabel?: string;
  submitDisabled?: boolean;
  readOnly?: boolean;
}) {
  const [current, setCurrent] = useState(0);
  const orders = useMemo(
    () =>
      questions.map((q) =>
        review ? (q.options ?? []).map((_, i) => i) : shuffleOrder((q.options ?? []).length),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [questions.length, shuffleSeed, Boolean(review)],
  );
  const q = questions[current];
  if (!q) return null;
  const r = review?.find((x) => x.index === current);
  const answer = answers[current];
  const isEssay = q.type === 'essay';
  const isMulti = q.multi === true;
  const multiPicked = Array.isArray(answer) ? answer : [];
  const correctTexts = r
    ? r.answerIndexes
      ? r.answerIndexes.map((i) => (q.options ?? [])[i]).filter(Boolean)
      : typeof r.correctIndex === 'number'
        ? [(q.options ?? [])[r.correctIndex]]
        : []
    : [];
  const correctText =
    correctTexts.length === 1
      ? correctTexts[0]
      : correctTexts.length > 1
        ? correctTexts.join(', ')
        : undefined;

  return (
    <div className="flex flex-col gap-4 sm:flex-row">
      <div className="min-w-0 flex-1 rounded-xl border border-[var(--line-strong)] bg-[var(--card)] p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
            Soal {current + 1} dari {questions.length}
            {isEssay ? ' · esai' : ''}
          </span>
          {r && (
            <span
              className={cn(
                'font-mono text-[11px] font-bold',
                r.correct ? 'text-emerald-600' : 'text-[var(--stamp)]',
              )}
            >
              {r.correct ? '✓ Benar' : '✗ Salah'}
            </span>
          )}
        </div>
        <p className="text-base font-semibold leading-snug text-[var(--fg)]">{q.prompt}</p>
        <div className="mt-4">
          {isEssay ? (
            <Textarea
              rows={4}
              placeholder="Tulis jawaban esai Anda di sini…"
              disabled={Boolean(review) || readOnly}
              value={typeof answer === 'string' ? answer : ''}
              onChange={(e) => {
                if (readOnly) return;
                onAnswer?.(current, e.target.value);
              }}
            />
          ) : (
            <div className="space-y-1.5">
              {q.multi && (
                <p className="mb-2 text-xs text-[var(--fg-soft)]">
                  Pilih semua jawaban yang benar.
                </p>
              )}
              {(orders[current] ?? []).map((oi) => {
                const opt = (q.options ?? [])[oi];
                const picked = isMulti ? multiPicked.includes(oi) : answer === oi;
                const isKey = r
                  ? r.answerIndexes
                    ? r.answerIndexes.includes(oi)
                    : r.correctIndex === oi
                  : false;
                return (
                  <label
                    key={oi}
                    className={cn(
                      'flex items-center gap-2 rounded-lg border px-3 py-2 text-sm',
                      review || readOnly
                        ? 'cursor-default'
                        : 'cursor-pointer hover:border-[var(--accent)]',
                      !review &&
                      'border-[var(--line)] has-[:checked]:border-[var(--accent)] has-[:checked]:bg-[var(--accent)]/10',
                      review && picked && r?.correct && 'border-emerald-500 bg-emerald-500/10',
                      review && picked && !r?.correct && 'border-red-500 bg-red-500/10',
                      review && isKey && !picked && 'border-emerald-500',
                      review && !picked && !isKey && 'border-[var(--line)]',
                    )}
                  >
                    <input
                      type={isMulti ? 'checkbox' : 'radio'}
                      name={isMulti ? undefined : `${nameKey}-${current}`}
                      disabled={Boolean(review) || readOnly}
                      checked={picked}
                      onChange={() => {
                        if (readOnly || !onAnswer) return;
                        if (isMulti) {
                          const next = multiPicked.includes(oi)
                            ? multiPicked.filter((v) => v !== oi)
                            : [...multiPicked, oi];
                          onAnswer(current, next);
                        } else {
                          onAnswer(current, oi);
                        }
                      }}
                    />
                    <span>{opt}</span>
                  </label>
                );
              })}
              {isMulti && !review && (
                <p className="font-mono text-[10px] text-[var(--fg-soft)]">
                  Pilih semua jawaban yang benar — bisa lebih dari satu.
                </p>
              )}
            </div>
          )}
        </div>
        {correctText !== undefined && (
          <p className="mt-3 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm font-medium text-emerald-700">
            Jawaban benar: {correctText}
          </p>
        )}
        <div className="mt-4 flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-xs"
            disabled={current === 0}
            onClick={() => setCurrent((c) => Math.max(0, c - 1))}
          >
            ← Sebelumnya
          </Button>
          {current === questions.length - 1 && onSubmit ? (
            <Button
              type="button"
              size="sm"
              className="text-xs"
              onClick={onSubmit}
              disabled={submitDisabled}
            >
              {submitLabel ?? 'Kirim Jawaban Tugas'}
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-xs"
              disabled={current >= questions.length - 1}
              onClick={() => setCurrent((c) => Math.min(questions.length - 1, c + 1))}
            >
              Berikutnya →
            </Button>
          )}
        </div>
      </div>
      <div className="flex flex-col justify-between gap-3 sm:w-44 sm:shrink-0">
        <div className="flex flex-wrap content-start gap-1.5">
          {questions.map((_, i) => {
            const item = review?.find((x) => x.index === i);
            const ans = answers[i];
            const answered = Array.isArray(ans) ? ans.length > 0 : ans !== undefined && ans !== '';
            return (
              <button
                key={i}
                type="button"
                aria-label={
                  review
                    ? `Soal ${i + 1} ${item ? (item.correct ? 'benar' : 'salah') : 'esai'}`
                    : `Ke soal ${i + 1}`
                }
                onClick={() => setCurrent(i)}
                className={cn(
                  'grid h-7 w-7 place-items-center rounded border font-mono text-[11px] font-bold transition',
                  review
                    ? item
                      ? item.correct
                        ? 'border-emerald-600 bg-emerald-500 text-white'
                        : 'border-red-600 bg-red-500 text-white'
                      : 'border-[var(--line-strong)] text-[var(--fg-soft)]'
                    : answered
                      ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent-hard)]'
                      : 'border-[var(--line-strong)] text-[var(--fg-soft)]',
                  i === current && 'ring-2 ring-[var(--accent)] ring-offset-1',
                )}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
        {sideActions && <div className="flex flex-col gap-2">{sideActions}</div>}
      </div>
    </div>
  );
}

function EvaluationSummaryCard({
  score,
  maxScore = 100,
  passScore,
  correct,
  total,
  attemptsUsed,
  attemptsLeft,
  maxAttempts,
  passed,
  pendingReview,
  questions,
  review,
  answers,
  onRetry,
  retryLabel = 'Ulangi Ujian',
  onNext,
  nextLocked = false,
}: {
  score: number;
  maxScore?: number;
  passScore: number;
  correct: number;
  total: number;
  attemptsUsed: number;
  attemptsLeft: number;
  maxAttempts: number;
  passed: boolean;
  pendingReview?: boolean;
  questions?: EvaluationQuestionItem[];
  review?: EvaluationReviewItem[];
  answers?: Array<number | string | number[] | undefined>;
  onRetry?: () => void;
  retryLabel?: string;
  onNext?: () => void;
  nextLocked?: boolean;
}) {
  const [mode, setMode] = useState<'summary' | 'preview'>('summary');
  const wrongCount = Math.max(0, total - correct);
  const canShowNext = Boolean(onNext && (passed || !nextLocked));

  if (pendingReview) {
    return (
      <div className="space-y-4">
        <div className="text-center">
          <p className="text-2xl font-extrabold text-[var(--accent-hard)]">MENUNGGU PENILAIAN</p>
          <p className="mt-1 text-sm text-[var(--fg-soft)]">
            Jawaban esai Anda sedang dinilai mentor. Nilai akan muncul di halaman Nilai setelah
            dikoreksi.
          </p>
        </div>
        <Alert variant="success">
          <AlertDescription className="font-mono text-xs">
            JAWABAN TERKIRIM · MENUNGGU PENILAIAN MENTOR
          </AlertDescription>
        </Alert>
        {onNext && !nextLocked && (
          <div className="flex justify-end pt-2">
            <Button type="button" onClick={onNext}>
              Lanjut ke Materi Berikutnya →
            </Button>
          </div>
        )}
      </div>
    );
  }

  // Dua halaman: 'summary' (ringkasan + tombol) dan 'preview' (flashcard jawaban bersih).
  const canPreview = Boolean(review && review.length > 0 && questions && questions.length > 0);

  if (mode === 'preview' && canPreview) {
    return (
      <div className="space-y-4">
        <FlashcardDeck
          questions={questions ?? []}
          answers={answers ?? []}
          nameKey="review"
          review={review}
        />
        <div className="flex justify-center">
          <Button variant="outline" onClick={() => setMode('summary')} className="text-xs">
            ← Kembali ke Ringkasan
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="text-center">
        {passed ? (
          <>
            <p className="text-2xl font-extrabold text-[var(--accent-hard)]">LULUS</p>
            <p className="mt-1 font-mono text-xs tracking-widest text-[var(--fg-soft)]">
              KUIS SUDAH DIKUASAI
            </p>
          </>
        ) : attemptsLeft > 0 || maxAttempts === 0 ? (
          <>
            <p className="text-2xl font-extrabold text-[var(--stamp)]">BELUM LULUS</p>
            <p className="mt-1 font-mono text-xs tracking-widest text-[var(--fg-soft)]">
              {maxAttempts === 0
                ? 'MASIH BISA MENGULANG — PERCOBAAN TANPA BATAS'
                : 'NILAI BELUM MENCAPAI BATAS MINIMUM'}
            </p>
          </>
        ) : (
          <>
            <p className="text-2xl font-extrabold text-[var(--stamp)]">KESEMPATAN HABIS</p>
            <p className="mt-1 font-mono text-xs tracking-widest text-[var(--fg-soft)]">
              {attemptsUsed} PERCOBAAN TERCATAT
            </p>
          </>
        )}
      </div>

      <Alert variant={passed ? 'success' : 'destructive'}>
        <AlertDescription className="font-mono text-xs">
          {`SKOR: ${score} · BENAR ${correct}/${total} ${passed ? '· LULUS' : `· PERCOBAAN TERSISA ${attemptsLeft}`}`}
        </AlertDescription>
      </Alert>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)]/50 p-3">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
            Nilai Anda
          </p>
          <p
            className={cn(
              'mt-1 font-mono text-xl font-extrabold',
              passed ? 'text-emerald-600' : 'text-[var(--stamp)]',
            )}
          >
            {score}
            {maxScore !== 100 && (
              <span className="text-xs font-semibold text-[var(--fg-soft)]"> / {maxScore}</span>
            )}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)]/50 p-3">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
            Minimum Nilai
          </p>
          <p className="mt-1 font-mono text-xl font-extrabold text-[var(--fg)]">{passScore}</p>
        </div>
        <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)]/50 p-3">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
            Jawaban Benar / Salah
          </p>
          <p className="mt-1 font-mono text-sm font-bold text-[var(--fg)]">
            <span className="text-emerald-600">{correct} Benar</span> ·{' '}
            <span className="text-[var(--stamp)]">{wrongCount} Salah</span>
          </p>
        </div>
        <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)]/50 p-3">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
            Sisa Percobaan
          </p>
          <p className="mt-1 font-mono text-xl font-extrabold text-[var(--fg)]">
            {maxAttempts === 0 ? (
              <span title="Percobaan tanpa batas">∞</span>
            ) : (
              <>
                {attemptsLeft}
                <span className="text-xs font-semibold text-[var(--fg-soft)]">
                  {' '}
                  / {maxAttempts}
                </span>
              </>
            )}
          </p>
        </div>
      </div>

      {/* Tombol aksi: preview jawaban + ulangi ujian + lanjut materi */}
      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
        {canPreview && (
          <Button type="button" variant="outline" onClick={() => setMode('preview')}>
            👁 Pratinjau Jawaban
          </Button>
        )}
        {!passed && (attemptsLeft > 0 || maxAttempts === 0) && onRetry && (
          <Button type="button" onClick={onRetry}>
            {retryLabel}
          </Button>
        )}
        {canShowNext && (
          <Button type="button" variant="violet" onClick={onNext}>
            Lanjut ke Materi Berikutnya →
          </Button>
        )}
      </div>
    </div>
  );
}

function QuizRunner({
  lectureId,
  courseId,
  quizMeta,
  onFinished,
  onNext,
  nextLocked = false,
  preview,
}: {
  lectureId: string;
  courseId: string;
  quizMeta: any;
  onFinished: () => void;
  onNext?: () => void;
  nextLocked?: boolean;
  preview?: boolean;
}) {
  const qc = useQueryClient();
  const [answers, setAnswers] = useState<Array<number | number[] | string | undefined>>([]);
  const [result, setResult] = useState<QuizAttemptResult | null>(null);
  const [lastAttempt, setLastAttempt] = useState<QuizAttemptResult | null>(null);
  const [shuffleSeed, setShuffleSeed] = useState(0);

  const currentAttemptsUsed =
    result?.attemptsUsed ?? Math.max(quizMeta.attemptsUsed ?? 0, lastAttempt?.attemptsUsed ?? 0);
  const currentAttemptsLeft =
    result?.attemptsLeft ??
    (lastAttempt
      ? Math.min(quizMeta.attemptsLeft ?? lastAttempt.attemptsLeft, lastAttempt.attemptsLeft)
      : (quizMeta.attemptsLeft ?? 0));
  const maxAttempts = quizMeta.maxAttempts ?? currentAttemptsUsed + currentAttemptsLeft;

  // Jika kesempatan sudah habis sejak awal (dari server), tandai selesai agar sidebar diceklis.
  useEffect(() => {
    if (!preview && !result && currentAttemptsLeft <= 0 && maxAttempts > 0) {
      onFinished();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview, currentAttemptsLeft, maxAttempts]);

  const answeredAll = quizMeta.questions.every((q: any, qi: number) =>
    q.type === 'essay'
      ? typeof answers[qi] === 'string' && (answers[qi] as string).trim().length > 0
      : typeof answers[qi] === 'number',
  );

  const submit = useMutation({
    mutationFn: () =>
      attemptQuiz(
        courseId,
        lectureId,
        answers.map((a, i) =>
          quizMeta.questions[i].type === 'essay' ? String(a ?? '') : Number(a ?? -1),
        ),
      ),
    onSuccess: (data) => {
      setResult(data);
      setLastAttempt(data);
      qc.invalidateQueries({ queryKey: ['lecture', courseId, lectureId] });
      if (data.passed || data.pendingReview) onFinished();
      // Tandai selesai jika lulus, menunggu review, atau kesempatan sudah habis
      if (data.passed || data.pendingReview || data.attemptsLeft <= 0) onFinished();
    },
    onError: (e) =>
      toast.error(
        String(
          (e as { response?: { data?: { message?: string } } }).response?.data?.message ??
          'Gagal mengirim jawaban',
        ),
      ),
  });

  if (!preview && result) {
    return (
      <ChartCard className="px-6 py-8">
        <EvaluationSummaryCard
          score={result.score}
          passScore={quizMeta.passScore}
          correct={result.correct}
          total={result.total}
          attemptsUsed={result.attemptsUsed}
          attemptsLeft={result.attemptsLeft}
          maxAttempts={maxAttempts}
          passed={result.passed}
          pendingReview={result.pendingReview}
          questions={quizMeta.questions}
          review={result.review}
          answers={answers}
          onRetry={() => {
            setResult(null);
            setAnswers([]);
            setShuffleSeed((s) => s + 1);
          }}
          onNext={onNext}
          nextLocked={nextLocked}
        />
      </ChartCard>
    );
  }

  if (!preview && quizMeta.passed) {
    return (
      <ChartCard className="px-6 py-8 text-center">
        <p className="text-2xl font-extrabold text-[var(--accent-hard)]">LULUS</p>
        <p className="mt-1 font-mono text-xs tracking-widest text-[var(--fg-soft)]">
          KUIS SUDAH DIKUASAI
        </p>
        {typeof quizMeta.bestScore === 'number' && (
          <p className="mt-3 font-mono text-lg font-bold">Skor terbaik: {quizMeta.bestScore}</p>
        )}
        <p className="mt-1 font-mono text-[11px] text-[var(--fg-soft)]">
          {quizMeta.attemptsUsed} percobaan · nilai minimum kelulusan {quizMeta.passScore}
        </p>
        {onNext && !nextLocked && (
          <div className="mt-5 flex justify-center">
            <Button type="button" onClick={onNext}>
              Lanjut ke Materi Berikutnya →
            </Button>
          </div>
        )}
      </ChartCard>
    );
  }
  if (!preview && quizMeta.pendingReview) {
    return (
      <ChartCard className="px-6 py-8 text-center">
        <p className="text-2xl font-extrabold text-[var(--accent-hard)]">MENUNGGU PENILAIAN</p>
        <p className="mt-1 text-sm text-[var(--fg-soft)]">
          Jawaban esai Anda sedang dinilai mentor. Nilai akan muncul di halaman Nilai setelah
          dikoreksi.
        </p>
        {onNext && !nextLocked && (
          <div className="mt-5 flex justify-center">
            <Button type="button" onClick={onNext}>
              Lanjut ke Materi Berikutnya →
            </Button>
          </div>
        )}
      </ChartCard>
    );
  }
  if (!preview && currentAttemptsLeft <= 0) {
    return (
      <ChartCard className="px-6 py-8">
        <Alert variant="destructive">
          <AlertDescription>
            KESEMPATAN HABIS · {currentAttemptsUsed} percobaan tercatat
          </AlertDescription>
        </Alert>
        {onNext && (
          <div className="mt-4 flex justify-end">
            <Button type="button" variant="violet" onClick={onNext}>
              Lanjut ke Materi Berikutnya →
            </Button>
          </div>
        )}
      </ChartCard>
    );
  }

  return (
    <ChartCard className="px-6 py-8">
      <>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--fg-soft)]">
            Minimum nilai: {quizMeta.passScore}
          </span>
          <span className="font-mono text-[10px] text-[var(--fg-soft)]">
            Sisa percobaan: {currentAttemptsLeft} / {maxAttempts}
          </span>
          {quizMeta.questions.some((q: any) => q.type === 'essay') && (
            <Stamp tone="info">Ada soal esai — dinilai mentor</Stamp>
          )}
        </div>
        <FlashcardDeck
          key={`quiz-deck-${shuffleSeed}`}
          questions={quizMeta.questions}
          answers={answers}
          nameKey={`q-${lectureId}`}
          shuffleSeed={shuffleSeed}
          readOnly={Boolean(preview)}
          onAnswer={(qi, v) => {
            if (!preview) setAnswers((a) => Object.assign([...a], { [qi]: v }));
          }}
        />
        {preview ? (
          <Alert className="mt-4 border-amber-500/40 bg-amber-500/10">
            <AlertDescription className="font-mono text-xs">
              MODE PRATINJAU — pengiriman jawaban dinonaktifkan.
            </AlertDescription>
          </Alert>
        ) : (
          <>
            <Button
              onClick={() => submit.mutate()}
              disabled={submit.isPending || !answeredAll}
              className="mt-5"
            >
              {submit.isPending ? 'Menilai...' : 'Kirim Jawaban'}
            </Button>
            {!answeredAll && (
              <p className="mt-2 font-mono text-[10px] text-[var(--fg-soft)]">
                Jawab semua pertanyaan untuk mengirim.
              </p>
            )}
          </>
        )}
      </>
    </ChartCard>
  );
}

function AssignmentRunner({
  assignment,
  onSubmitted,
  preview,
  onNext,
  nextLocked = false,
}: {
  assignment: StudentAssignmentDto;
  onSubmitted: () => void;
  preview?: boolean;
  onNext?: () => void;
  nextLocked?: boolean;
}) {
  const sub = assignment.mySubmission;
  const [localSub, setLocalSub] = useState<MySubmissionDto | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const activeSub = localSub ?? sub;
  const isEssayGraded = assignment.type !== 'mcq' && activeSub?.status === 'graded';
  const [text, setText] = useState(sub?.text ?? '');
  const [fileKey, setFileKey] = useState(sub?.fileKey ?? '');
  const [fileName, setFileName] = useState(sub?.fileName ?? '');
  const [uploading, setUploading] = useState(false);
  const [answers, setAnswers] = useState<Array<number | number[]>>(() => sub?.answers ?? []);

  const passScore = assignment.passScore ?? 70;
  const maxAttempts = assignment.maxAttempts ?? 3;
  const attemptsUsed = activeSub?.attemptsUsed ?? (activeSub ? 1 : 0);
  const attemptsLeft = activeSub?.attemptsLeft ?? Math.max(0, maxAttempts - attemptsUsed);
  const passed =
    activeSub?.passed ?? (activeSub?.status === 'graded' && (activeSub.score ?? 0) >= passScore);
  const questions = assignment.questions ?? [];
  const totalQuestions = activeSub?.total ?? questions.length;
  const correctCount =
    activeSub?.correct ?? activeSub?.review?.filter((r) => r.correct).length ?? 0;

  const submit = useMutation({
    mutationFn: () =>
      assignment.type === 'mcq'
        ? submitAssignment(assignment.id, { answers })
        : submitAssignment(assignment.id, {
          text: text.trim() || undefined,
          fileKey: fileKey || undefined,
          fileName: fileName || undefined,
        }),
    onSuccess: (res) => {
      setLocalSub(res.data.submission);
      setRetrying(false);
      toast.success(
        assignment.type === 'mcq'
          ? 'Jawaban tugas berhasil dikirim dan dinilai.'
          : 'Tugas berhasil dikirim untuk dinilai mentor.',
      );
      onSubmitted();
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    try {
      const presign = await presignUpload({
        kind: 'attachment',
        filename: file.name,
        contentType: file.type || 'application/octet-stream',
        size: file.size,
      });
      await fetch(presign.url, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
      });
      setFileKey(presign.key);
      setFileName(file.name);
      toast.success(`Lampiran ${file.name} siap dikirim.`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setUploading(false);
    }
  };

  const openAttachment = async () => {
    if (!fileKey) return;
    try {
      const url = await getMediaPlaybackUrl(fileKey);
      window.open(url, '_blank', 'noopener');
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const mcqComplete =
    assignment.type === 'mcq' &&
    questions.length > 0 &&
    questions.every((q, i) => {
      const a = answers[i];
      // Soal multi-jawaban: array dengan minimal 1 pilihan. Soal tunggal: angka.
      return q.multi ? Array.isArray(a) && a.length > 0 : typeof a === 'number';
    });

  return (
    <ChartCard className="px-6 py-8">
      {assignment.type === 'mcq' ? (
        activeSub && !retrying ? (
          <EvaluationSummaryCard
            score={activeSub.score ?? 0}
            maxScore={assignment.maxScore}
            passScore={passScore}
            correct={correctCount}
            total={totalQuestions}
            attemptsUsed={attemptsUsed}
            attemptsLeft={attemptsLeft}
            maxAttempts={maxAttempts}
            passed={passed}
            questions={questions}
            review={activeSub.review}
            answers={activeSub.answers ?? answers}
            onRetry={() => {
              setRetrying(true);
              setAnswers([]);
              setShuffleSeed((s) => s + 1);
            }}
            onNext={onNext}
            nextLocked={nextLocked}
          />
        ) : (
          <div className="space-y-4">
            <FlashcardDeck
              key={`asg-deck-${shuffleSeed}`}
              questions={questions}
              answers={answers}
              nameKey={`asg-${assignment.id}`}
              shuffleSeed={shuffleSeed}
              readOnly={Boolean(preview)}
              onAnswer={(qi, v) => {
                if (preview) return;
                setAnswers((prev) => {
                  const next = [...prev];
                  next[qi] = v as number | number[];
                  return next;
                });
              }}
              onSubmit={() => {
                if (!preview) submit.mutate();
              }}
              submitDisabled={Boolean(preview) || submit.isPending || !mcqComplete}
            />
            {preview && (
              <p className="text-center font-mono text-[11px] text-[var(--fg-soft)]">
                Mode pratinjau: pengiriman jawaban dinonaktifkan.
              </p>
            )}
          </div>
        )
      ) : (
        <div className="space-y-4">
          {activeSub && (
            <Alert variant={isEssayGraded ? 'success' : 'default'} className="mb-5">
              <AlertDescription className="space-y-1 text-xs">
                <p className="font-mono font-bold uppercase tracking-wider">
                  {isEssayGraded
                    ? `DINILAI · Skor: ${activeSub.score ?? 0} / ${assignment.maxScore}`
                    : 'TERKIRIM · Menunggu penilaian mentor'}
                </p>
                {activeSub.feedback && (
                  <p className="text-sm text-[var(--fg)]">Umpan balik mentor: {activeSub.feedback}</p>
                )}
              </AlertDescription>
            </Alert>
          )}
          <label className="block">
            <span className="mb-1.5 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]">
              Jawaban Tertulis
            </span>
            <Textarea
              rows={5}
              disabled={isEssayGraded || Boolean(preview)}
              placeholder="Tulis jawaban tugas Anda di sini…"
              value={text}
              onChange={(e) => {
                if (!preview) setText(e.target.value);
              }}
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--line)] px-4 py-3 text-xs">
            <div className="flex items-center gap-2">
              <Paperclip className="h-4 w-4 text-[var(--fg-soft)]" />
              {fileName ? (
                <button
                  type="button"
                  onClick={() => void openAttachment()}
                  className="font-medium text-[var(--accent)] underline"
                >
                  {fileName}
                </button>
              ) : (
                <span className="text-[var(--fg-soft)]">Belum ada lampiran file (opsional)</span>
              )}
            </div>
            {!isEssayGraded && !preview && (
              <label className="cursor-pointer font-semibold text-[var(--accent)] hover:underline">
                <input
                  type="file"
                  className="sr-only"
                  disabled={uploading}
                  onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
                />
                {uploading ? 'Mengunggah…' : fileName ? 'Ganti file' : 'Lampirkan file'}
              </label>
            )}
          </div>

          {!isEssayGraded &&
            (preview ? (
              <p className="text-center font-mono text-[11px] text-[var(--fg-soft)]">
                Mode pratinjau: pengiriman jawaban dinonaktifkan.
              </p>
            ) : (
              <Button
                onClick={() => submit.mutate()}
                disabled={submit.isPending || uploading || (!text.trim() && !fileKey)}
              >
                {submit.isPending
                  ? 'Mengirim…'
                  : activeSub
                    ? 'Perbarui Jawaban Tugas'
                    : 'Kirim Tugas'}
              </Button>
            ))}
        </div>
      )}
    </ChartCard>
  );
}

function relTime(iso?: string): string {
  if (!iso) return '';
  const diffSec = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return 'baru saja';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} mnt lalu`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} jam lalu`;
  return new Date(iso).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function AuthorBadge({ role }: { role: string }) {
  if (role === 'student') return null;
  return (
    <Stamp tone={role === 'mentor' ? 'info' : 'terbit'}>
      {role === 'mentor' ? 'MENTOR' : 'ADMIN'}
    </Stamp>
  );
}

function toPathSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'pengguna'
  );
}

interface FlatReplyNode {
  reply: DiscussionReplyDto;
  parentReply?: DiscussionReplyDto;
  depth: number;
  treePrefix: string;
  bodyPrefix: string;
  treeFullPath: string;
}

function flattenReplyTree(
  threadAuthorName: string,
  replies: DiscussionReplyDto[],
): FlatReplyNode[] {
  const byId = new Map(replies.map((r) => [r.id, r]));
  const childrenMap = new Map<string, DiscussionReplyDto[]>();
  const roots: DiscussionReplyDto[] = [];

  for (const r of replies) {
    if (r.parentReplyId && byId.has(r.parentReplyId)) {
      const list = childrenMap.get(r.parentReplyId) ?? [];
      list.push(r);
      childrenMap.set(r.parentReplyId, list);
    } else {
      roots.push(r);
    }
  }

  const out: FlatReplyNode[] = [];
  const rootSlug = toPathSlug(threadAuthorName);

  const walk = (
    nodes: DiscussionReplyDto[],
    ancestorLast: boolean[],
    depth: number,
    pathSegments: string[],
  ) => {
    nodes.forEach((r, idx) => {
      const isLast = idx === nodes.length - 1;
      const nextSegments = [...pathSegments, toPathSlug(r.authorName)];
      const indent = ancestorLast.map((last) => (last ? '    ' : '│   ')).join('');
      const treePrefix = indent + (isLast ? '└── ' : '├── ');
      const children = childrenMap.get(r.id) ?? [];
      const bodyPrefix =
        indent + (isLast ? '    ' : '│   ') + (children.length > 0 ? '│   ' : '    ');
      const treeFullPath = `./diskusi/${rootSlug}/${nextSegments.join('/')}`;
      const parentReply = r.parentReplyId ? byId.get(r.parentReplyId) : undefined;
      out.push({ reply: r, parentReply, depth, treePrefix, bodyPrefix, treeFullPath });

      if (children.length > 0) {
        walk(children, [...ancestorLast, isLast], depth + 1, nextSegments);
      }
    });
  };

  walk(roots, [], 1, []);
  return out;
}

/**
 * Forum diskusi ala Udemy (dipakai halaman Learn & detail Tanya Jawab mentor).
 * composerPlaceholder opsional untuk mengganti teks komposer pertanyaan.
 */
export function CourseDiscussions({
  courseId,
  activeLectureId,
  activeLectureTitle,
  title = 'Tanya Jawab',
  composerPlaceholder,
  focusThreadId,
  hidePathChips,
  preview = false,
}: {
  courseId: string;
  activeLectureId?: string;
  activeLectureTitle?: string;
  title?: string;
  composerPlaceholder?: string;
  /** Utas yang disorot & digulir ke tengah (mis. saat membuka dari notifikasi). */
  focusThreadId?: string;
  /** Sembunyikan chip jalur ./diskusi/... (dipakai tampilan Tanya Jawab mentor). */
  hidePathChips?: boolean;
  preview?: boolean;
}) {
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const [draft, setDraft] = useState('');
  const [scope, setScope] = useState<'lecture' | 'all'>(activeLectureId ? 'lecture' : 'all');
  const [qnaSearch, setQnaSearch] = useState('');
  const [qnaSort, setQnaSort] = useState<'newest' | 'most-replies'>('newest');
  const [qnaFilter, setQnaFilter] = useState<'all' | 'unanswered'>('all');

  const list = useQuery({
    queryKey: ['discussions', courseId],
    queryFn: () => listDiscussions(courseId),
  });

  const shown = useMemo(() => {
    let items =
      scope === 'lecture' && activeLectureId
        ? (list.data?.items ?? []).filter((t) => t.lectureId === activeLectureId)
        : (list.data?.items ?? []);
    if (qnaFilter === 'unanswered') items = items.filter((t) => t.replies.length === 0);
    if (qnaSearch.trim()) {
      const q = qnaSearch.trim().toLowerCase();
      items = items.filter(
        (t) => t.body.toLowerCase().includes(q) || t.author.name.toLowerCase().includes(q),
      );
    }
    if (qnaSort === 'most-replies') {
      items = [...items].sort((a, b) => b.replies.length - a.replies.length);
    }
    return items;
  }, [list.data?.items, scope, activeLectureId, qnaFilter, qnaSearch, qnaSort]);

  const create = useMutation({
    mutationFn: () =>
      createDiscussion(
        courseId,
        draft,
        scope === 'lecture' && activeLectureId ? activeLectureId : undefined,
      ),
    onSuccess: () => {
      setDraft('');
      qc.invalidateQueries({ queryKey: ['discussions', courseId] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const userInitial = (user?.name ?? 'S').slice(0, 1).toUpperCase();

  const [focusId, setFocusId] = useState<string | null>(null);

  // Sorot & gulir ke utas yang diminta (mis. saat membuka dari notifikasi).
  useEffect(() => {
    if (!focusThreadId || list.isLoading) return;
    const t = setTimeout(() => {
      document
        .getElementById(`diskusi-thread:${focusThreadId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setFocusId(focusThreadId);
    }, 150);
    return () => clearTimeout(t);
  }, [focusThreadId, list.isLoading]);

  // Sorotan hilang sendiri setelah beberapa detik.
  useEffect(() => {
    if (!focusId) return;
    const t = setTimeout(() => setFocusId(null), 4000);
    return () => clearTimeout(t);
  }, [focusId]);

  return (
    <ChartCard className="px-6 py-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-lg font-extrabold">{title}</h2>
          <span className="rounded-full bg-[var(--chip)] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[var(--accent)]">
            {shown.length} Komentar
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {activeLectureId && (
            <button
              onClick={() => setScope('lecture')}
              className={cn(
                'rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.1em] transition',
                scope === 'lecture'
                  ? 'border-transparent bg-[image:var(--grad)] text-white'
                  : 'border-[var(--line-strong)] text-[var(--fg-soft)] hover:text-[var(--accent)]',
              )}
            >
              Modul ini
            </button>
          )}
          <button
            onClick={() => setScope('all')}
            className={cn(
              'rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.1em] transition',
              scope === 'all'
                ? 'border-transparent bg-[image:var(--grad)] text-white'
                : 'border-[var(--line-strong)] text-[var(--fg-soft)] hover:text-[var(--accent)]',
            )}
          >
            Semua
          </button>
        </div>
      </div>

      {/* Pencarian & 3 kontrol filter ala tab T&J Udemy */}
      <div className="mb-4 grid gap-2 sm:grid-cols-4">
        <Input
          value={qnaSearch}
          onChange={(e) => setQnaSearch(e.target.value)}
          placeholder="Cari pertanyaan…"
          className="h-9 text-xs sm:col-span-2"
        />
        <select
          aria-label="Urutkan pertanyaan"
          value={qnaSort}
          onChange={(e) => setQnaSort(e.target.value as 'newest' | 'most-replies')}
          className="h-9 rounded-lg border border-[var(--line-strong)] bg-[var(--card)] px-2.5 text-xs"
        >
          <option value="newest">Terbaru</option>
          <option value="most-replies">Terbanyak dibalas</option>
        </select>
        <select
          aria-label="Filter status pertanyaan"
          value={qnaFilter}
          onChange={(e) => setQnaFilter(e.target.value as 'all' | 'unanswered')}
          className="h-9 rounded-lg border border-[var(--line-strong)] bg-[var(--card)] px-2.5 text-xs"
        >
          <option value="all">Semua pertanyaan</option>
          <option value="unanswered">Belum dijawab</option>
        </select>
      </div>

      {scope === 'lecture' && activeLectureTitle && (
        <p className="mb-3 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--fg-soft)]">
          MENEMPEL KE MODUL: {activeLectureTitle.slice(0, 50)}
        </p>
      )}

      {preview ? (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-[var(--fg-soft)]">
          Mode pratinjau: pengiriman pertanyaan &amp; balasan diskusi dinonaktifkan.
        </p>
      ) : (
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--chip)] font-mono text-xs font-bold text-[var(--accent)]">
            {userInitial}
          </span>
          <div className="min-w-0 flex-1 space-y-2">
            <Textarea
              rows={2}
              placeholder={
                composerPlaceholder ??
                (scope === 'lecture'
                  ? `Tanyakan sesuatu tentang "${activeLectureTitle?.slice(0, 40) ?? 'modul ini'}"…`
                  : 'Ajukan pertanyaan, bagikan temuan, atau sapa teman belajar…')
              }
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <div className="flex flex-wrap items-center justify-end gap-2">
              {draft.trim().length > 0 && (
                <Button variant="ghost" size="sm" className="text-xs" onClick={() => setDraft('')}>
                  Bersihkan
                </Button>
              )}
              <Button
                onClick={() => create.mutate()}
                disabled={create.isPending || draft.trim().length < 3}
                className="text-xs"
              >
                {create.isPending ? 'Mengirim…' : 'Kirim Pertanyaan'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {list.isLoading ? (
        <div className="mt-4 space-y-3">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-lg bg-[var(--bg-soft)]" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <p className="mt-5 text-sm text-[var(--fg-soft)]">
          {scope === 'lecture'
            ? 'Belum ada pertanyaan di modul ini. Jadilah yang pertama!'
            : 'Belum ada diskusi. Mulai percakapan pertama di atas.'}
        </p>
      ) : (
        <ul className="mt-6 space-y-6">
          {shown.map((thread) => (
            <ThreadRow
              key={thread.id}
              courseId={courseId}
              thread={thread}
              focus={focusId === thread.id}
              hidePathChips={hidePathChips}
              preview={preview}
            />
          ))}
        </ul>
      )}
    </ChartCard>
  );
}

function ReplyComposer({
  initial,
  draft,
  onChange,
  onSubmit,
  onCancel,
  isPending,
  nested = false,
}: {
  initial: string;
  draft: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
  isPending: boolean;
  nested?: boolean;
}) {
  return (
    <div className={cn('flex items-start gap-2.5', nested ? 'mt-2 pl-4' : 'mt-3')}>
      <span
        className={cn(
          'grid shrink-0 place-items-center rounded-full bg-[var(--chip)] font-mono font-bold text-[var(--accent)]',
          nested ? 'h-6 w-6 text-[10px]' : 'h-7 w-7 text-[11px]',
        )}
      >
        {initial}
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <Textarea
          rows={2}
          placeholder="Tulis balasan…"
          value={draft}
          onChange={(e) => onChange(e.target.value)}
        />
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" size="sm" className="text-xs" onClick={onCancel}>
            Batal
          </Button>
          <Button
            onClick={onSubmit}
            disabled={isPending || draft.trim().length < 2}
            size="sm"
            className="text-xs"
          >
            {isPending ? 'Mengirim…' : 'Balas'}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ThreadRow({
  courseId,
  thread,
  focus = false,
  hidePathChips = false,
  preview = false,
}: {
  courseId: string;
  thread: DiscussionThreadDto;
  /** Disorot sementara (mis. dibuka dari notifikasi). */
  focus?: boolean;
  /** Sembunyikan chip jalur ./diskusi/... (tampilan Tanya Jawab mentor). */
  hidePathChips?: boolean;
  preview?: boolean;
}) {
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const [replyTarget, setReplyTarget] = useState<'root' | string | null>(null);
  const [repliesOpen, setRepliesOpen] = useState(true);
  const [draft, setDraft] = useState('');
  const refresh = () => qc.invalidateQueries({ queryKey: ['discussions', courseId] });

  const reply = useMutation({
    mutationFn: () =>
      replyDiscussion(
        thread.id,
        draft,
        replyTarget && replyTarget !== 'root' ? replyTarget : undefined,
      ),
    onSuccess: () => {
      setDraft('');
      setReplyTarget(null);
      setRepliesOpen(true);
      refresh();
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const delThread = useMutation({
    mutationFn: () => deleteDiscussion(thread.id),
    onSuccess: refresh,
  });
  const delReply = useMutation({
    mutationFn: (replyId: string) => deleteDiscussionReply(thread.id, replyId),
    onSuccess: refresh,
  });

  const flatReplies = useMemo(
    () => flattenReplyTree(thread.author.name, thread.replies),
    [thread.author.name, thread.replies],
  );
  const viewerInitial = (user?.name ?? 'S').slice(0, 1).toUpperCase();
  const rootSlug = toPathSlug(thread.author.name);

  return (
    <li
      id={`diskusi-thread:${thread.id}`}
      className={cn(
        'rounded-lg py-1 transition-colors duration-500',
        focus && 'bg-[var(--chip)] ring-1 ring-[var(--accent)]',
      )}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--chip)] font-mono text-xs font-bold text-[var(--accent)]">
          {thread.author.name.slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="truncate text-sm font-bold">{thread.author.name}</span>
              <span className="font-mono text-[11px] text-[var(--fg-soft)]">@{rootSlug}</span>
              <AuthorBadge role={thread.author.role} />
              {thread.replies.length > 0 && (
                <span className="shrink-0 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-emerald-600">
                  ✓ Terjawab
                </span>
              )}
              <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--fg-soft)]">
                · {relTime(thread.createdAt)}
              </span>
              {!hidePathChips && (
                <code className="rounded bg-[var(--chip)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--fg-soft)]">
                  ./diskusi/{toPathSlug(thread.author.name)}
                </code>
              )}
            </div>
            {!preview && (thread.canDelete || user?.role === 'admin' || user?.id === thread.author.id) && (
              <button
                onClick={() => delThread.mutate()}
                disabled={delThread.isPending}
                className="shrink-0 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--stamp)] underline"
              >
                hapus
              </button>
            )}
          </div>

          <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-[var(--fg)]">
            {thread.body}
          </p>

          {(!preview || thread.replies.length > 0) && (
            <div className="mt-2.5 flex flex-wrap items-center gap-3">
              {!preview && (
                <button
                  onClick={() => {
                    setReplyTarget('root');
                    setDraft('');
                  }}
                  className="rounded-full px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--accent)] transition hover:bg-[var(--chip)]"
                >
                  + Jawab{thread.replies.length > 0 ? ` (${thread.replies.length})` : ''}
                </button>
              )}
              {thread.replies.length > 0 && (
                <button
                  onClick={() => setRepliesOpen((v) => !v)}
                  className="rounded-full px-2.5 py-1 text-xs font-semibold text-[var(--accent)] transition hover:bg-[var(--chip)]"
                >
                  {repliesOpen
                    ? `▴ Sembunyikan balasan (${thread.replies.length})`
                    : `▾ ${thread.replies.length} balasan`}
                </button>
              )}
            </div>
          )}

          {replyTarget === 'root' && (
            <ReplyComposer
              initial={viewerInitial}
              draft={draft}
              onChange={setDraft}
              onSubmit={() => reply.mutate()}
              onCancel={() => {
                setReplyTarget(null);
                setDraft('');
              }}
              isPending={reply.isPending}
            />
          )}

          {repliesOpen && flatReplies.length > 0 && (
            <ul className="mt-2 space-y-1">
              {flatReplies.map(
                ({ reply: r, parentReply, treePrefix, bodyPrefix, treeFullPath }) => (
                  <li key={r.id} className="py-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span
                          aria-label={`tree branch ${treeFullPath}`}
                          className="select-none whitespace-pre font-mono text-xs font-bold leading-none tabular-nums text-[var(--accent)]"
                        >
                          {treePrefix}
                        </span>
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--chip)] font-mono text-[10px] font-bold text-[var(--accent)]">
                          {r.authorName.slice(0, 1).toUpperCase()}
                        </span>
                        <span className="text-xs font-bold">{r.authorName}</span>
                        {r.authorRole && r.authorRole !== 'student' && (
                          <Stamp tone={r.authorRole === 'mentor' ? 'info' : 'terbit'}>
                            {r.authorRole === 'mentor' ? 'Mentor' : 'Admin'}
                          </Stamp>
                        )}
                        <span className="font-mono text-[10px] uppercase text-[var(--fg-soft)]">
                          · {relTime(r.createdAt)}
                        </span>
                        {!hidePathChips && (
                          <code className="rounded bg-[var(--chip)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--fg-soft)]">
                            {treeFullPath}
                          </code>
                        )}
                      </div>
                      {!preview && (r.canDelete || user?.role === 'admin' || user?.id === r.userId) && (
                        <button
                          onClick={() => delReply.mutate(r.id)}
                          disabled={delReply.isPending}
                          className="shrink-0 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--stamp)] underline"
                        >
                          hapus
                        </button>
                      )}
                    </div>

                    <p className="mt-1 flex items-baseline gap-1.5 text-sm leading-snug text-[var(--fg)]">
                      <span
                        aria-hidden
                        className="select-none whitespace-pre font-mono text-xs font-bold leading-none tabular-nums text-[var(--accent)]/45"
                      >
                        {bodyPrefix}
                      </span>
                      <span>
                        {parentReply && (
                          <span className="mr-1.5 font-mono text-xs font-semibold text-[var(--accent)]">
                            @{toPathSlug(parentReply.authorName)}
                          </span>
                        )}
                        <span>{r.body}</span>
                      </span>
                    </p>

                    {!preview && (
                      <div className="mt-1 flex items-center gap-1.5">
                        <span
                          aria-hidden
                          className="select-none whitespace-pre font-mono text-xs font-bold leading-none tabular-nums text-[var(--accent)]/45"
                        >
                          {bodyPrefix}
                        </span>
                        <button
                          onClick={() => {
                            setReplyTarget(r.id);
                            setDraft('');
                          }}
                          className="rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--fg-soft)] transition hover:bg-[var(--chip)] hover:text-[var(--accent)]"
                        >
                          Balas komentar
                        </button>
                      </div>
                    )}

                    {replyTarget === r.id && (
                      <ReplyComposer
                        initial={viewerInitial}
                        draft={draft}
                        onChange={setDraft}
                        onSubmit={() => reply.mutate()}
                        onCancel={() => {
                          setReplyTarget(null);
                          setDraft('');
                        }}
                        isPending={reply.isPending}
                        nested
                      />
                    )}
                  </li>
                ),
              )}
            </ul>
          )}
        </div>
      </div>
    </li>
  );
}
