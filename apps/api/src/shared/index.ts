/**
 * Tipe & konstanta bersama LMS.
 * Dikonsumsi apps/api (NestJS) dan apps/web (React) -
 * tanpa dependensi eksternal agar ringan di dua sisi.
 */

export const USER_ROLES = ['student', 'mentor', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const COURSE_DIFFICULTIES = ['beginner', 'intermediate', 'advanced'] as const;
export type CourseDifficulty = (typeof COURSE_DIFFICULTIES)[number];

export const COURSE_LANGUAGES = ['id', 'en'] as const;
export type CourseLanguage = (typeof COURSE_LANGUAGES)[number];

export const COURSE_STATUSES = [
  'draft',
  'pending_review',
  'published',
  'rejected',
  'archived',
] as const;
export type CourseStatus = (typeof COURSE_STATUSES)[number];

export const LECTURE_TYPES = ['video', 'article', 'quiz', 'file', 'discussion'] as const;

export const ENROLLMENT_SOURCES = ['free', 'purchased', 'manual'] as const;
export type EnrollmentSource = (typeof ENROLLMENT_SOURCES)[number];

export const TRANSACTION_STATUSES = [
  'pending',
  'settlement',
  'expire',
  'cancel',
  'deny',
  'refund',
] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

/** Kode unik sertifikat, contoh: LMS-7K3D-9WQX */
export const CERTIFICATE_CODE_PREFIX = 'LMS-';

export function generateCertificateCode(): string {
  const seg = () =>
    Math.random()
      .toString(36)
      .replace(/[^a-z0-9]/g, '')
      .toUpperCase()
      .padEnd(4, '0')
      .slice(0, 4);
  return `${CERTIFICATE_CODE_PREFIX}${seg()}-${seg()}`;
}
