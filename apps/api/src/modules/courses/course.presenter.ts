import type { CourseDocument } from './course.schema.js';
import type { ReadDocument } from '../../common/utils/read-document.js';

export interface CourseCardDto {
  id: string;
  title: string;
  slug: string;
  summary: string;
  price: number;
  currency: string;
  status: string;
  difficulty: string;
  language: string;
  studentsCount: number;
  ratingAvg: number;
  ratingCount: number;
  isFree: boolean;
  mentorName: string;
  categoryName: string;
  hasThumbnail: boolean;
  thumbnailUrl?: string;
  featured: boolean;
  createdAt: Date;
}

export function toCourseCardDto(
  doc: ReadDocument<CourseDocument>,
  meta: { mentorName: string; categoryName: string; thumbnailUrl?: string },
): CourseCardDto {
  const price = doc.price ?? 0;
  return {
    id: String(doc._id),
    title: doc.title,
    slug: doc.slug,
    summary: doc.summary,
    price,
    currency: doc.currency ?? 'IDR',
    status: doc.status as string,
    difficulty: doc.difficulty ?? 'beginner',
    language: doc.language ?? 'id',
    studentsCount: doc.studentsCount ?? 0,
    ratingAvg: doc.ratingAvg ?? 0,
    ratingCount: doc.ratingCount ?? 0,
    isFree: price === 0,
    mentorName: meta.mentorName,
    categoryName: meta.categoryName,
    hasThumbnail: Boolean(doc.thumbnailKey),
    thumbnailUrl: meta.thumbnailUrl,
    featured: Boolean(doc.featured),
    createdAt: doc.createdAt,
  };
}
