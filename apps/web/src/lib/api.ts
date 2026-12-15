import axios, { AxiosError, CanceledError, type AxiosRequestConfig } from 'axios';
import type {
  CourseCard,
  CategoryDto,
  SafeUser,
  EnrollmentDetail,
  LearnLectureDto,
  ProgressReport,
  QuizAttemptResult,
  CertificateDto,
  VerifyResult,
  PaymentResult,
  PaymentRow,
  ReviewDto,
} from './types.js';

export const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

export async function requestPasswordReset(
  email: string,
): Promise<{ challengeId: string; message: string }> {
  const { data } = await api.post('/auth/password/forgot', { email });
  return data;
}

export async function verifyPasswordResetCode(input: {
  email: string;
  challengeId: string;
  code: string;
}): Promise<void> {
  await api.post('/auth/password/reset/verify', input);
}

export async function resetPassword(input: {
  email: string;
  challengeId: string;
  code: string;
  newPassword: string;
}): Promise<void> {
  await api.post('/auth/password/reset', input);
}

let onAuthFailed: (() => void) | null = null;
let accessToken: string | null = null;
let authGeneration = 0;
let idleExpiryTimer: ReturnType<typeof setTimeout> | undefined;
let idleExpiresAt = 0;
let lastActivityAt = 0;
let lastReportedActivityAt = 0;
let lastActivityAttemptAt = 0;

export function recordSessionActivity() {
  checkIdleSession();
  if (accessToken) {
    lastActivityAt = Date.now();
    reportActivity();
  }
}

async function refreshSessionToken() {
  refreshInFlight ??= api
    .post('/auth/refresh', undefined, {
      headers: { 'X-Session-Activity': lastActivityAt > lastReportedActivityAt ? '1' : '0' },
    })
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

function checkIdleSession() {
  if (accessToken && idleExpiresAt && Date.now() >= idleExpiresAt) {
    setAccessToken(null);
    onAuthFailed?.();
  }
}

function scheduleIdleExpiry(token: string | null) {
  clearTimeout(idleExpiryTimer);
  idleExpiresAt = 0;
  try {
    const payload = JSON.parse(
      atob(token!.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')),
    );
    if (Number.isFinite(payload.idleExpiresAt)) idleExpiresAt = payload.idleExpiresAt * 1000;
  } catch {
    /* Token mock/non-JWT: API tetap memvalidasi token. */
  }
  if (idleExpiresAt)
    idleExpiryTimer = setTimeout(checkIdleSession, Math.max(0, idleExpiresAt - Date.now()));
}
if (typeof window !== 'undefined') window.addEventListener('focus', checkIdleSession);
if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', checkIdleSession);
if (typeof window !== 'undefined') {
  for (const event of ['pointerdown', 'keydown', 'scroll', 'touchstart']) {
    window.addEventListener(event, recordSessionActivity, { passive: true });
  }
  // Pemutaran video juga merupakan aktivitas; polling API sendiri tidak dihitung.
  document.addEventListener(
    'timeupdate',
    (event) => {
      if (event.target instanceof HTMLMediaElement && !event.target.paused) recordSessionActivity();
    },
    true,
  );
  setInterval(reportActivity, 60_000);
}
function reportActivity() {
  checkIdleSession();
  if (
    !accessToken ||
    !idleExpiresAt ||
    lastActivityAt <= lastReportedActivityAt ||
    Date.now() - lastActivityAt > 120_000 ||
    Date.now() - lastActivityAttemptAt < 60_000
  )
    return;
  lastActivityAttemptAt = Date.now();
  const generation = authGeneration;
  const reported = lastActivityAt;
  void refreshSessionToken()
    .then((response) => {
      if (generation !== authGeneration) return;
      accessToken = (response as { data: AuthPayload }).data.accessToken;
      scheduleIdleExpiry(accessToken);
      lastReportedActivityAt = reported;
    })
    .catch(() => {
      /* Coba lagi saat aktivitas berikutnya. */
    });
}
type ScopedRequest = AxiosRequestConfig & { _retried?: boolean; _authGeneration?: number };

export function setAccessToken(token: string | null): void {
  authGeneration++;
  accessToken = token;
  scheduleIdleExpiry(token);
  if (token) lastActivityAt = Date.now();
  else {
    lastActivityAt = 0;
    lastReportedActivityAt = 0;
  }
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAuthFailedHandler(handler: (() => void) | null): void {
  onAuthFailed = handler;
}

api.interceptors.request.use((config) => {
  (config as ScopedRequest)._authGeneration = authGeneration;
  const url = config.url ?? '';
  const isExternal = /^(?:[a-z][a-z\d+.-]*:)?\/\//i.test(url);
  if (accessToken && !isExternal) {
    config.headers = config.headers ?? {};
    (config.headers as Record<string, string>)['Authorization'] = `Bearer ${accessToken}`;
  }
  return config;
});

let refreshInFlight: Promise<unknown> | null = null;

api.interceptors.response.use(
  (res) => {
    if ((res.config as ScopedRequest)._authGeneration !== authGeneration)
      throw new CanceledError('Sesi akun berubah');
    return res;
  },
  async (error: AxiosError) => {
    const original = error.config as ScopedRequest | undefined;
    if (original && original._authGeneration !== authGeneration)
      throw new CanceledError('Sesi akun berubah');
    if (
      error.response?.status === 401 &&
      original &&
      !original._retried &&
      !original.url?.includes('/auth/')
    ) {
      original._retried = true;
      try {
        const pendingRefresh = refreshSessionToken();
        const res = (await pendingRefresh) as { data: { accessToken: string; user: SafeUser } };
        if (original._authGeneration !== authGeneration)
          throw new CanceledError('Sesi akun berubah');
        accessToken = res.data.accessToken;
        scheduleIdleExpiry(accessToken);
        lastReportedActivityAt = lastActivityAt;
        return api.request(original);
      } catch {
        if (original._authGeneration === authGeneration) onAuthFailed?.();
      }
    }
    throw error;
  },
);

/* ===== Auth ===== */

export interface AuthPayload {
  user: SafeUser;
  accessToken: string;
  accessTokenExpiresIn: number;
}

export interface EmailVerificationPayload {
  requiresEmailVerification: true;
  challengeId: string;
  email: string;
  expiresAt: string;
  resendAvailableAt: string;
}

export type SignInPayload = AuthPayload | EmailVerificationPayload;

let googleConfigInFlight: Promise<{ clientId: string | null; nonce: string | null }> | null = null;
export function googleConfig(): Promise<{ clientId: string | null; nonce: string | null }> {
  googleConfigInFlight ??= api
    .get('/auth/google')
    .then(({ data }) => data)
    .finally(() => {
      googleConfigInFlight = null;
    });
  return googleConfigInFlight;
}

export async function loginWithGoogle(
  credential: string,
  mode: 'login' | 'register' = 'login',
): Promise<SignInPayload> {
  const { data } = await api.post<SignInPayload>('/auth/google', { credential, mode });
  return data;
}

export async function verifyEmailCode(challengeId: string, code: string): Promise<AuthPayload> {
  const { data } = await api.post<AuthPayload>('/auth/email/verify', { challengeId, code });
  return data;
}

export async function resendEmailCode(challengeId: string): Promise<EmailVerificationPayload> {
  const { data } = await api.post<EmailVerificationPayload>('/auth/email/resend', { challengeId });
  return data;
}

export async function register(input: {
  name: string;
  email: string;
  password: string;
  role: 'student';
  otp?: string;
}): Promise<SignInPayload> {
  const { data } = await api.post<SignInPayload>('/auth/register', input);
  return data;
}

export async function sendRegisterOtp(input: {
  email: string;
  name?: string;
}): Promise<{ success: boolean; message: string }> {
  const { data } = await api.post<{ success: boolean; message: string }>(
    '/auth/register/send-otp',
    input,
  );
  return data;
}

export async function login(input: { email: string; password: string }): Promise<AuthPayload> {
  const { data } = await api.post<AuthPayload>('/auth/login', input);
  return data;
}

export async function authRefresh(): Promise<AuthPayload | null> {
  try {
    const { data } = await api.post<AuthPayload>('/auth/refresh');
    return data;
  } catch {
    return null;
  }
}

export async function logout(): Promise<void> {
  await api.post('/auth/logout');
}

export async function me(): Promise<SafeUser> {
  const { data } = await api.get<SafeUser>('/auth/me');
  return data;
}

/* ===== SSO ekosistem (AI Tools & aplikasi domain lain) ===== */

export interface SsoTokenResult {
  token: string;
  expiresAt: string;
  appId: string;
  redirectUrl: string;
}

/** Token sekali-pakai (60 detik) untuk membawa sesi ke aplikasi ekosistem. */
export async function createSsoToken(): Promise<SsoTokenResult> {
  const { data } = await api.post<SsoTokenResult>('/auth/sso/token');
  return data;
}

export async function updateMe(patch: {
  name?: string;
  bio?: string;
  avatarUrl?: string;
}): Promise<SafeUser> {
  const { data } = await api.patch<SafeUser>('/users/me', patch);
  return data;
}

/* ===== Katalog ===== */

export interface CatalogQuery {
  q?: string;
  categoryId?: string;
  freeOnly?: boolean;
  difficulty?: string;
  language?: string;
  featured?: boolean;
  page?: number;
  limit?: number;
  sort?: 'newest' | 'popular';
}

export interface PagedCourses {
  facets?: { categories: Array<{ id: string; count: number }>; free: number };
  items: CourseCard[];
  total: number;
  page: number;
  limit: number;
}

export async function listCatalog(query: CatalogQuery): Promise<PagedCourses> {
  const { data } = await api.get<PagedCourses>('/courses', { params: query });
  return data;
}

export async function searchCatalog(query: CatalogQuery): Promise<PagedCourses> {
  const { data } = await api.get<PagedCourses>('/search/courses', { params: query });
  return data;
}

export async function listCategories(): Promise<CategoryDto[]> {
  const { data } = await api.get<CategoryDto[]>('/categories');
  return data;
}

export interface ContactMessagePayload {
  name: string;
  email: string;
  organization?: string;
  topic: string;
  message: string;
}

/** Form publik "Butuh bantuan?" / Hubungi Kami — disimpan ke database & diteruskan ke tim. */
export async function sendContactMessage(payload: ContactMessagePayload): Promise<void> {
  await api.post('/contact', payload);
}

export interface CourseDetailResponse {
  course: CourseCard & {
    promoVideoUrl?: string;
    description: string;
    learnings: string[];
    requirements: string[];
    mentor: { id: string; name: string; bio: string };
    category: { id: string; name: string; slug: string } | null;
    thumbnailKey?: string;
  };
  curriculum: CourseDetailSection[];
}

export interface CourseDetailLecture {
  id: string;
  title: string;
  type: 'video' | 'article' | 'quiz' | 'file' | 'discussion';
  order: number;
  durationSec: number;
  hasVideo: boolean;
  subSectionId?: string;
  isPreview?: boolean;
}

export interface CourseDetailSubSection {
  id: string;
  title: string;
  order: number;
  lectures: CourseDetailLecture[];
}

export interface CourseDetailSection {
  id: string;
  title: string;
  order: number;
  /** Materi langsung di bab (tanpa sub-bab). */
  lectures: CourseDetailLecture[];
  subsections: CourseDetailSubSection[];
}

export interface LecturePreview {
  id: string;
  title: string;
  type: 'video' | 'article' | 'file' | 'discussion';
  videoUrl?: string;
  body?: string;
  /** URL pratinjau inline (Content-Disposition: inline). */
  previewUrl?: string;
  /** URL unduh (Content-Disposition: attachment) — hanya ada bila diizinkan mentor. */
  downloadUrl?: string;
  materialDownloadable?: boolean;
  materialName?: string;
  expiresIn?: number;
}

export async function courseDetail(slug: string): Promise<CourseDetailResponse> {
  const { data } = await api.get<CourseDetailResponse>(`/courses/${slug}`);
  return data;
}

export async function enroll(courseId: string): Promise<EnrollmentDetail> {
  const { data } = await api.post<EnrollmentDetail>('/enrollments', { courseId });
  return data;
}

export async function createPayment(courseId: string, couponCode?: string): Promise<PaymentResult> {
  const { data } = await api.post<PaymentResult>('/payments/create', {
    courseId,
    ...(couponCode ? { couponCode } : {}),
  });
  return data;
}

/** Sinkronisasi realtime: cek status satu pesanan langsung ke Midtrans via API. */
export async function syncOrder(orderId: string): Promise<PaymentRow> {
  const { data } = await api.post<PaymentRow>('/payments/sync-order', { orderId });
  return data;
}

/** Sinkronisasi realtime semua pesanan pending suatu course (halaman detail course). */
export async function syncCoursePayments(courseId: string): Promise<PaymentRow[]> {
  const { data } = await api.post<PaymentRow[]>('/payments/sync-course', { courseId });
  return data;
}

/* ===== Belajar ===== */

export interface MyEnrollment {
  enrollment: EnrollmentDetail;
  course: {
    id: string;
    title: string;
    slug: string;
    status?: string;
    price: number;
    currency: string;
    thumbnailKey?: string;
    mentorId: string;
    lectureCount: number;
  };
}

export async function myEnrollments(
  page = 1,
  limit = 20,
): Promise<{ items: MyEnrollment[]; total: number }> {
  const { data } = await api.get<{ items: MyEnrollment[]; total: number }>('/enrollments/me', {
    params: { page, limit },
  });
  return data;
}

export async function myEnrollment(courseId: string): Promise<EnrollmentDetail> {
  const { data } = await api.get<EnrollmentDetail>(`/enrollments/${courseId}`);
  return data;
}

export async function getProgress(
  courseId: string,
): Promise<ProgressReport & { lectureIds: string[]; positions: Record<string, number> }> {
  const { data } = await api.get<
    ProgressReport & { lectureIds: string[]; positions: Record<string, number> }
  >(`/enrollments/${courseId}/progress`);
  return data;
}

export async function savePosition(
  courseId: string,
  lectureId: string,
  positionSec: number,
  video?: { durationSec: number; finished: boolean },
): Promise<{ saved: boolean }> {
  const { data } = await api.post<{ saved: boolean }>(
    `/enrollments/${courseId}/lectures/${lectureId}/position`,
    { positionSec, ...video },
  );
  return data;
}

export async function lecturePreview(slug: string, lectureId: string): Promise<LecturePreview> {
  const { data } = await api.get<LecturePreview>(`/courses/${slug}/lectures/${lectureId}/preview`);
  return data;
}

export async function markComplete(courseId: string, lectureId: string): Promise<ProgressReport> {
  const { data } = await api.post<ProgressReport>(`/enrollments/${courseId}/progress`, {
    lectureId,
  });
  return data;
}

export async function learningCourse(courseId: string): Promise<CourseDetailResponse> {
  const { data } = await api.get<CourseDetailResponse>(`/learning/${courseId}`);
  return data;
}

export async function learningLecture(
  courseId: string,
  lectureId: string,
): Promise<LearnLectureDto> {
  const { data } = await api.get<LearnLectureDto>(`/learning/${courseId}/lectures/${lectureId}`);
  return data;
}

export async function attemptQuiz(
  courseId: string,
  lectureId: string,
  answers: Array<number | string>,
): Promise<QuizAttemptResult> {
  const { data } = await api.post<QuizAttemptResult>(
    `/learning/${courseId}/lectures/${lectureId}/quiz-attempt`,
    { answers },
  );
  return data;
}

export async function myPayments(): Promise<{ items: PaymentRow[]; total: number }> {
  const { data } = await api.get<{ items: PaymentRow[]; total: number }>('/payments/me');
  return data;
}

export async function downloadInvoice(orderId: string, invoiceNumber: string): Promise<void> {
  const { data } = await api.get<Blob>(`/invoices/${encodeURIComponent(orderId)}/pdf`, {
    responseType: 'blob',
  });
  const url = URL.createObjectURL(data);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${invoiceNumber}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface MyReviewRow {
  id: string;
  courseId: string;
  courseTitle: string;
  courseSlug: string;
  rating: number;
  review?: string;
  createdAt?: string;
}

export async function myReviews(): Promise<MyReviewRow[]> {
  const { data } = await api.get<MyReviewRow[]>('/reviews/mine');
  return data;
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<{ success: boolean }> {
  const { data } = await api.patch('/auth/password', { currentPassword, newPassword });
  return data;
}

export async function myCertificates(
  page = 1,
  limit = 20,
): Promise<{ items: CertificateDto[]; total: number }> {
  const { data } = await api.get<{ items: CertificateDto[]; total: number }>('/certificates/me', {
    params: { page, limit },
  });
  return data;
}

export async function verifyCertificate(code: string): Promise<VerifyResult> {
  const { data } = await api.get<VerifyResult>('/certificates/verify', { params: { code } });
  return data;
}

export async function createReview(
  courseId: string,
  rating: number,
  review?: string,
): Promise<ReviewDto> {
  const { data } = await api.post<ReviewDto>('/reviews', { courseId, rating, review });
  return data;
}

export async function listReviews(
  courseId: string,
  page = 1,
  limit = 20,
): Promise<{ items: ReviewDto[]; total: number }> {
  const { data } = await api.get<{ items: ReviewDto[]; total: number }>(
    `/reviews/course/${courseId}`,
    { params: { page, limit } },
  );
  return data;
}

/* Ulasan & peserta lintas kursus milik mentor (halaman global panel mentor). */
export interface MentorReviewRow extends ReviewDto {
  courseTitle: string;
  courseSlug: string;
}
export async function listMentorReviews(page = 1, limit = 50) {
  const { data } = await api.get<{
    items: MentorReviewRow[];
    total: number;
    page: number;
    limit: number;
  }>('/reviews/mentor', { params: { page, limit } });
  return data;
}
export interface MentorParticipantRow {
  enrollmentId: string;
  courseId: string;
  courseTitle: string;
  userId: string;
  userName: string;
  percent: number;
  completedAt?: string;
  enrolledAt?: string;
}
export async function listMentorParticipants(): Promise<MentorParticipantRow[]> {
  const { data } = await api.get<MentorParticipantRow[]>('/enrollments/mentor/participants');
  return data;
}

export async function deleteReview(id: string): Promise<void> {
  await api.delete(`/reviews/${id}`);
}

export async function replyReview(id: string, reply: string): Promise<ReviewDto> {
  const { data } = await api.post<ReviewDto>(`/reviews/${id}/reply`, { reply });
  return data;
}

export async function issueCertificate(courseId: string): Promise<CertificateDto> {
  const { data } = await api.post<CertificateDto>('/certificates/issue', { courseId });
  return data;
}

export async function presignUpload(input: {
  kind: 'video' | 'thumbnail' | 'avatar' | 'material' | 'attachment' | 'image';
  filename: string;
  contentType: string;
  size: number;
}): Promise<{ key: string; url: string; expiresIn: number }> {
  const { data } = await api.post('/media/presign-upload', input);
  return data;
}

/* ===== Diskusi ===== */

export interface DiscussionReplyDto {
  id: string;
  body: string;
  parentReplyId?: string;
  createdAt?: string;
  userId: string;
  authorName: string;
  /** Role penulis balasan ('student' | 'mentor' | 'admin') untuk badge. */
  authorRole?: string;
  /** Viewer boleh menghapus balasan ini (penulis / admin saja). */
  canDelete?: boolean;
}

export interface DiscussionThreadDto {
  id: string;
  courseId: string;
  lectureId?: string;
  body: string;
  createdAt?: string;
  /** Viewer boleh menghapus thread ini (penulis / admin saja). */
  canDelete?: boolean;
  author: { id: string; name: string; role: string };
  replies: DiscussionReplyDto[];
}

export async function listDiscussions(
  courseId: string,
): Promise<{ items: DiscussionThreadDto[]; total: number }> {
  const { data } = await api.get(`/discussions/course/${courseId}`, { params: { limit: 50 } });
  return data;
}

export async function createDiscussion(
  courseId: string,
  body: string,
  lectureId?: string,
): Promise<DiscussionThreadDto> {
  const { data } = await api.post<{ item: DiscussionThreadDto }>(
    `/discussions/course/${courseId}`,
    { body, lectureId },
  );
  return data.item;
}

export async function replyDiscussion(
  threadId: string,
  body: string,
  parentReplyId?: string,
): Promise<DiscussionThreadDto> {
  const { data } = await api.post<{ item: DiscussionThreadDto }>(
    `/discussions/thread/${threadId}/replies`,
    { body, ...(parentReplyId ? { parentReplyId } : {}) },
  );
  return data.item;
}

export async function deleteDiscussion(threadId: string): Promise<void> {
  await api.delete(`/discussions/thread/${threadId}`);
}

export async function deleteDiscussionReply(
  threadId: string,
  replyId: string,
): Promise<DiscussionThreadDto> {
  const { data } = await api.delete<{ item: DiscussionThreadDto }>(
    `/discussions/thread/${threadId}/replies/${replyId}`,
  );
  return data.item;
}

/* ===== Tanya Jawab (dashboard mentor) ===== */

export interface MentorQuestionDto {
  id: string;
  courseId: string;
  courseTitle: string;
  lectureId?: string;
  lectureTitle?: string;
  body: string;
  createdAt?: string;
  author: { id: string; name: string; role: string };
  replyCount: number;
}

export const listMentorQuestions = async (limit = 50): Promise<MentorQuestionPage> =>
  (await api.get<MentorQuestionPage>('/discussions/mentor/unanswered', { params: { limit } })).data;

export const countMentorUnansweredQuestions = async (): Promise<number> =>
  (await api.get<{ count: number }>('/discussions/mentor/unanswered-count')).data.count;

export interface MentorQuestionPage {
  items: MentorQuestionDto[];
  total: number;
}

/* ===== Mentor ===== */

export interface MentorLectureSummary {
  id: string;
  title: string;
  type: 'video' | 'article' | 'quiz' | 'file' | 'discussion';
  order: number;
  durationSec: number;
  hasVideo: boolean;
  subSectionId?: string;
  isPreview?: boolean;
  contentBody?: string;
  videoKey?: string;
  materialKey?: string;
  materialName?: string;
  materialDownloadable?: boolean;
}

export interface MentorSubSection {
  id: string;
  title: string;
  order: number;
  lectures: MentorLectureSummary[];
}

export interface MentorCourseSection {
  id: string;
  title: string;
  order: number;
  lectures: MentorLectureSummary[];
  subsections: MentorSubSection[];
}

export interface MentorCourseCard {
  id: string;
  title: string;
  slug: string;
  status: string;
  price: number;
  isFree: boolean;
  difficulty?: string;
  language?: string;
  studentsCount: number;
  mentorName: string;
  categoryName: string;
  summary?: string;
  thumbnailUrl?: string;
  featured?: boolean;
  rejectionNote?: string;
}

export interface MentorCourseDetail {
  course: MentorCourseCard & {
    description: string;
    summary: string;
    learnings: string[];
    requirements: string[];
    thumbnailKey?: string;
    promoVideoKey?: string;
    certificateTemplate?: CertificateTemplateConfig | null;
  };
  curriculum: MentorCourseSection[];
}

/** Template sertifikat — semua posisi dalam PERSEN (0-100) terhadap desain. */
export interface CertificateTemplateConfig {
  imageKey: string;
  namePos: { x: number; y: number };
  codePos: { x: number; y: number };
  nameFontSize?: number;
  codeFontSize?: number;
}

export interface CourseUpsertPayload {
  title?: string;
  categoryId?: string;
  summary?: string;
  description?: string;
  price?: number;
  difficulty?: 'beginner' | 'intermediate' | 'advanced';
  language?: 'id' | 'en';
  learnings?: string[];
  requirements?: string[];
  thumbnailKey?: string;
  promoVideoKey?: string;
}

export interface QuizQuestionInput {
  prompt: string;
  type?: 'mcq' | 'essay';
  options?: string[];
  answerIndex?: number;
}

export interface QuizSetPayload {
  passScore: number;
  maxAttempts: number;
  questions: QuizQuestionInput[];
  /** Tampilkan penanda benar/salah + kunci MCQ ke siswa setelah submit. */
  showAnswers?: boolean;
}

const post = <T>(path: string, body?: unknown) => api.post<T>(path, body ?? {});
const patch = <T>(path: string, body?: unknown) => api.patch<T>(path, body ?? {});

export async function listMentorCourses(
  status?: 'draft' | 'pending_review' | 'published' | 'rejected' | 'archived',
): Promise<{ items: MentorCourseCard[]; total: number }> {
  const { data } = await api.get<{ items: MentorCourseCard[]; total: number }>('/mentor/courses', {
    params: status ? { status } : undefined,
  });
  return data;
}

export async function mentorCourseDetail(id: string): Promise<MentorCourseDetail> {
  const { data } = await api.get<MentorCourseDetail>(`/mentor/courses/${id}`);
  return data;
}

export const createMentorCourse = (p: CourseUpsertPayload) =>
  post<{ course: { id: string; slug: string } }>('/mentor/courses', p);
export const updateMentorCourse = (id: string, p: CourseUpsertPayload) =>
  patch<{ course: MentorCourseCard }>(`/mentor/courses/${id}`, p);
export const submitMentorCourse = (id: string) =>
  post<{ status: string }>(`/mentor/courses/${id}/submit`);

/* Checklist kelengkapan kursus ala Udemy: harus lengkap sebelum diajukan review. */
export interface CourseCompletenessItem {
  key: string;
  label: string;
  done: boolean;
}
export interface CourseCompleteness {
  items: CourseCompletenessItem[];
  ready: boolean;
}
export const getCourseCompleteness = async (id: string): Promise<CourseCompleteness> =>
  (await api.get<CourseCompleteness>(`/mentor/courses/${id}/completeness`)).data;
export const archiveMentorCourse = (id: string) =>
  post<{ status: string }>(`/mentor/courses/${id}/archive`);
export const unarchiveMentorCourse = (id: string) =>
  post<{ status: string }>(`/mentor/courses/${id}/unarchive`);
export const setCertificateTemplate = (id: string, body: CertificateTemplateConfig) =>
  api
    .put<{ certificateTemplate: CertificateTemplateConfig | null }>(
      `/mentor/courses/${id}/certificate-template`,
      body,
    )
    .then((r) => r.data);
export const clearCertificateTemplate = (id: string) =>
  api
    .delete<{ certificateTemplate: null }>(`/mentor/courses/${id}/certificate-template`)
    .then((r) => r.data);
export const addSection = (courseId: string, body: { title: string }) =>
  post<{ id: string; title: string; order: number }>(`/mentor/courses/${courseId}/sections`, body);
export const renameSection = (sectionId: string, body: { title?: string; order?: number }) =>
  patch<{ id: string }>(`/mentor/courses/sections/${sectionId}`, body);
export const removeSection = (sectionId: string) =>
  api.delete<{ success: boolean }>(`/mentor/courses/sections/${sectionId}`);
export const addSubSection = (sectionId: string, body: { title: string }) =>
  post<{ id: string; title: string; order: number }>(
    `/mentor/courses/sections/${sectionId}/subsections`,
    body,
  );
export const renameSubSection = (subSectionId: string, body: { title?: string; order?: number }) =>
  patch<{ id: string }>(`/mentor/courses/subsections/${subSectionId}`, body);
export const removeSubSection = (subSectionId: string) =>
  api.delete<{ success: boolean }>(`/mentor/courses/subsections/${subSectionId}`);
export const addLecture = (
  sectionId: string,
  body: {
    title: string;
    type: 'video' | 'article' | 'file' | 'discussion';
    subSectionId?: string;
    contentBody?: string;
    videoKey?: string;
    materialKey?: string;
    materialName?: string;
    materialDownloadable?: boolean;
    durationSec?: number;
    isPreview?: boolean;
  },
) =>
  post<{ id: string; title: string; type: string; order: number }>(
    `/mentor/courses/sections/${sectionId}/lectures`,
    body,
  );
export const updateLecture = (
  lectureId: string,
  body: {
    title?: string;
    contentBody?: string;
    videoKey?: string;
    materialKey?: string;
    materialName?: string;
    materialDownloadable?: boolean;
    durationSec?: number;
    isPreview?: boolean;
    order?: number;
  },
) => patch<{ id: string }>(`/mentor/courses/lectures/${lectureId}`, body);
export const removeLecture = (lectureId: string) =>
  api.delete<{ success: boolean }>(`/mentor/courses/lectures/${lectureId}`);
export const setQuizData = (lectureId: string, body: QuizSetPayload) =>
  post<{ id: string; type: string }>(`/mentor/courses/lectures/${lectureId}/quiz`, body);
export const getQuizData = async (lectureId: string): Promise<QuizSetPayload | null> => {
  const { data } = await api.get<{ quiz: QuizSetPayload | null }>(
    `/mentor/courses/lectures/${lectureId}/quiz`,
  );
  return data.quiz;
};

/* ===== Admin ===== */

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  role: 'student' | 'mentor' | 'admin';
  isActive: boolean;
  createdAt: string;
}

export async function adminListUsers(query: {
  role?: string;
  q?: string;
  page?: number;
  limit?: number;
}): Promise<{ items: AdminUserRow[]; total: number; page: number; limit: number }> {
  const { data } = await api.get('/users', { params: query });
  return data;
}

export async function adminUpdateUser(
  id: string,
  patch: { role?: 'student' | 'mentor' | 'admin'; isActive?: boolean },
): Promise<AdminUserRow> {
  const { data } = await api.patch(`/users/${id}`, patch);
  return data;
}

/** Admin membuat akun baru (utamanya mentor) — registrasi publik tidak menyediakan peran mentor. */
export async function adminCreateUser(body: {
  name: string;
  email: string;
  password: string;
  role: 'student' | 'mentor';
}): Promise<AdminUserRow> {
  const { data } = await api.post('/users', body);
  return data;
}

export interface AdminPaymentRow {
  courseId: string;
  invoiceNumber?: string;
  id: string;
  orderId: string;
  grossAmount: number;
  status: string;
  paymentType?: string;
  settledAt?: string;
  createdAt?: string;
  user?: { id: string; name: string; email: string };
  courseTitle?: string;
}

export async function adminListPayments(query: {
  status?: string;
  q?: string;
  page?: number;
  limit?: number;
}): Promise<{ items: AdminPaymentRow[]; total: number }> {
  const { data } = await api.get('/admin/payments', { params: query });
  return data;
}

export async function adminListCourses(query: {
  status?: string;
  q?: string;
  page?: number;
  limit?: number;
  mentorId?: string;
}): Promise<{ items: MentorCourseCard[]; total: number }> {
  const { data } = await api.get('/admin/courses', { params: query });
  return data;
}

export const adminApproveCourse = (id: string) =>
  post<{ success: boolean }>(`/admin/courses/${id}/approve`);
export const adminRejectCourse = (id: string, note: string) =>
  post<{ success: boolean }>(`/admin/courses/${id}/reject`, { note });
export const setCourseFeatured = (id: string, featured: boolean) =>
  post<{ success: boolean }>(`/admin/courses/${id}/featured`, { featured });
export const adminCreateCategory = (name: string, description = '') =>
  post<{ id: string; name: string; slug: string }>('/admin/categories', { name, description });
export const adminDeleteCategory = (id: string) =>
  api.delete<{ success: boolean }>(`/admin/categories/${id}`);

export interface AdminCouponRow {
  id: string;
  code: string;
  mentorId?: string;
  mentorName?: string;
  courseIds?: string[];
  courseTitles?: string[];
  discountType: 'percent' | 'fixed';
  discountValue: number;
  maxUses: number;
  usedCount: number;
  validUntil?: string | null;
  isActive: boolean;
  createdAt?: string;
}

export const adminListCoupons = async (): Promise<{ items: AdminCouponRow[]; total: number }> => {
  const { data } = await api.get<{ items: AdminCouponRow[]; total: number }>('/admin/coupons');
  return data;
};
export const adminCreateCoupon = (body: {
  code: string;
  mentorId: string;
  courseIds: string[];
  discountType: 'percent' | 'fixed';
  discountValue: number;
  maxUses: number;
  validUntil?: string;
}) => post<AdminCouponRow>('/admin/coupons', body);
export const adminUpdateCoupon = (
  id: string,
  body: {
    discountValue?: number;
    maxUses?: number;
    validUntil?: string | null;
    isActive?: boolean;
  },
) => patch<AdminCouponRow>(`/admin/coupons/${id}`, body);
export const adminDeleteCoupon = (id: string) =>
  api.delete<{ success: boolean }>(`/admin/coupons/${id}`);

/** ===== Kupon milik mentor (hanya untuk kursus miliknya) ===== */
export const listMentorCoupons = async (): Promise<{ items: AdminCouponRow[]; total: number }> => {
  const { data } = await api.get<{ items: AdminCouponRow[]; total: number }>('/mentor/coupons');
  return data;
};
export const createMentorCoupon = (body: {
  code: string;
  courseIds: string[];
  discountType: 'percent' | 'fixed';
  discountValue: number;
  maxUses: number;
  validUntil?: string;
}) => post<AdminCouponRow>('/mentor/coupons', body);
export const updateMentorCoupon = (
  id: string,
  body: {
    discountValue?: number;
    maxUses?: number;
    validUntil?: string | null;
    isActive?: boolean;
    courseIds?: string[];
  },
) => patch<AdminCouponRow>(`/mentor/coupons/${id}`, body);
export const deleteMentorCoupon = (id: string) =>
  api.delete<{ success: boolean }>(`/mentor/coupons/${id}`);

export interface AdminPayoutRow {
  id: string;
  mentorId: string;
  mentorName?: string;
  amount: number;
  status: 'pending' | 'paid' | 'rejected';
  bankInfo: string;
  adminNote?: string;
  processedAt?: string;
  createdAt?: string;
}

/* ===== MVP: Assignment, koreksi esai, nilai, monitoring ===== */

export interface AssignmentQuestionDto {
  prompt: string;
  options: string[];
  /** Hanya untuk mentor; kunci tunggal (multi=false). */
  correctIndex?: number;
  /** true = pilihan ganda kompleks (beberapa jawaban benar). */
  multi?: boolean;
  /** Hanya untuk mentor; kunci jamak (multi=true). */
  correctIndexes?: number[];
}

export interface AssignmentReviewItem {
  index: number;
  correct: boolean;
  correctIndex?: number;
  /** Kunci jamak (multi=true) — hanya bila kunci boleh ditampilkan. */
  answerIndexes?: number[];
}

export interface AssignmentDto {
  id: string;
  courseId: string;
  subSectionId?: string;
  sectionId?: string;
  order?: number;
  title: string;
  instructions: string;
  type: 'essay' | 'mcq';
  questions?: AssignmentQuestionDto[];
  isPreview?: boolean;
  dueAt?: string;
  maxScore: number;
  passScore?: number;
  maxAttempts?: number;
  showAnswers?: boolean;
  createdAt?: string;
  submissionsCount: number;
}

export interface MySubmissionDto {
  id: string;
  text: string;
  fileKey?: string;
  fileName?: string;
  /** Jawaban per soal: angka (tunggal) atau array angka (multi). */
  answers?: Array<number | number[]>;
  status: 'submitted' | 'graded';
  score?: number;
  feedback?: string;
  submittedAt?: string;
  gradedAt?: string;
  attemptsUsed?: number;
  attemptsLeft?: number;
  passed?: boolean;
  correct?: number;
  total?: number;
  review?: AssignmentReviewItem[];
}

export interface StudentAssignmentDto extends AssignmentDto {
  mySubmission?: MySubmissionDto;
}

export interface PendingEssayDto {
  attemptId: string;
  courseId: string;
  courseTitle: string;
  lectureId: string;
  lectureTitle: string;
  userId: string;
  studentName: string;
  createdAt?: string;
  essays: Array<{ prompt: string; answer: string }>;
  mcqScore: number;
}

export interface ProgressRowDto {
  userId: string;
  name: string;
  email: string;
  percent: number;
  completedLectures: number;
  totalLectures: number;
  quizPassed: number;
  lastActivityAt?: string;
}

export interface CourseProgressDto {
  course: { id: string; title: string };
  totalStudents: number;
  totalLectures: number;
  summary: {
    avgProgress: number;
    completedCount: number;
    completionRate: number;
    strugglingCount: number;
    avgQuizPassed: number;
  };
  items: ProgressRowDto[];
}

export interface GradeRowDto {
  kind: 'quiz' | 'assignment';
  courseId: string;
  courseTitle: string;
  title: string;
  submittedAt?: string;
  status: string;
  score?: number;
  maxScore: number;
  passed?: boolean;
  feedback?: string;
}

/* --- Instructor --- */
export interface MentorStatsDto {
  students: number;
  coursesTotal: number;
  coursesPublished: number;
  coursesDraft: number;
  coursesArchived?: number;
  avgRating: number;
  completionRate: number;
  /** Esai kuis yang menunggu dinilai di semua kursus mentor. */
  pendingEssayGrading: number;
  /** Pertanyaan Tanya Jawab yang belum dijawab di semua kursus mentor. */
  unansweredQuestions: number;
}

export const mentorStats = async (): Promise<MentorStatsDto> =>
  (await api.get<MentorStatsDto>('/mentor/courses/dashboard-stats')).data;

export const duplicateMentorCourse = async (
  courseId: string,
): Promise<{ id: string; slug: string; status: string }> =>
  (
    await api.post<{ id: string; slug: string; status: string }>(
      `/mentor/courses/${courseId}/duplicate`,
    )
  ).data;

export const listMentorAssignments = async (courseId: string): Promise<AssignmentDto[]> =>
  (await api.get<{ items: AssignmentDto[] }>(`/mentor/courses/${courseId}/assignments`)).data.items;
export const createMentorAssignment = (
  courseId: string,
  body: {
    title: string;
    instructions: string;
    type?: 'essay' | 'mcq';
    questions?: { prompt: string; options: string[]; correctIndex: number }[];
    dueAt?: string;
    maxScore?: number;
    passScore?: number;
    maxAttempts?: number;
    showAnswers?: boolean;
    subSectionId?: string;
    sectionId?: string;
  },
) => post<{ assignment: AssignmentDto }>(`/mentor/courses/${courseId}/assignments`, body);
export const updateMentorAssignment = (
  id: string,
  body: {
    title?: string;
    instructions?: string;
    type?: 'essay' | 'mcq';
    questions?: { prompt: string; options: string[]; correctIndex: number }[];
    isPreview?: boolean;
    dueAt?: string;
    maxScore?: number;
    passScore?: number;
    maxAttempts?: number;
    showAnswers?: boolean;
    subSectionId?: string;
    sectionId?: string;
    order?: number;
  },
) => patch<{ assignment: AssignmentDto }>(`/mentor/assignments/${id}`, body);
export const deleteMentorAssignment = (id: string) =>
  api.delete<{ success: boolean }>(`/mentor/assignments/${id}`);
export const listPendingEssays = async (courseId: string): Promise<PendingEssayDto[]> =>
  (await api.get<{ items: PendingEssayDto[] }>(`/mentor/courses/${courseId}/quiz-grading`)).data
    .items;
export const gradeEssayAttempt = (
  courseId: string,
  attemptId: string,
  body: { score: number; feedback?: string },
) =>
  post<{ status: string; score: number; passed: boolean }>(
    `/mentor/courses/${courseId}/quiz-grading/${attemptId}/grade`,
    body,
  );
export const getCourseProgress = async (courseId: string): Promise<CourseProgressDto> =>
  (await api.get<CourseProgressDto>(`/mentor/courses/${courseId}/progress`)).data;

export interface QuizStatRowDto {
  lectureId: string;
  title: string;
  passScore: number;
  attempts: number;
  passed: number;
  passRate: number;
  avgScore: number;
  pendingEssays: number;
}

export interface QuizStatsDto {
  course: { id: string; title: string };
  summary: {
    totalAttempts: number;
    totalPassed: number;
    overallPassRate: number;
    avgScore: number;
  };
  items: QuizStatRowDto[];
}

export const getQuizStats = async (courseId: string): Promise<QuizStatsDto> =>
  (await api.get<QuizStatsDto>(`/mentor/courses/${courseId}/quiz-stats`)).data;

/* --- Student --- */
export const listStudentAssignments = async (courseId: string): Promise<StudentAssignmentDto[]> =>
  (await api.get<{ items: StudentAssignmentDto[] }>(`/assignments/course/${courseId}`)).data.items;
export const submitAssignment = (
  assignmentId: string,
  body: {
    text?: string;
    fileKey?: string;
    fileName?: string;
    answers?: Array<number | number[]>;
  },
) => post<{ submission: MySubmissionDto }>(`/assignments/${assignmentId}/submit`, body);
export const myGrades = async (): Promise<GradeRowDto[]> =>
  (await api.get<{ items: GradeRowDto[] }>('/me/grades')).data.items;

/** URL unduh sementara untuk media (mis. lampiran tugas). */
export const getMediaPlaybackUrl = async (key: string): Promise<string> =>
  (
    await api.get<{ key: string; url: string; expiresIn: number }>('/media/playback', {
      params: { key },
    })
  ).data.url;

/* ===== Notifikasi (realtime SSE + pusat notifikasi) ===== */

export interface NotificationDto {
  id: string;
  userId: string;
  type: string;
  title: string;
  body?: string;
  ref?: { kind?: string; id?: string; courseId?: string };
  readAt?: string | null;
  createdAt?: string;
}

export interface NotificationListResult {
  items: NotificationDto[];
  total: number;
  unreadCount: number;
  page: number;
  limit: number;
}

export const listNotifications = async (page = 1, limit = 20): Promise<NotificationListResult> =>
  (await api.get<NotificationListResult>('/notifications', { params: { page, limit } })).data;

export const unreadNotificationCount = async (): Promise<number> =>
  (await api.get<{ count: number }>('/notifications/unread-count')).data.count;

export const markNotificationRead = async (id: string): Promise<void> => {
  await api.patch(`/notifications/${id}/read`);
};

export const markAllNotificationsRead = async (): Promise<void> => {
  await api.post('/notifications/read-all');
};

export const deleteNotification = async (id: string): Promise<void> => {
  await api.delete(`/notifications/${id}`);
};

export type NotificationStreamEvent =
  | { type: 'ready' }
  | { type: 'ping' }
  | { type: 'notification'; item: NotificationDto }
  | { type: 'read'; id: string }
  | { type: 'read_all' }
  | { type: 'deleted'; id: string };

export function subscribeNotificationStream(
  onEvent: (event: NotificationStreamEvent) => void,
): () => void {
  const controller = new AbortController();
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  const connect = async () => {
    const token = getAccessToken();
    if (!token || controller.signal.aborted) return;
    try {
      const response = await fetch('/api/notifications/stream', {
        headers: { Authorization: `Bearer ${token}` },
        credentials: 'include',
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!response.ok || !response.body) return;
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '';
      try {
        while (!controller.signal.aborted) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += value;
          let end: number;
          while ((end = buffer.indexOf('\n')) >= 0) {
            const line = buffer.slice(0, end).trimEnd();
            buffer = buffer.slice(end + 1);
            if (line.startsWith('data:')) {
              try {
                onEvent(JSON.parse(line.slice(5).trim()) as NotificationStreamEvent);
              } catch {
                /* ignore malformed events */
              }
            }
          }
        }
      } finally {
        await reader.cancel();
      }
    } catch {
      /* disconnected; retry while mounted */
    }
    if (!controller.signal.aborted) retryTimer = setTimeout(() => void connect(), 5000);
  };
  void connect();
  return () => {
    controller.abort();
    clearTimeout(retryTimer);
  };
}

/* ===== Catatan belajar (siswa) ===== */

export interface NoteDto {
  id: string;
  courseId: string;
  lectureId: string;
  body: string;
  updatedAt?: string;
}

export const getMyNote = async (courseId: string, lectureId: string): Promise<NoteDto | null> =>
  (await api.get<NoteDto | null>('/notes', { params: { courseId, lectureId } })).data;

export const saveMyNote = async (
  courseId: string,
  lectureId: string,
  body: string,
): Promise<NoteDto> => (await api.put<NoteDto>('/notes', { courseId, lectureId, body })).data;

/* ===== Pengumuman kursus ===== */

/* ===== Admin: sertifikat & ekspor ===== */

export interface AdminCertificateRow {
  id: string;
  code: string;
  userId: string;
  courseId: string;
  courseTitle?: string;
  holderName?: string;
  holderEmail?: string;
  issuedAt: string;
}

export const adminListCertificates = async (
  page = 1,
  limit = 50,
): Promise<{ items: AdminCertificateRow[]; total: number; page: number; limit: number }> =>
  (await api.get(`/certificates/admin/all`, { params: { page, limit } })).data;

export async function downloadCsv(path: string, filename: string): Promise<void> {
  const token = getAccessToken();
  const res = await fetch(path.startsWith('/api') ? path : `/api${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: 'include',
  });
  if (!res.ok) throw new Error('Gagal mengunduh CSV');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export interface AuditLogRow {
  id: string;
  actorId?: string;
  actorRole?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  meta?: Record<string, unknown>;
  createdAt?: string;
}

export const adminListAuditLogs = async (
  page = 1,
  limit = 50,
): Promise<{ items: AuditLogRow[]; total: number; page: number; limit: number }> =>
  (await api.get('/admin/audit-logs', { params: { page, limit } })).data;

export type SitePageSlug = 'privasi' | 'ketentuan' | 'tentang-kami';

export interface SitePageDto {
  id?: string;
  slug: SitePageSlug;
  title: string;
  content: string;
  updatedAt?: string;
}

export const getPage = async (slug: SitePageSlug): Promise<SitePageDto> =>
  (await api.get<SitePageDto>(`/pages/${slug}`)).data;

export const adminListPages = async (): Promise<SitePageDto[]> =>
  (await api.get<SitePageDto[]>('/admin/pages')).data;

export const adminUpsertPage = async (
  slug: SitePageSlug,
  body: { title: string; content: string },
): Promise<SitePageDto> => (await api.patch<SitePageDto>(`/admin/pages/${slug}`, body)).data;

/* ===== AI Billing (pricing per 1M token & top-up saldo) ===== */

export interface AiTopupProductDto {
  id: string;
  label: string;
  /** Nominal saldo (IDR). */
  amount: number;
  /** Harga bayar (IDR). */
  price: number;
}

export interface AiSubscriptionPlanDto {
  id: string;
  label: string;
  /** Durasi langganan (hari). */
  durationDays: number;
  /** Harga subtotal sebelum pajak (IDR), setelah diskon jika ada. */
  price: number;
  /** Harga sebelum diskon (IDR), opsional. */
  originalPrice?: number;
  /** Label diskon/promo, opsional. */
  discountLabel?: string;
}

export interface AiPricingSettingsDto {
  currency: string;
  inputPer1M: number;
  outputPer1M: number;
  cachePer1M: number;
  topupProducts: AiTopupProductDto[];
  /** Nominal minimum top-up saldo custom (IDR). */
  minTopupAmount?: number;
  /** Paket langganan Pro. */
  subscriptionPlans?: AiSubscriptionPlanDto[];
  /** Persentase pajak (0 = tanpa pajak). */
  taxPercent?: number;
}

export const adminGetAiPricing = async (): Promise<AiPricingSettingsDto> =>
  (await api.get<AiPricingSettingsDto>('/ai/billing/pricing')).data;

export const adminUpdateAiPricing = async (
  body: Partial<AiPricingSettingsDto>,
): Promise<AiPricingSettingsDto> =>
  (await api.put<AiPricingSettingsDto>('/ai/billing/pricing', body)).data;

/* ===== Artikel / Blog ===== */

export interface ArticleDto {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverUrl?: string;
  status: 'draft' | 'published';
  publishedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ArticleListResponse {
  items: ArticleDto[];
  total: number;
  page: number;
  limit: number;
}

export const listArticles = async (page = 1, limit = 20): Promise<ArticleListResponse> =>
  (await api.get<ArticleListResponse>('/articles', { params: { page, limit } })).data;

export const getArticle = async (slug: string): Promise<ArticleDto> =>
  (await api.get<ArticleDto>(`/articles/${slug}`)).data;

export const adminGetArticleBySlug = async (slug: string): Promise<ArticleDto> =>
  (await api.get<ArticleDto>(`/admin/articles/by-slug/${slug}`)).data;

export const adminListArticles = async (page = 1, limit = 50): Promise<ArticleListResponse> =>
  (await api.get<ArticleListResponse>('/admin/articles', { params: { page, limit } })).data;

export const adminGetArticle = async (id: string): Promise<ArticleDto> =>
  (await api.get<ArticleDto>(`/admin/articles/${id}`)).data;

export const adminCreateArticle = async (body: {
  title: string;
  slug?: string;
  excerpt?: string;
  content?: string;
  coverUrl?: string;
  status?: 'draft' | 'published';
}): Promise<ArticleDto> => (await api.post<ArticleDto>('/admin/articles', body)).data;

export const adminUpdateArticle = async (
  id: string,
  body: Partial<{
    title: string;
    slug: string;
    excerpt: string;
    content: string;
    coverUrl: string;
    status: 'draft' | 'published';
  }>,
): Promise<ArticleDto> => (await api.patch<ArticleDto>(`/admin/articles/${id}`, body)).data;

export const adminDeleteArticle = async (id: string): Promise<{ success: boolean }> =>
  (await api.delete(`/admin/articles/${id}`)).data;
