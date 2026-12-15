import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Rating, RatingDocument } from './ratings.schema.js';
import { Course, CourseDocument } from '../courses/course.schema.js';
import {
  Enrollment,
  EnrollmentDocument,
} from '../enrollments/enrollments.schema.js';
import { UsersService } from '../users/users.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type { ReplyReviewInput, UpsertReviewInput } from './ratings.schemas.js';

export interface ReviewDto {
  id: string;
  courseId: string;
  userId: string;
  rating: number;
  review?: string;
  createdAt?: Date;
  authorName: string;
  mentorReply?: string;
  repliedAt?: Date;
}

export interface ReviewSummary {
  avg: number;
  count: number;
}

@Injectable()
export class RatingsService {
  constructor(
    @InjectModel(Rating.name) private readonly model: Model<RatingDocument>,
    @InjectModel(Course.name)
    private readonly courseModel: Model<CourseDocument>,
    @InjectModel(Enrollment.name)
    private readonly enrollmentModel: Model<EnrollmentDocument>,
    private readonly usersService: UsersService,
    private readonly events: EventEmitter2,
    private readonly notifications: NotificationsService,
  ) { }

  async upsert(userId: string, dto: UpsertReviewInput): Promise<ReviewDto> {
    const course = await this.courseModel
      .findById(dto.courseId)
      .lean()
      .exec();
    if (!course || (course.status !== 'published' && course.status !== 'archived'))
      throw new NotFoundException('Course tidak ditemukan');
    const enrolled = await this.enrollmentModel
      .findOne({ userId, courseId: dto.courseId })
      .select('_id')
      .lean()
      .exec();
    if (!enrolled)
      throw new ForbiddenException(
        'Ulasan khusus peserta yang sudah mendaftar course ini',
      );
    await this.model
      .updateOne(
        { userId, courseId: dto.courseId },
        { $set: { rating: dto.rating, review: dto.review || '' } },
        { upsert: true },
      )
      .exec();
    await this.recomputeAggregates(dto.courseId);
    const row = await this.model
      .findOne({ userId, courseId: dto.courseId })
      .lean()
      .exec();
    if (!row) throw new ConflictException('Ulasan gagal disimpan');
    const author = await this.usersService.findById(userId);
    return {
      id: String(row._id),
      courseId: row.courseId,
      userId: row.userId,
      rating: row.rating,
      review: row.review || undefined,
      createdAt: row.createdAt,
      authorName: author?.name ?? 'Pengguna',
      mentorReply: row.mentorReply || undefined,
      repliedAt: row.repliedAt,
    };
  }

  async listByCourse(
    courseId: string,
    pageRaw = 1,
    limitRaw = 20,
  ): Promise<{
    items: ReviewDto[];
    total: number;
    page: number;
    limit: number;
  }> {
    const page = Math.min(Math.max(pageRaw, 1), 100);
    const limit = Math.min(Math.max(limitRaw, 1), 50);
    const [rows, total] = await Promise.all([
      this.model
        .find({ courseId })
        .select('_id userId courseId rating review mentorReply repliedAt createdAt')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.model.countDocuments({ courseId }).exec(),
    ]);
    // Batch nama penulis sekali — hindari N+1 findById per baris.
    const people = await this.usersService.findByIds(
      [...new Set(rows.map((r) => r.userId))],
    );
    const nameById = new Map(people.map((u) => [u.id, u.name]));
    const items: ReviewDto[] = rows.map((row) => ({
      id: String(row._id),
      courseId: row.courseId,
      userId: row.userId,
      rating: row.rating,
      review: row.review || undefined,
      createdAt: row.createdAt,
      authorName: nameById.get(row.userId) ?? 'Pengguna',
      mentorReply: row.mentorReply || undefined,
      repliedAt: row.repliedAt,
    }));
    return { items, total, page, limit };
  }

  /** Semua ulasan untuk kursus milik seorang mentor (halaman global mentor). */
  async listForMentor(
    mentorId: string,
    pageRaw = 1,
    limitRaw = 20,
  ): Promise<{
    items: Array<ReviewDto & { courseTitle: string; courseSlug: string }>;
    total: number;
    page: number;
    limit: number;
  }> {
    const page = Math.min(Math.max(pageRaw, 1), 100);
    const limit = Math.min(Math.max(limitRaw, 1), 50);
    const courses = await this.courseModel
      .find({ mentorId })
      .select('title slug')
      .lean()
      .exec();
    const courseIds = courses.map((c) => String(c._id));
    const titleById = new Map(courses.map((c) => [String(c._id), c]));
    const [rows, total] = await Promise.all([
      this.model
        .find({ courseId: { $in: courseIds } })
        .select('_id userId courseId rating review mentorReply repliedAt createdAt')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.model.countDocuments({ courseId: { $in: courseIds } }).exec(),
    ]);
    const people = await this.usersService.findByIds(
      [...new Set(rows.map((r) => r.userId))],
    );
    const nameById = new Map(people.map((u) => [u.id, u.name]));
    const items: Array<ReviewDto & { courseTitle: string; courseSlug: string }> = rows.map(
      (row) => {
        const course = titleById.get(row.courseId);
        return {
          id: String(row._id),
          courseId: row.courseId,
          userId: row.userId,
          rating: row.rating,
          review: row.review || undefined,
          createdAt: row.createdAt,
          authorName: nameById.get(row.userId) ?? 'Pengguna',
          mentorReply: row.mentorReply || undefined,
          repliedAt: row.repliedAt,
          courseTitle: course?.title ?? 'Kursus',
          courseSlug: course?.slug ?? '',
        };
      },
    );
    return { items, total, page, limit };
  }

  async summaryOf(courseId: string): Promise<ReviewSummary> {
    const course = await this.courseModel
      .findById(courseId)
      .select('ratingAvg ratingCount')
      .lean()
      .exec();
    if (!course) throw new NotFoundException('Course tidak ditemukan');
    return { avg: course.ratingAvg ?? 0, count: course.ratingCount ?? 0 };
  }

  /** Semua ulasan milik user (untuk halaman "Ulasan" di akun siswa). */
  async listByUser(
    userId: string,
  ): Promise<Array<ReviewDto & { courseTitle: string; courseSlug: string }>> {
    const rows = await this.model
      .find({ userId })
      .select('_id userId courseId rating review mentorReply repliedAt createdAt')
      .sort({ createdAt: -1 })
      .lean()
      .exec();
    // Batch kursus + penulis sekali — hindari 2N lookup per baris.
    const [courses, people] = await Promise.all([
      this.courseModel
        .find({ _id: { $in: [...new Set(rows.map((r) => r.courseId))] } })
        .select('title slug')
        .lean()
        .exec(),
      this.usersService.findByIds([...new Set(rows.map((r) => r.userId))]),
    ]);
    const courseById = new Map(courses.map((c) => [String(c._id), c]));
    const nameById = new Map(people.map((u) => [u.id, u.name]));
    return rows.map((row) => {
      const course = courseById.get(row.courseId);
      return {
        id: String(row._id),
        courseId: row.courseId,
        userId: row.userId,
        rating: row.rating,
        review: row.review || undefined,
        createdAt: row.createdAt,
        authorName: nameById.get(row.userId) ?? 'Pengguna',
        mentorReply: row.mentorReply || undefined,
        repliedAt: row.repliedAt,
        courseTitle: course?.title ?? 'Kursus',
        courseSlug: course?.slug ?? '',
      };
    });
  }

  async removeOwn(
    userId: string,
    reviewId: string,
  ): Promise<{ success: true }> {
    if (!Types.ObjectId.isValid(reviewId))
      throw new NotFoundException('Ulasan tidak ditemukan');
    const row = await this.model
      .findById(reviewId)
      .select('_id userId courseId')
      .lean()
      .exec();
    if (!row) throw new NotFoundException('Ulasan tidak ditemukan');
    if (row.userId !== userId)
      throw new ForbiddenException('Hanya penulis yang boleh menghapus ulasan');
    await this.model.deleteOne({ _id: row._id }).exec();
    await this.recomputeAggregates(row.courseId);
    return { success: true };
  }

  async reply(
    actor: { id: string; role: string },
    reviewId: string,
    dto: ReplyReviewInput,
  ): Promise<ReviewDto> {
    if (!Types.ObjectId.isValid(reviewId))
      throw new NotFoundException('Ulasan tidak ditemukan');
    const row = await this.model.findById(reviewId).exec(); // hydrated — di-mutasi lalu disimpan
    if (!row) throw new NotFoundException('Ulasan tidak ditemukan');
    const course = await this.courseModel
      .findById(row.courseId)
      .lean()
      .exec();
    if (!course) throw new NotFoundException('Course tidak ditemukan');
    if (actor.role !== 'admin' && String(course.mentorId) !== actor.id) {
      throw new ForbiddenException(
        'Hanya pemilik course atau admin yang dapat membalas ulasan',
      );
    }
    row.mentorReply = dto.reply.trim();
    row.repliedAt = new Date();
    await row.save();
    await this.notifications.createAndPush([row.userId], {
      type: 'review_reply',
      title: 'Instructor membalas ulasan Anda',
      body: course.title,
      ref: { kind: 'course', id: row.courseId, courseId: row.courseId },
    });
    const author = await this.usersService.findById(row.userId);
    return {
      id: String(row._id),
      courseId: row.courseId,
      userId: row.userId,
      rating: row.rating,
      review: row.review || undefined,
      createdAt: row.createdAt,
      authorName: author?.name ?? 'Pengguna',
      mentorReply: row.mentorReply || undefined,
      repliedAt: row.repliedAt,
    };
  }

  private async recomputeAggregates(courseId: string): Promise<void> {
    const [agg] = await this.model
      .aggregate<{ avg: number; count: number }>([
        { $match: { courseId: String(courseId) } },
        { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
      ])
      .exec();
    await this.courseModel
      .updateOne(
        { _id: courseId },
        {
          $set: {
            ratingAvg: agg ? Math.round(agg.avg * 10) / 10 : 0,
            ratingCount: agg?.count ?? 0,
          },
        },
      )
      .exec();
    this.events.emit('course.review-updated', { courseId: String(courseId) });
  }
}
