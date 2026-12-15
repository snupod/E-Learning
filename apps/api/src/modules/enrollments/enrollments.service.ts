import { placedAssignmentFilter } from '../assignments/assignment-placement.js';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { ReadDocument } from '../../common/utils/read-document.js';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { EnrollmentSource } from '../../shared/index.js';
import {
  Enrollment,
  EnrollmentDocument,
  LectureProgress,
  LectureProgressDocument,
  QuizAttempt,
  QuizAttemptDocument,
} from './enrollments.schema.js';
import { Course, CourseDocument } from '../courses/course.schema.js';
import { Lecture, LectureDocument } from '../courses/curriculum.schema.js';
import {
  Assignment,
  AssignmentDocument,
  AssignmentSubmission,
  AssignmentSubmissionDocument,
} from '../assignments/assignment.schema.js';
import { UsersService } from '../users/users.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { enrollBerhasil } from '../../telemetry/business-metrics.js';

export interface EnrollmentDetail {
  id: string;
  userId: string;
  courseId: string;
  source: EnrollmentSource;
  progressPercent: number;
  lastLectureId?: string;
  completedAt?: Date;
  createdAt?: Date;
}

export interface EnrollmentWithCourse {
  enrollment: EnrollmentDetail;
  course: {
    id: string;
    title: string;
    slug: string;
    status: string;
    price: number;
    currency: string;
    thumbnailKey?: string;
    mentorId: string;
    lectureCount: number;
  };
}

@Injectable()
export class EnrollmentsService {
  constructor(
    @InjectModel(Enrollment.name)
    private readonly enrollmentModel: Model<EnrollmentDocument>,
    @InjectModel(LectureProgress.name)
    private readonly progressModel: Model<LectureProgressDocument>,
    @InjectModel(Course.name)
    private readonly courseModel: Model<CourseDocument>,
    @InjectModel(Lecture.name)
    private readonly lectureModel: Model<LectureDocument>,
    @InjectModel(QuizAttempt.name)
    private readonly attemptModel: Model<QuizAttemptDocument>,
    @InjectModel(Assignment.name)
    private readonly assignmentModel: Model<AssignmentDocument>,
    @InjectModel(AssignmentSubmission.name)
    private readonly submissionModel: Model<AssignmentSubmissionDocument>,
    private readonly usersService: UsersService,
    private readonly notifications: NotificationsService,
    private readonly events: EventEmitter2,
  ) {}

  async enroll(
    userId: string,
    courseId: string,
    source: EnrollmentSource = 'free',
  ): Promise<EnrollmentDocument> {
    if (!Types.ObjectId.isValid(courseId))
      throw new NotFoundException('Course tidak ditemukan');
    const course = await this.courseModel.findById(courseId).lean().exec();
    if (!course) throw new NotFoundException('Course tidak ditemukan');
    // Mentor pemilik & admin boleh mendaftar kursusnya sendiri (mis. verifikasi
    // pratinjau siswa) meski belum terbit atau berbayar — hanya sekali, sisanya normal.
    const viewer = await this.usersService.findById(userId);
    const ownerOrAdmin =
      viewer?.role === 'admin' ||
      String(course.mentorId) === String(viewer?._id ?? viewer?.id);
    if (course.status !== 'published' && !ownerOrAdmin)
      throw new BadRequestException('Course belum terbit');
    const existing = await this.enrollmentModel
      .findOne({ userId, courseId })
      .select('_id')
      .lean()
      .exec();
    if (existing)
      throw new ConflictException('Anda sudah terdaftar di course ini');
    if (
      course.price > 0 &&
      source !== 'purchased' &&
      source !== 'manual' &&
      !ownerOrAdmin
    ) {
      throw new BadRequestException(
        'Course berbayar, selesaikan pembayaran terlebih dahulu',
      );
    }
    const created = await this.enrollmentModel.create({
      userId,
      courseId,
      source,
      progressPercent: 0,
    });
    await this.courseModel
      .updateOne({ _id: course._id }, { $inc: { studentsCount: 1 } })
      .exec();
    this.events.emit('course.enrolled', { courseId: String(course._id) });
    enrollBerhasil.add(1, { source });
    // Pesan selamat datang dari mentor (opsional, diatur di panel Pengumuman).
    if ((course.welcomeMessage ?? '').trim()) {
      await this.notifications
        .createAndPush([userId], {
          type: 'course_welcome',
          title: `Selamat datang di "${course.title}"`,
          body: course.welcomeMessage ?? '',
          ref: { kind: 'course', id: String(course._id) },
        })
        .catch(() => undefined);
    }
    return created;
  }

  async loadEnrollment(
    userId: string,
    courseId: string,
  ): Promise<ReadDocument<EnrollmentDocument>> {
    if (!Types.ObjectId.isValid(courseId))
      throw new NotFoundException('Course tidak ditemukan');
    const enrollment = await this.enrollmentModel
      .findOne({ userId, courseId })
      .lean()
      .exec();
    if (!enrollment)
      throw new ForbiddenException('Anda belum terdaftar di course ini');
    return enrollment as unknown as ReadDocument<EnrollmentDocument>;
  }

  async countByCourse(courseId: string): Promise<number> {
    return this.enrollmentModel.countDocuments({ courseId }).exec();
  }

  async markLectureComplete(
    userId: string,
    courseId: string,
    lectureId: string,
  ): Promise<ProgressReport> {
    const enrollment = await this.loadEnrollment(userId, courseId);
    if (!Types.ObjectId.isValid(lectureId))
      throw new NotFoundException('Lecture tidak ditemukan');
    const lecture = await this.lectureModel
      .findOne({ _id: lectureId, courseId })
      .select('type quiz')
      .lean()
      .exec();
    if (!lecture)
      throw new NotFoundException('Lecture tidak ditemukan di course ini');

    if (lecture.type === 'video') {
      const progress = await this.progressModel
        .findOne({ enrollmentId: String(enrollment._id), lectureId })
        .lean()
        .exec();
      if (!progress?.completed && !progress?.videoFinished) {
        throw new BadRequestException(
          'Tonton video dari awal sampai akhir terlebih dahulu',
        );
      }
    }

    if (lecture.type === 'quiz') {
      const passedQuiz = await this.attemptModel
        .exists({ lectureId, userId, passed: true })
        .exec();
      if (!passedQuiz) {
        // Izinkan jika kesempatan sudah habis (exhausted attempts)
        const maxAttempts: number = (lecture.quiz as any)?.maxAttempts ?? 0;
        if (maxAttempts > 0) {
          const attemptCount = await this.attemptModel
            .countDocuments({ lectureId, userId })
            .exec();
          if (attemptCount < maxAttempts) {
            throw new BadRequestException(
              'Selesaikan dan lulus kuis terlebih dahulu',
            );
          }
          // Kesempatan habis → boleh ditandai selesai
        } else {
          throw new BadRequestException(
            'Selesaikan dan lulus kuis terlebih dahulu',
          );
        }
      }
    }

    await this.progressModel
      .updateOne(
        { enrollmentId: String(enrollment._id), lectureId },
        {
          $set: { completed: true, completedAt: new Date(), courseId },
          $setOnInsert: { enrollmentId: String(enrollment._id) },
        },
        { upsert: true },
      )
      .exec();

    return this.recompute(enrollment);
  }

  async savePosition(
    userId: string,
    courseId: string,
    lectureId: string,
    positionSec: number,
    video?: { durationSec?: number; finished?: boolean },
  ): Promise<{ saved: true }> {
    const enrollment = await this.loadEnrollment(userId, courseId);
    if (!Types.ObjectId.isValid(lectureId))
      throw new NotFoundException('Lecture tidak ditemukan');
    const lecture = await this.lectureModel
      .findOne({ _id: lectureId, courseId })
      .select('type quiz')
      .lean()
      .exec();
    if (!lecture)
      throw new NotFoundException('Lecture tidak ditemukan di course ini');
    const now = new Date();
    let videoStartedAt: Date | undefined;
    let videoPreviouslyFinished = false;
    if (lecture.type === 'video') {
      const progress = await this.progressModel
        .findOne({ enrollmentId: String(enrollment._id), lectureId })
        .lean()
        .exec();
      videoPreviouslyFinished = Boolean(
        progress?.completed || progress?.videoFinished,
      );
      videoStartedAt = positionSec === 0 ? now : progress?.videoStartedAt;
      const elapsed = videoStartedAt
        ? (now.getTime() - new Date(videoStartedAt).getTime()) / 1000
        : 0;
      if (
        !progress?.completed &&
        !progress?.videoFinished &&
        (!videoStartedAt || positionSec > elapsed + 2)
      ) {
        throw new BadRequestException(
          'Video harus diputar berurutan dengan kecepatan normal',
        );
      }
      if (
        !progress?.completed &&
        !progress?.videoFinished &&
        video?.finished &&
        (!video.durationSec ||
          positionSec < video.durationSec - 1 ||
          elapsed < video.durationSec - 2)
      ) {
        throw new BadRequestException(
          'Tonton video sampai akhir terlebih dahulu',
        );
      }
    }
    await this.progressModel
      .updateOne(
        { enrollmentId: String(enrollment._id), lectureId },
        {
          $set: {
            positionSec,
            courseId,
            lastWatchedAt: now,
            ...(lecture.type === 'video'
              ? {
                  videoStartedAt,
                  videoFinished: Boolean(
                    video?.finished || videoPreviouslyFinished,
                  ),
                }
              : {}),
          },
          $setOnInsert: {
            enrollmentId: String(enrollment._id),
            completed: false,
          },
        },
        { upsert: true },
      )
      .exec();
    await this.enrollmentModel
      .updateOne(
        { _id: enrollment._id },
        { $set: { lastLectureId: lectureId } },
      )
      .exec();
    return { saved: true };
  }

  private async computeProgressMetrics(
    enrollment: ReadDocument<EnrollmentDocument>,
  ): Promise<{
    total: number;
    done: number;
    percent: number;
    completedLectureIds: string[];
    positions: Record<string, number>;
  }> {
    const courseId = enrollment.courseId;
    const [lectures, progressRows, assignments] = await Promise.all([
      this.lectureModel
        .find({ courseId })
        .select('_id type quiz')
        .lean()
        .exec(),
      this.progressModel
        .find({ enrollmentId: String(enrollment._id) })
        .select('_id lectureId completed positionSec')
        .lean()
        .exec(),
      this.assignmentModel
        .find({ courseId, ...placedAssignmentFilter })
        .select('_id type passScore')
        .lean()
        .exec(),
    ]);
    const quizIds = lectures
      .filter((l) => l.type === 'quiz')
      .map((l) => String(l._id));
    const assignmentIds = assignments.map((a) => String(a._id));
    const assignmentById = new Map(assignments.map((a) => [String(a._id), a]));
    const [quizAttempts, gradedSubs] = await Promise.all([
      quizIds.length > 0
        ? this.attemptModel
            .find({
              userId: String(enrollment.userId),
              lectureId: { $in: quizIds },
            })
            .select('lectureId passed')
            .lean()
            .exec()
        : Promise.resolve([]),
      assignmentIds.length > 0
        ? this.submissionModel
            .find({
              courseId,
              studentId: String(enrollment.userId),
              assignmentId: { $in: assignmentIds },
              status: 'graded',
            })
            .select('assignmentId passed score attemptsUsed')
            .lean()
            .exec()
        : Promise.resolve([]),
    ]);
    const passedQuizSet = new Set(
      quizAttempts.filter((a) => a.passed).map((a) => String(a.lectureId)),
    );
    const quizAttemptCounts = new Map<string, number>();
    for (const a of quizAttempts) {
      const lid = String(a.lectureId);
      quizAttemptCounts.set(lid, (quizAttemptCounts.get(lid) ?? 0) + 1);
    }
    const completedRowSet = new Set(
      progressRows.filter((r) => r.completed).map((r) => String(r.lectureId)),
    );
    const completedLectureIds = lectures
      .filter((l) => {
        const lid = String(l._id);
        if (l.type !== 'quiz') return completedRowSet.has(lid);
        if (passedQuizSet.has(lid)) return true;
        const maxAttempts = l.quiz?.maxAttempts ?? 0;
        return (
          maxAttempts > 0 && (quizAttemptCounts.get(lid) ?? 0) >= maxAttempts
        );
      })
      .map((l) => String(l._id));
    const gradedAssignmentSet = new Set(
      gradedSubs
        .filter((s) => {
          const a = assignmentById.get(String(s.assignmentId));
          if (a?.type === 'mcq') {
            const passed =
              typeof s.passed === 'boolean'
                ? s.passed
                : (s.score ?? 0) >= (a.passScore ?? 70);
            if (passed) return true;
            const maxAttempts = a.maxAttempts ?? 3;
            return maxAttempts > 0 && (s.attemptsUsed ?? 1) >= maxAttempts;
          }
          return true;
        })
        .map((s) => String(s.assignmentId)),
    );
    const total = lectures.length + assignments.length;
    const done = completedLectureIds.length + gradedAssignmentSet.size;
    const percent =
      total === 0 ? 0 : Math.min(100, Math.floor((done / total) * 100));
    const positions: Record<string, number> = {};
    for (const row of progressRows) {
      if ((row.positionSec ?? 0) > 0)
        positions[row.lectureId] = row.positionSec as number;
    }
    return { total, done, percent, completedLectureIds, positions };
  }

  async recomputeByUserCourse(
    userId: string,
    courseId: string,
  ): Promise<ProgressReport | null> {
    const enrollment = await this.enrollmentModel
      .findOne({ userId, courseId })
      .lean()
      .exec();
    if (!enrollment) return null;
    return this.recompute(enrollment as ReadDocument<EnrollmentDocument>);
  }

  async recompute(
    enrollment: ReadDocument<EnrollmentDocument>,
  ): Promise<ProgressReport> {
    const courseId = enrollment.courseId;
    const { total, done, percent } =
      await this.computeProgressMetrics(enrollment);
    const setPatch: Record<string, unknown> = { progressPercent: percent };
    let completedAt = enrollment.completedAt;
    if (percent >= 100 && total > 0 && !completedAt) {
      completedAt = new Date();
      setPatch.completedAt = completedAt;
    } else if (percent < 100 && completedAt) {
      completedAt = undefined;
    }
    const updateQuery: Record<string, unknown> = { $set: setPatch };
    if (percent < 100 && enrollment.completedAt) {
      updateQuery.$unset = { completedAt: 1 };
    }
    await this.enrollmentModel
      .updateOne({ _id: enrollment._id }, updateQuery)
      .exec();
    // Pesan ucapan selamat dari mentor saat kursus baru saja selesai.
    if (percent >= 100 && total > 0 && !enrollment.completedAt) {
      const course = await this.courseModel
        .findById(courseId)
        .select('title congratsMessage')
        .lean()
        .exec();
      if ((course?.congratsMessage ?? '').trim()) {
        await this.notifications
          .createAndPush([String(enrollment.userId)], {
            type: 'course_congrats',
            title: `Selamat! Anda menyelesaikan "${course?.title}"`,
            body: course?.congratsMessage ?? '',
            ref: { kind: 'course', id: courseId },
          })
          .catch(() => undefined);
      }
    }
    return {
      enrollmentId: String(enrollment._id),
      courseId,
      done,
      total,
      percent,
      completedAt,
    };
  }

  async getProgress(
    userId: string,
    courseId: string,
  ): Promise<
    ProgressReport & { lectureIds: string[]; positions: Record<string, number> }
  > {
    const enrollment = await this.loadEnrollment(userId, courseId);
    const { total, done, percent, completedLectureIds, positions } =
      await this.computeProgressMetrics(enrollment);
    const completedAt =
      percent >= 100 && total > 0 ? enrollment.completedAt : undefined;
    const report: ProgressReport = {
      enrollmentId: String(enrollment._id),
      courseId,
      done,
      total,
      percent,
      completedAt,
    };
    return {
      ...report,
      lectureIds: completedLectureIds,
      positions,
    };
  }

  /** Semua peserta lintas kursus milik seorang mentor (halaman global mentor). */
  async mentorParticipants(mentorId: string): Promise<
    Array<{
      enrollmentId: string;
      courseId: string;
      courseTitle: string;
      userId: string;
      userName: string;
      percent: number;
      completedAt?: Date;
      enrolledAt?: Date;
    }>
  > {
    const courses = await this.courseModel
      .find({ mentorId })
      .select('title')
      .lean()
      .exec();
    const courseIds = courses.map((c) => String(c._id));
    const titleById = new Map(courses.map((c) => [String(c._id), c]));
    const rows = await this.enrollmentModel
      .find({ courseId: { $in: courseIds } })
      .select('_id userId courseId progressPercent completedAt createdAt')
      .sort({ createdAt: -1 })
      .limit(200)
      .lean()
      .exec();
    // Batch nama peserta sekali — hindari N+1 findById per baris.
    const people = await this.usersService.findByIds(
      [...new Set(rows.map((row) => String(row.userId)))],
    );
    const userById = new Map(people.map((u) => [u.id, u]));
    const items = [];
    for (const row of rows) {
      const user = userById.get(String(row.userId));
      if (!user || user.role !== 'student') continue;
      items.push({
        enrollmentId: String(row._id),
        courseId: row.courseId,
        courseTitle: titleById.get(row.courseId)?.title ?? 'Kursus',
        userId: String(row.userId),
        userName: user.name,
        percent: row.progressPercent ?? 0,
        completedAt: row.completedAt ?? undefined,
        enrolledAt: row.createdAt ?? undefined,
      });
    }
    return items;
  }

  async listMine(
    userId: string,
    page = 1,
    limit = 20,
  ): Promise<{ items: EnrollmentWithCourse[]; total: number }> {
    const cond = { userId };
    const [rows, total] = await Promise.all([
      this.enrollmentModel
        .find(cond)
        .select('_id userId courseId source progressPercent lastLectureId completedAt createdAt')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.enrollmentModel.countDocuments(cond).exec(),
    ]);
    const items: EnrollmentWithCourse[] = [];
    const courseIds = [...new Set(rows.map((row) => row.courseId))];
    const [courses, lectureCounts] = await Promise.all([
      this.courseModel
        .find({ _id: { $in: courseIds } })
        .select('title slug status price currency thumbnailKey mentorId')
        .lean()
        .exec(),
      this.lectureModel
        .aggregate<{ _id: string; count: number }>([
          { $match: { courseId: { $in: courseIds } } },
          { $group: { _id: '$courseId', count: { $sum: 1 } } },
        ])
        .exec(),
    ]);
    const byId = new Map(courses.map((course) => [String(course._id), course]));
    const counts = new Map(lectureCounts.map((row) => [row._id, row.count]));
    for (const row of rows) {
      const course = byId.get(row.courseId);
      if (!course) continue;
      const lectureCount = counts.get(row.courseId) ?? 0;
      items.push({
        enrollment: toEnrollmentDetail(row),
        course: {
          id: String(course._id),
          title: course.title,
          slug: course.slug,
          status: course.status,
          price: course.price,
          currency: course.currency ?? 'IDR',
          thumbnailKey: course.thumbnailKey || undefined,
          mentorId: course.mentorId,
          lectureCount,
        },
      });
    }
    return { items, total };
  }

  async adminGrant(
    userId: string,
    courseId: string,
  ): Promise<EnrollmentDocument> {
    const target = await this.usersService.findById(userId);
    if (!target) throw new NotFoundException('User target tidak ditemukan');
    if (!Types.ObjectId.isValid(courseId))
      throw new NotFoundException('Course tidak ditemukan');
    const course = await this.courseModel.findById(courseId).lean().exec();
    if (!course) throw new NotFoundException('Course tidak ditemukan');
    const existing = await this.enrollmentModel
      .findOne({ userId, courseId })
      .select('_id')
      .lean()
      .exec();
    if (existing) return existing as unknown as EnrollmentDocument;
    if (course.status !== 'published')
      throw new BadRequestException('Course belum terbit');
    const created = await this.enrollmentModel.create({
      userId,
      courseId,
      source: 'manual',
      progressPercent: 0,
    });
    await this.courseModel
      .updateOne({ _id: course._id }, { $inc: { studentsCount: 1 } })
      .exec();
    return created;
  }
}

export interface ProgressReport {
  enrollmentId: string;
  courseId: string;
  done: number;
  total: number;
  percent: number;
  completedAt?: Date;
}

export function toEnrollmentDetail(
  doc: ReadDocument<EnrollmentDocument>,
): EnrollmentDetail {
  return {
    id: String(doc._id),
    userId: doc.userId,
    courseId: doc.courseId,
    source: doc.source,
    progressPercent: doc.progressPercent,
    lastLectureId: doc.lastLectureId,
    completedAt: doc.completedAt,
    createdAt: doc.createdAt,
  };
}
