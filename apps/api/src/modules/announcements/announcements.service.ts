import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Announcement, AnnouncementDocument } from './announcement.schema.js';
import { Course, CourseDocument } from '../courses/course.schema.js';
import {
  Enrollment,
  EnrollmentDocument,
} from '../enrollments/enrollments.schema.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import type { CreateAnnouncementInput } from './announcements.schemas.js';

export interface AnnouncementDto {
  id: string;
  courseId: string;
  title: string;
  body: string;
  authorName?: string;
  createdAt?: string;
}

function toDto(doc: AnnouncementDocument): AnnouncementDto {
  return {
    id: String(doc._id),
    courseId: doc.courseId,
    title: doc.title,
    body: doc.body,
    createdAt: doc.createdAt
      ? new Date(doc.createdAt).toISOString()
      : undefined,
  };
}

@Injectable()
export class AnnouncementsService {
  constructor(
    @InjectModel(Announcement.name)
    private readonly model: Model<AnnouncementDocument>,
    @InjectModel(Course.name)
    private readonly courseModel: Model<CourseDocument>,
    @InjectModel(Enrollment.name)
    private readonly enrollmentModel: Model<EnrollmentDocument>,
    private readonly notifications: NotificationsService,
  ) {}

  private async assertCourseOwner(
    user: AuthenticatedUser,
    courseId: string,
  ): Promise<CourseDocument> {
    if (!Types.ObjectId.isValid(courseId))
      throw new NotFoundException('Course tidak ditemukan');
    const course = await this.courseModel
      .findById(courseId)
      .lean()
      .exec() as unknown as CourseDocument;
    if (!course) throw new NotFoundException('Course tidak ditemukan');
    if (user.role !== 'admin' && String(course.mentorId) !== user.id) {
      throw new ForbiddenException('Bukan course milik Anda');
    }
    return course;
  }

  async create(
    user: AuthenticatedUser,
    courseId: string,
    dto: CreateAnnouncementInput,
  ): Promise<AnnouncementDto> {
    const course = await this.assertCourseOwner(user, courseId);
    const doc = await this.model.create({
      courseId: String(course._id),
      authorId: user.id,
      title: dto.title.trim(),
      body: dto.body.trim(),
    });
    // kirim notifikasi realtime ke semua peserta terdaftar
    const enrollments = await this.enrollmentModel
      .find({ courseId: String(course._id) })
      .select('userId')
      .lean()
      .exec() as unknown as EnrollmentDocument[];
    const userIds = enrollments.map((e) => e.userId);
    if (userIds.length > 0) {
      await this.notifications.createAndPush(userIds, {
        type: 'announcement',
        title: `Pengumuman: ${course.title}`,
        body: dto.title.trim(),
        ref: {
          kind: 'course',
          id: String(course._id),
          courseId: String(course._id),
        },
      });
    }
    return toDto(doc);
  }

  async listForCourse(
    user: AuthenticatedUser,
    courseId: string,
  ): Promise<AnnouncementDto[]> {
    if (!Types.ObjectId.isValid(courseId))
      throw new NotFoundException('Course tidak ditemukan');
    const course = await this.courseModel
      .findById(courseId)
      .lean()
      .exec() as unknown as CourseDocument;
    if (!course) throw new NotFoundException('Course tidak ditemukan');
    const isOwner =
      user.role === 'admin' || String(course.mentorId) === user.id;
    if (!isOwner) {
      const enrolled = await this.enrollmentModel
        .findOne({ userId: user.id, courseId })
        .select('_id')
        .lean()
        .exec();
      if (!enrolled)
        throw new ForbiddenException('Khusus peserta atau pemilik course ini');
    }
    const rows = await this.model
      .find({ courseId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean()
      .exec() as unknown as AnnouncementDocument[];
    return rows.map(toDto);
  }
}
