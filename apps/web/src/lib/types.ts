export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: 'student' | 'mentor' | 'admin';
  bio?: string;
  avatarUrl?: string;
  isActive: boolean;
  hasUserPassword?: boolean;
  createdAt: string;
}

export interface CourseCard {
  highlight?: { title?: string[]; summary?: string[] };
  id: string;
  title: string;
  slug: string;
  summary: string;
  price: number;
  currency: string;
  status: string;
  difficulty?: 'beginner' | 'intermediate' | 'advanced';
  language?: 'id' | 'en';
  studentsCount: number;
  ratingAvg?: number;
  ratingCount?: number;
  isFree: boolean;
  mentorName: string;
  categoryName: string;
  hasThumbnail: boolean;
  thumbnailUrl?: string;
  featured?: boolean;
  createdAt: string;
}

export interface ReviewDto {
  id: string;
  courseId: string;
  userId: string;
  rating: number;
  review?: string;
  createdAt?: string;
  authorName: string;
  mentorReply?: string;
  repliedAt?: string;
}

export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  description?: string;
  courseCount?: number;
}

export interface EnrollmentDetail {
  id: string;
  userId: string;
  courseId: string;
  source: 'free' | 'purchased' | 'manual';
  progressPercent: number;
  lastLectureId?: string;
  completedAt?: string;
  createdAt?: string;
}

export interface ProgressReport {
  enrollmentId: string;
  courseId: string;
  done: number;
  total: number;
  percent: number;
  completedAt?: string;
}

export interface LearnLectureDto {
  id: string;
  title: string;
  type: 'video' | 'article' | 'quiz' | 'file' | 'discussion';
  order: number;
  sectionId: string;
  subSectionId: string;
  durationSec: number;
  videoUrl?: string;
  videoKey?: string;
  previewUrl?: string;
  downloadUrl?: string;
  materialName?: string;
  materialDownloadable?: boolean;
  expiresIn?: number;
  body?: string;
  quiz?: {
    passScore: number;
    maxAttempts: number;
    attemptsUsed: number;
    attemptsLeft: number;
    passed: boolean;
    /** Skor tertinggi yang pernah dicapai siswa (null bila belum pernah mengerjakan). */
    bestScore: number | null;
    /** True bila attempt menunggu penilaian esai oleh instructor. */
    pendingReview: boolean;
    essayCount: number;
    questions: Array<{ prompt: string; type: 'mcq' | 'essay'; options?: string[] }>;
  };
}

export interface QuizAttemptResult {
  score: number;
  passed: boolean;
  correct: number;
  total: number;
  attemptsUsed: number;
  attemptsLeft: number;
  /** True bila ada esai → skor menunggu penilaian instructor. */
  pendingReview: boolean;
  /** Review per soal — hanya ada bila kuis mengaktifkan showAnswers. */
  review?: Array<{ index: number; correct: boolean; correctIndex?: number }>;
  progress: { percent: number; done: number; total: number };
}

export interface PaymentResult {
  settled?: boolean;
  orderId: string;
  token: string | null;
  redirectUrl: string | null;
  mock: boolean;
  grossAmount: number;
  discountAmount?: number;
}

export interface PaymentRow {
  invoiceNumber?: string;
  id: string;
  orderId: string;
  courseId: string;
  grossAmount: number;
  status: string;
  paymentType?: string;
  settledAt?: string;
  createdAt?: string;
  courseTitle?: string;
}

export interface CertificateDto {
  id: string;
  code: string;
  userId: string;
  courseId: string;
  issuedAt: string;
  /** PDF dirender via antrean: 'processing' dulu, 'ready' setelah tersedia. */
  status?: 'processing' | 'ready';
  downloadUrl?: string;
  courseTitle?: string;
}

export interface VerifyResult {
  valid: boolean;
  holder?: { name: string; email: string };
  course?: { title: string; code: string };
  mentor?: string;
  issuedAt?: string;
}
