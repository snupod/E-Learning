import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import {
  QuizAttempt,
  QuizAttemptDocument,
} from '../enrollments/enrollments.schema.js';
import { Lecture, LectureDocument } from './curriculum.schema.js';
import { Course, CourseDocument } from './course.schema.js';
import {
  Enrollment,
  EnrollmentDocument,
} from '../enrollments/enrollments.schema.js';
import {
  LectureProgress,
  LectureProgressDocument,
} from '../enrollments/enrollments.schema.js';
import {
  Assignment,
  AssignmentDocument,
  AssignmentSubmission,
  AssignmentSubmissionDocument,
} from '../assignments/assignment.schema.js';
import { UsersService } from '../users/users.service.js';
import {
  DiscussionThread,
  DiscussionThreadDocument,
} from '../discussions/discussions.schema.js';

export interface PendingEssayDto {
  attemptId: string;
  courseId: string;
  courseTitle: string;
  lectureId: string;
  lectureTitle: string;
  userId: string;
  studentName: string;
  createdAt?: Date;
  /** Jawaban esai dipasangkan dengan prompt pertanyaannya. */
  essays: Array<{ prompt: string; answer: string }>;
  /** Skor otomatis bagian MCQ (bila ada). */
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
  lastActivityAt?: Date;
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

export interface MentorStatsDto {
  students: number;
  coursesTotal: number;
  coursesPublished: number;
  coursesDraft: number;
  coursesArchived: number;
  avgRating: number;
  completionRate: number;
  /** Esai kuis yang menunggu dinilai di semua kursus mentor. */
  pendingEssayGrading: number;
  /** Pertanyaan Tanya Jawab yang belum dijawab di semua kursus mentor. */
  unansweredQuestions: number;
}

export interface QuizStatRowDto {
  lectureId: string;
  title: string;
  passScore: number;
  /** Jumlah attempt yang sudah selesai dinilai (bukan 'pending'). */
  attempts: number;
  /** Jumlah attempt lulus. */
  passed: number;
  /** Persentase kelulusan (passed/attempts * 100, dibulatkan). */
  passRate: number;
  /** Rata-rata skor attempt yang sudah dinilai (0-100). */
  avgScore: number;
  /** Jumlah esai yang masih menunggu penilaian untuk kuis ini. */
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

/** Koreksi esai & rekap progres untuk instructor pemilik course / admin. */
@Injectable()
export class MentorInsightsService {
  constructor(
    @InjectModel(QuizAttempt.name)
    private readonly attemptModel: Model<QuizAttemptDocument>,
    @InjectModel(Lecture.name)
    private readonly lectureModel: Model<LectureDocument>,
    @InjectModel(Course.name)
    private readonly courseModel: Model<CourseDocument>,
    @InjectModel(Enrollment.name)
    private readonly enrollmentModel: Model<EnrollmentDocument>,
    @InjectModel(LectureProgress.name)
    private readonly progressModel: Model<LectureProgressDocument>,
    @InjectModel(DiscussionThread.name)
    private readonly threadModel: Model<DiscussionThreadDocument>,
    @InjectModel(Assignment.name)
    private readonly assignmentModel: Model<AssignmentDocument>,
    @InjectModel(AssignmentSubmission.name)
    private readonly submissionModel: Model<AssignmentSubmissionDocument>,
    private readonly usersService: UsersService,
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
    if (user.role === 'admin' || String(course.mentorId) === user.id)
      return course;
    throw new ForbiddenException('Bukan course milik Anda');
  }

  private async lectureQuiz(lectureId: string): Promise<LectureDocument> {
    const lecture = await this.lectureModel
      .findById(lectureId)
      .lean()
      .exec() as unknown as LectureDocument;
    if (!lecture || lecture.type !== 'quiz' || !lecture.quiz)
      throw new NotFoundException('Kuis tidak ditemukan');
    return lecture;
  }

  async listPendingEssays(
    user: AuthenticatedUser,
    courseId: string,
  ): Promise<PendingEssayDto[]> {
    const course = await this.assertCourseOwner(user, courseId);
    const lectureIds = (
      await this.lectureModel
        .find({ courseId })
        .select('_id title quiz')
        .lean()
        .exec() as unknown as LectureDocument[]
    ).map((l) => l);
    const quizMap = new Map<
      string,
      {
        title: string;
        questions: Array<{ prompt: string; type?: 'mcq' | 'essay' }>;
      }
    >();
    for (const l of lectureIds) {
      if (l.quiz) {
        quizMap.set(String(l._id), {
          title: l.title,
          questions: l.quiz.questions,
        });
      }
    }
    const attempts = await this.attemptModel
      .find({ lectureId: { $in: [...quizMap.keys()] }, status: 'pending' })
      .sort({ createdAt: 1 })
      .lean()
      .exec() as unknown as QuizAttemptDocument[];
    const students = await this.usersService.findByIds([
      ...new Set(attempts.map((a) => a.userId)),
    ]);
    const nameById = new Map(students.map((u) => [u.id, u.name]));
    return attempts
      .filter((a) => quizMap.has(a.lectureId))
      .map((a) => {
        const meta = quizMap.get(a.lectureId)!;
        const essayQuestions = meta.questions.filter((q) => q.type === 'essay');
        return {
          attemptId: String(a._id),
          courseId: String(course._id),
          courseTitle: course.title,
          lectureId: a.lectureId,
          lectureTitle: meta.title,
          userId: a.userId,
          studentName: nameById.get(a.userId) ?? 'Siswa',
          createdAt: a.createdAt,
          mcqScore: a.score,
          essays: essayQuestions.map((q, i) => ({
            prompt: q.prompt,
            answer: a.essayAnswers?.[i] ?? '',
          })),
        };
      });
  }

  async gradeEssay(
    user: AuthenticatedUser,
    attemptId: string,
    score: number,
    feedback?: string,
  ): Promise<{ status: string; score: number; passed: boolean }> {
    if (!Types.ObjectId.isValid(attemptId))
      throw new NotFoundException('Attempt tidak ditemukan');
    const attempt = await this.attemptModel.findById(attemptId).exec();
    if (!attempt) throw new NotFoundException('Attempt tidak ditemukan');
    const lecture = await this.lectureQuiz(attempt.lectureId);
    await this.assertCourseOwner(user, String(lecture.courseId));
    if (attempt.status !== 'pending')
      throw new BadRequestException('Attempt sudah dinilai');
    if (!lecture.quiz) throw new NotFoundException('Kuis tidak ditemukan');
    const passed = score >= lecture.quiz.passScore;
    attempt.score = score;
    attempt.passed = passed;
    attempt.status = 'graded';
    attempt.feedback = feedback ?? '';
    attempt.gradedBy = user.id;
    attempt.gradedAt = new Date();
    await attempt.save();
    if (passed)
      await this.recomputeProgress(
        attempt.enrollmentId,
        String(lecture.courseId),
        String(lecture._id),
      );
    return {
      status: attempt.status,
      score: attempt.score,
      passed: attempt.passed,
    };
  }

  /** Tandai materi kuis selesai bila lulus — meniru markLectureComplete tanpa dependensi silang modul. */
  private async recomputeProgress(
    enrollmentId: string,
    courseId: string,
    lectureId: string,
  ): Promise<void> {
    await this.progressModel
      .updateOne(
        { enrollmentId, lectureId },
        {
          $set: {
            completed: true,
            completedAt: new Date(),
            lastWatchedAt: new Date(),
            courseId,
          },
        },
        { upsert: true },
      )
      .exec();
    const enrollment = await this.enrollmentModel
      .findById(enrollmentId)
      .lean()
      .exec() as unknown as EnrollmentDocument | null;
    const [lectures, progressRows, assignments] = await Promise.all([
      this.lectureModel
        .find({ courseId })
        .select('_id type')
        .lean()
        .exec() as unknown as LectureDocument[],
      this.progressModel
        .find({ enrollmentId, completed: true })
        .lean()
        .exec() as unknown as LectureProgressDocument[],
      this.assignmentModel
        .find({ courseId })
        .select('_id type passScore')
        .lean()
        .exec() as unknown as AssignmentDocument[],
    ]);
    const userId = enrollment?.userId ? String(enrollment.userId) : '';
    const quizIds = lectures
      .filter((l) => l.type === 'quiz')
      .map((l) => String(l._id));
    const assignmentIds = assignments.map((a) => String(a._id));
    const assignmentById = new Map(assignments.map((a) => [String(a._id), a]));
    const [passedQuizzes, gradedSubs] = await Promise.all([
      quizIds.length > 0 && userId
        ? this.attemptModel
            .find({ userId, lectureId: { $in: quizIds }, passed: true })
            .select('lectureId')
            .lean()
            .exec()
        : Promise.resolve([]),
      assignmentIds.length > 0 && userId
        ? this.submissionModel
            .find({
              courseId,
              studentId: userId,
              assignmentId: { $in: assignmentIds },
              status: 'graded',
            })
            .select('assignmentId passed score')
            .lean()
            .exec()
        : Promise.resolve([]),
    ]);
    const passedQuizSet = new Set(passedQuizzes.map((a) => String(a.lectureId)));
    const completedRowSet = new Set(progressRows.map((r) => String(r.lectureId)));
    const doneLectures = lectures.filter((l) =>
      l.type === 'quiz'
        ? passedQuizSet.has(String(l._id))
        : completedRowSet.has(String(l._id)),
    ).length;
    const doneAssignments = new Set(
      gradedSubs
        .filter((s) => {
          const a = assignmentById.get(String(s.assignmentId));
          if (a?.type === 'mcq') {
            return typeof s.passed === 'boolean'
              ? s.passed
              : (s.score ?? 0) >= (a.passScore ?? 70);
          }
          return true;
        })
        .map((s) => String(s.assignmentId)),
    ).size;
    const total = lectures.length + assignments.length;
    const done = doneLectures + doneAssignments;
    const percent =
      total === 0 ? 0 : Math.min(100, Math.floor((done / total) * 100));
    await this.enrollmentModel
      .updateOne(
        { _id: enrollmentId },
        {
          $set: {
            progressPercent: percent,
            ...(percent >= 100 && total > 0 ? { completedAt: new Date() } : {}),
          },
          ...(percent < 100 ? { $unset: { completedAt: 1 } } : {}),
        },
      )
      .exec();
  }

  /** Statistik kelulusan kuis per materi kuis: attempt lulus/total attempt (data nyata, bukan estimasi). */
  async quizStats(user: AuthenticatedUser, courseId: string): Promise<QuizStatsDto> {
    const course = await this.assertCourseOwner(user, courseId);
    const quizLectures = (
      await this.lectureModel
        .find({ courseId, type: 'quiz' })
        .select('_id title quiz')
        .sort({ order: 1 })
        .lean()
        .exec() as unknown as LectureDocument[]
    ).filter((l) => l.quiz);
    const lectureIds = quizLectures.map((l) => String(l._id));
    const attempts = lectureIds.length
      ? await this.attemptModel
          .find({ lectureId: { $in: lectureIds } })
          .select('lectureId score passed status')
          .lean()
          .exec() as unknown as QuizAttemptDocument[]
      : [];
    const pendingCounts = new Map<string, number>();
    for (const a of attempts) {
      if (a.status === 'pending') {
        pendingCounts.set(a.lectureId, (pendingCounts.get(a.lectureId) ?? 0) + 1);
      }
    }
    const gradedByLecture = new Map<string, { total: number; passed: number; scoreSum: number }>();
    for (const a of attempts) {
      if (a.status === 'pending') continue;
      const cur = gradedByLecture.get(a.lectureId) ?? { total: 0, passed: 0, scoreSum: 0 };
      cur.total += 1;
      if (a.passed) cur.passed += 1;
      cur.scoreSum += a.score ?? 0;
      gradedByLecture.set(a.lectureId, cur);
    }
    const items: QuizStatRowDto[] = quizLectures.map((l) => {
      const g = gradedByLecture.get(String(l._id)) ?? { total: 0, passed: 0, scoreSum: 0 };
      return {
        lectureId: String(l._id),
        title: l.title,
        passScore: l.quiz!.passScore,
        attempts: g.total,
        passed: g.passed,
        passRate: g.total === 0 ? 0 : Math.round((g.passed / g.total) * 100),
        avgScore: g.total === 0 ? 0 : Math.round(g.scoreSum / g.total),
        pendingEssays: pendingCounts.get(String(l._id)) ?? 0,
      };
    });
    const totalAttempts = items.reduce((s, r) => s + r.attempts, 0);
    const totalPassed = items.reduce((s, r) => s + r.passed, 0);
    const scoreSum = items.reduce((s, r) => s + r.avgScore * r.attempts, 0);
    return {
      course: { id: String(course._id), title: course.title },
      summary: {
        totalAttempts,
        totalPassed,
        overallPassRate:
          totalAttempts === 0 ? 0 : Math.round((totalPassed / totalAttempts) * 100),
        avgScore: totalAttempts === 0 ? 0 : Math.round(scoreSum / totalAttempts),
      },
      items,
    };
  }

  async courseProgress(
    user: AuthenticatedUser,
    courseId: string,
  ): Promise<CourseProgressDto> {
    const course = await this.assertCourseOwner(user, courseId);
    const [enrollments, lectures] = await Promise.all([
      this.enrollmentModel
        .find({ courseId })
        .sort({ updatedAt: -1 })
        .lean()
        .exec() as unknown as EnrollmentDocument[],
      this.lectureModel
        .find({ courseId })
        .select('_id')
        .lean()
        .exec() as unknown as LectureDocument[],
    ]);
    const lectureIds = lectures.map((l) => String(l._id));
    const userIds = enrollments.map((e) => e.userId);
    const [users, progresses, passedAttempts] = await Promise.all([
      this.usersService.findByIds([...new Set(userIds)]),
      this.progressModel
        .find({ courseId, completed: true })
        .lean()
        .exec() as unknown as LectureProgressDocument[],
      this.attemptModel
        .find({
          lectureId: { $in: lectureIds },
          passed: true,
          status: { $ne: 'pending' },
        })
        .select('userId lectureId')
        .lean()
        .exec() as unknown as QuizAttemptDocument[],
    ]);
    const nameById = new Map(
      users.map((u) => [u.id, { name: u.name, email: u.email }]),
    );
    const completedByUser = new Map<string, Set<string>>();
    const lastActivity = new Map<string, Date>();
    for (const p of progresses) {
      const enrollment = enrollments.find(
        (e) => String(e._id) === String(p.enrollmentId),
      );
      if (!enrollment) continue;
      const set = completedByUser.get(enrollment.userId) ?? new Set<string>();
      set.add(p.lectureId);
      completedByUser.set(enrollment.userId, set);
      const at = p.lastWatchedAt ?? p.completedAt ?? p.updatedAt;
      if (
        at &&
        (!lastActivity.get(enrollment.userId) ||
          at > lastActivity.get(enrollment.userId)!)
      ) {
        lastActivity.set(enrollment.userId, at);
      }
    }
    const quizPassedByUser = new Map<string, number>();
    for (const a of passedAttempts) {
      quizPassedByUser.set(a.userId, (quizPassedByUser.get(a.userId) ?? 0) + 1);
    }
    const items: ProgressRowDto[] = enrollments.map((e) => ({
      userId: e.userId,
      name: nameById.get(e.userId)?.name ?? 'Siswa',
      email: nameById.get(e.userId)?.email ?? '',
      percent: e.progressPercent,
      completedLectures: completedByUser.get(e.userId)?.size ?? 0,
      totalLectures: lectureIds.length,
      quizPassed: quizPassedByUser.get(e.userId) ?? 0,
      lastActivityAt: lastActivity.get(e.userId) ?? e.updatedAt,
    }));
    const totalStudents = enrollments.length;
    const avgProgress =
      totalStudents === 0
        ? 0
        : Math.round(items.reduce((s, r) => s + r.percent, 0) / totalStudents);
    const completedCount = enrollments.filter((e) =>
      Boolean(e.completedAt),
    ).length;
    const completionRate =
      totalStudents === 0
        ? 0
        : Math.round((completedCount / totalStudents) * 100);
    const strugglingCount = items.filter((r) => r.percent < 50).length;
    const avgQuizPassed =
      totalStudents === 0
        ? 0
        : Math.round(
            (items.reduce((s, r) => s + r.quizPassed, 0) / totalStudents) * 10,
          ) / 10;
    return {
      course: { id: String(course._id), title: course.title },
      totalStudents,
      totalLectures: lectureIds.length,
      summary: {
        avgProgress,
        completedCount,
        completionRate,
        strugglingCount,
        avgQuizPassed,
      },
      items,
    };
  }

  async exportCourseProgressCsv(
    user: AuthenticatedUser,
    courseId: string,
  ): Promise<string> {
    const data = await this.courseProgress(user, courseId);
    const header = [
      'userId',
      'name',
      'email',
      'percent',
      'completedLectures',
      'totalLectures',
      'quizPassed',
      'lastActivityAt',
    ];
    const lines = [header.join(',')];
    for (const r of data.items) {
      const values = [
        r.userId,
        r.name,
        r.email,
        String(r.percent),
        String(r.completedLectures),
        String(r.totalLectures),
        String(r.quizPassed),
        r.lastActivityAt ? new Date(r.lastActivityAt).toISOString() : '',
      ].map((v) => `"${String(v).replace(/"/g, '""')}"`);
      lines.push(values.join(','));
    }
    return lines.join('\n');
  }

  /** Statistik ringkasan mentor/instructor (tanpa data pendapatan/nominal). */
  async getMentorStats(userId: string): Promise<MentorStatsDto> {
    const [courses, coursesArchived] = await Promise.all([
      this.courseModel
        .find({ mentorId: userId, status: { $ne: 'archived' } })
        .select('_id status ratingAvg ratingCount')
        .exec(),
      this.courseModel
        .countDocuments({ mentorId: userId, status: 'archived' })
        .exec(),
    ]);
    const courseIds = courses.map((c) => String(c._id));
    const coursesTotal = courses.length;
    const coursesPublished = courses.filter(
      (c) => c.status === 'published',
    ).length;
    const coursesDraft = courses.filter(
      (c) =>
        c.status === 'draft' ||
        c.status === 'rejected' ||
        c.status === 'pending_review',
    ).length;

    let students = 0;
    let completedEnrollments = 0;
    let totalEnrollments = 0;
    if (courseIds.length > 0) {
      const [distinctUsers, totalEnroll, completedEnroll] = await Promise.all([
        this.enrollmentModel
          .distinct('userId', { courseId: { $in: courseIds } })
          .exec(),
        this.enrollmentModel
          .countDocuments({ courseId: { $in: courseIds } })
          .exec(),
        this.enrollmentModel
          .countDocuments({
            courseId: { $in: courseIds },
            completedAt: { $ne: null },
          })
          .exec(),
      ]);
      const distinctIds = Array.isArray(distinctUsers)
        ? distinctUsers.map(String)
        : [];
      const enrolledUsers = distinctIds.length
        ? await this.usersService.findByIds(distinctIds)
        : [];
      students = enrolledUsers.filter((u) => u.role === 'student').length;
      totalEnrollments = totalEnroll;
      completedEnrollments = completedEnroll;
    }
    const completionRate =
      totalEnrollments === 0
        ? 0
        : Math.round((completedEnrollments / totalEnrollments) * 100);

    let ratingSum = 0;
    let ratingWeight = 0;
    for (const c of courses) {
      const count = c.ratingCount ?? 0;
      if (count > 0) {
        ratingSum += (c.ratingAvg ?? 0) * count;
        ratingWeight += count;
      }
    }
    const avgRating =
      ratingWeight === 0 ? 0 : Math.round((ratingSum / ratingWeight) * 10) / 10;

    // Esai kuis menunggu dinilai + pertanyaan diskusi belum dijawab.
    let pendingEssayGrading = 0;
    let unansweredQuestions = 0;
    if (courseIds.length > 0) {
      const quizLectureIds = (
        await this.lectureModel
          .find({ courseId: { $in: courseIds }, type: 'quiz' })
          .select('_id')
          .exec()
      ).map((l) => String(l._id));
      const [pending, unanswered] = await Promise.all([
        quizLectureIds.length
          ? this.attemptModel.countDocuments({
              lectureId: { $in: quizLectureIds },
              status: 'pending',
            })
          : Promise.resolve(0),
        this.threadModel.countDocuments({
          courseId: { $in: courseIds },
          replies: { $size: 0 },
        }),
      ]);
      pendingEssayGrading = pending;
      unansweredQuestions = unanswered;
    }

    return {
      students,
      coursesTotal,
      coursesPublished,
      coursesDraft,
      coursesArchived,
      avgRating,
      completionRate,
      pendingEssayGrading,
      unansweredQuestions,
    };
  }
}
