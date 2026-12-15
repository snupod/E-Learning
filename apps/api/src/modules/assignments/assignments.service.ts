import { placedAssignmentFilter, isAssignmentPlaced } from './assignment-placement.js';
import { matchesAssignmentAnswer } from './assignment-answer.js';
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
  Assignment,
  AssignmentDocument,
  AssignmentSubmission,
  AssignmentSubmissionDocument,
} from './assignment.schema.js';
import { Course, CourseDocument } from '../courses/course.schema.js';
import {
  Enrollment,
  EnrollmentDocument,
} from '../enrollments/enrollments.schema.js';
import {
  QuizAttempt,
  QuizAttemptDocument,
} from '../enrollments/enrollments.schema.js';
import { Lecture, LectureDocument } from '../courses/curriculum.schema.js';
import { UsersService } from '../users/users.service.js';
import { EnrollmentsService } from '../enrollments/enrollments.service.js';
import type {
  AssignmentCreateInput,
  AssignmentUpdateInput,
  SubmissionCreateInput,
  SubmissionGradeInput,
} from './assignments.schemas.js';

export interface AssignmentQuestionDto {
  prompt: string;
  options: string[];
  /** Hanya untuk mentor/pemilik; siswa tidak menerima ini. */
  correctIndex?: number;
  /** true = pilihan ganda kompleks (beberapa jawaban benar). */
  multi?: boolean;
  /** Kunci jamak — hanya untuk mentor/pemilik (multi=true). */
  correctIndexes?: number[];
}

export interface AssignmentReviewItem {
  index: number;
  correct: boolean;
  /** Hanya diisi jika lulus atau percobaan sudah habis. */
  correctIndex?: number;
  /** Kunci jamak (multi=true) — hanya bila kunci boleh ditampilkan. */
  answerIndexes?: number[];
}

export interface AssignmentDto {
  id: string;
  courseId: string;
  subSectionId?: string;
  sectionId?: string;
  order: number;
  title: string;
  instructions: string;
  type: 'essay' | 'mcq';
  questions?: AssignmentQuestionDto[];
  isPreview?: boolean;
  dueAt?: Date;
  maxScore: number;
  passScore?: number;
  maxAttempts?: number;
  showAnswers?: boolean;
  createdAt?: Date;
  submissionsCount: number;
}

export interface MySubmissionDto {
  id: string;
  text: string;
  fileKey?: string;
  fileName?: string;
  /** Jawaban pilihan ganda per soal: angka (tunggal) atau array angka (multi). */
  answers?: Array<number | number[]>;
  status: 'submitted' | 'graded';
  score?: number;
  feedback?: string;
  submittedAt?: Date;
  gradedAt?: Date;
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

export interface SubmissionRowDto extends MySubmissionDto {
  assignmentId: string;
  assignmentTitle: string;
  maxScore: number;
  studentId: string;
  studentName: string;
  studentEmail: string;
}

export interface GradeRowDto {
  kind: 'quiz' | 'assignment';
  courseId: string;
  courseTitle: string;
  title: string;
  submittedAt?: Date;
  status: string;
  score?: number;
  maxScore: number;
  passed?: boolean;
  feedback?: string;
}

@Injectable()
export class AssignmentsService {
  constructor(
    @InjectModel(Assignment.name)
    private readonly assignmentModel: Model<AssignmentDocument>,
    @InjectModel(AssignmentSubmission.name)
    private readonly submissionModel: Model<AssignmentSubmissionDocument>,
    @InjectModel(Course.name)
    private readonly courseModel: Model<CourseDocument>,
    @InjectModel(Enrollment.name)
    private readonly enrollmentModel: Model<EnrollmentDocument>,
    @InjectModel(QuizAttempt.name)
    private readonly attemptModel: Model<QuizAttemptDocument>,
    @InjectModel(Lecture.name)
    private readonly lectureModel: Model<LectureDocument>,
    private readonly usersService: UsersService,
    private readonly enrollmentsService: EnrollmentsService,
  ) {}

  private async findCourse(courseId: string): Promise<Course> {
    if (!Types.ObjectId.isValid(courseId))
      throw new NotFoundException('Course tidak ditemukan');
    const course = await this.courseModel
      .findById(courseId)
      .lean()
      .exec() as unknown as Course;
    if (!course) throw new NotFoundException('Course tidak ditemukan');
    return course;
  }

  /** Mentor pemilik course / admin boleh mengelola. */
  private async assertManager(
    user: AuthenticatedUser,
    courseId: string,
  ): Promise<Course> {
    const course = await this.findCourse(courseId);
    if (user.role === 'admin' || String(course.mentorId) === user.id)
      return course;
    throw new ForbiddenException('Bukan course milik Anda');
  }

  /** Peserta yang enroll, pemilik course, atau admin boleh melihat. */
  private async assertReader(
    user: AuthenticatedUser,
    courseId: string,
  ): Promise<Course> {
    const course = await this.findCourse(courseId);
    if (user.role === 'admin' || String(course.mentorId) === user.id)
      return course;
    const enrolled = await this.enrollmentModel
      .findOne({ userId: user.id, courseId })
      .select('_id')
      .lean()
      .exec();
    if (!enrolled) throw new ForbiddenException('Khusus peserta course ini');
    return course;
  }

  private toDto(
    a: AssignmentDocument,
    submissionsCount: number,
    opts: { forStudent?: boolean } = {},
  ): AssignmentDto {
    const type = (a.type as 'essay' | 'mcq') ?? 'essay';
    const questions =
      type === 'mcq'
        ? (a.questions ?? []).map((q) => ({
            prompt: q.prompt,
            options: q.options,
            multi: q.multi ?? false,
            ...(opts.forStudent
              ? {}
              : {
                  correctIndex: q.correctIndex,
                  ...(q.multi ? { correctIndexes: q.correctIndexes ?? [] } : {}),
                }),
          }))
        : undefined;
    return {
      id: String(a._id),
      courseId: a.courseId,
      subSectionId: a.subSectionId || undefined,
      sectionId: a.sectionId || undefined,
      order: a.order ?? 0,
      title: a.title,
      instructions: a.instructions,
      type,
      questions,
      isPreview: a.isPreview || undefined,
      dueAt: a.dueAt,
      maxScore: a.maxScore,
      passScore: type === 'mcq' ? (a.passScore ?? 70) : undefined,
      maxAttempts: type === 'mcq' ? (a.maxAttempts ?? 3) : undefined,
      showAnswers: type === 'mcq' ? Boolean(a.showAnswers) : undefined,
      createdAt: a.createdAt,
      submissionsCount,
    };
  }

  private buildMcqSubmissionDetails(
    a: AssignmentDocument,
    s: AssignmentSubmissionDocument,
  ): Pick<
    MySubmissionDto,
    'attemptsUsed' | 'attemptsLeft' | 'passed' | 'correct' | 'total' | 'review'
  > {
    const passScore = a.passScore ?? 70;
    const maxAttempts = a.maxAttempts ?? 3;
    const questions = a.questions ?? [];
    const answers = s.answers ?? [];
    const evaluated = questions.map((q, i) => {
      const correct = matchesAssignmentAnswer(q, answers[i]);
      return {
        index: i,
        correct,
        answerIndex: q.correctIndex,
        ...(q.multi ? { answerIndexes: [...new Set(q.correctIndexes ?? [])] } : {}),
      };
    });
    const correct =
      typeof s.correctCount === 'number' && s.totalQuestions
        ? s.correctCount
        : evaluated.filter((e) => e.correct).length;
    const total = s.totalQuestions && s.totalQuestions > 0 ? s.totalQuestions : questions.length;
    const attemptsUsed = s.attemptsUsed && s.attemptsUsed > 0 ? s.attemptsUsed : 1;
    const attemptsLeft = Math.max(0, maxAttempts - attemptsUsed);
    const passed =
      typeof s.passed === 'boolean'
        ? s.passed
        : s.status === 'graded' && (s.score ?? 0) >= passScore;
    const revealAnswerKey = Boolean(a.showAnswers);
    return {
      attemptsUsed,
      attemptsLeft,
      passed,
      correct,
      total,
      review: evaluated.map((e) => ({
        index: e.index,
        correct: e.correct,
        ...(revealAnswerKey ? { correctIndex: e.answerIndex } : {}),
        ...(revealAnswerKey && e.answerIndexes
          ? { answerIndexes: e.answerIndexes }
          : {}),
      })),
    };
  }

  // ===== Instructor =====

  async create(
    user: AuthenticatedUser,
    courseId: string,
    input: AssignmentCreateInput,
  ): Promise<AssignmentDto> {
    const course = await this.assertManager(user, courseId);
    const dueAt = input.dueAt ? new Date(input.dueAt) : undefined;
    if (dueAt && Number.isNaN(dueAt.getTime()))
      throw new BadRequestException('Tanggal tenggat tidak valid');
    const type = input.type ?? 'essay';
    const created = await this.assignmentModel.create({
      courseId,
      mentorId: String(course.mentorId),
      subSectionId: input.subSectionId ?? '',
      sectionId: input.sectionId ?? '',
      title: input.title,
      instructions: input.instructions,
      type,
      questions: type === 'mcq' ? (input.questions ?? []) : [],
      dueAt,
      maxScore: input.maxScore ?? 100,
      passScore: type === 'mcq' ? (input.passScore ?? 70) : undefined,
      maxAttempts: type === 'mcq' ? (input.maxAttempts ?? 3) : undefined,
      showAnswers: type === 'mcq' ? Boolean(input.showAnswers) : undefined,
    });
    return this.toDto(created, 0);
  }

  async update(
    user: AuthenticatedUser,
    assignmentId: string,
    input: AssignmentUpdateInput,
  ): Promise<AssignmentDto> {
    const found = await this.loadAssignment(user, assignmentId);
    const a = found.assignment;
    if (input.title !== undefined) a.title = input.title;
    if (input.instructions !== undefined) a.instructions = input.instructions;
    if (input.subSectionId !== undefined) a.subSectionId = input.subSectionId;
    if (input.sectionId !== undefined) a.sectionId = input.sectionId;
    if (input.order !== undefined) a.order = input.order;
    if (input.dueAt !== undefined)
      a.dueAt = input.dueAt ? new Date(input.dueAt) : undefined;
    if (input.maxScore !== undefined) a.maxScore = input.maxScore;
    if (input.passScore !== undefined) a.passScore = input.passScore;
    if (input.maxAttempts !== undefined) a.maxAttempts = input.maxAttempts;
    if (input.showAnswers !== undefined) a.showAnswers = input.showAnswers;
    if (input.type !== undefined) a.type = input.type;
    if (input.questions !== undefined) a.questions = input.questions;
    if (input.isPreview !== undefined) a.isPreview = input.isPreview;
    await a.save();
    const count = await this.submissionModel
      .countDocuments({ assignmentId })
      .exec();
    return this.toDto(a, count);
  }

  async remove(
    user: AuthenticatedUser,
    assignmentId: string,
  ): Promise<{ success: true }> {
    await this.loadAssignment(user, assignmentId);
    await Promise.all([
      this.assignmentModel.deleteOne({ _id: assignmentId }).exec(),
      this.submissionModel.deleteMany({ assignmentId }).exec(),
    ]);
    return { success: true };
  }

  private async loadAssignment(
    user: AuthenticatedUser,
    assignmentId: string,
  ): Promise<{ assignment: AssignmentDocument; course: Course }> {
    if (!Types.ObjectId.isValid(assignmentId))
      throw new NotFoundException('Tugas tidak ditemukan');
    const assignment = await this.assignmentModel
      .findById(assignmentId)
      .lean()
      .exec() as unknown as AssignmentDocument;
    if (!assignment) throw new NotFoundException('Tugas tidak ditemukan');
    const course = await this.assertManager(user, assignment.courseId);
    return { assignment, course };
  }

  async listForMentor(
    user: AuthenticatedUser,
    courseId: string,
  ): Promise<AssignmentDto[]> {
    await this.assertManager(user, courseId);
    const rows = await this.assignmentModel
      .find({ courseId })
      .sort({ createdAt: 1 })
      .lean()
      .exec() as unknown as AssignmentDocument[];
    const counts = await this.submissionModel
      .aggregate<{ _id: string; count: number }>([
        { $match: { courseId } },
        { $group: { _id: '$assignmentId', count: { $sum: 1 } } },
      ])
      .exec();
    const countMap = new Map(counts.map((c) => [String(c._id), c.count]));
    return rows.map((a) => this.toDto(a, countMap.get(String(a._id)) ?? 0));
  }

  async listSubmissions(
    user: AuthenticatedUser,
    assignmentId: string,
  ): Promise<SubmissionRowDto[]> {
    const { assignment } = await this.loadAssignment(user, assignmentId);
    const subs = await this.submissionModel
      .find({ assignmentId })
      .sort({ updatedAt: -1 })
      .lean()
      .exec() as unknown as AssignmentSubmissionDocument[];
    const students = await this.usersService.findByIds([
      ...new Set(subs.map((s) => s.studentId)),
    ]);
    const byId = new Map(students.map((u) => [u.id, u]));
    return subs.map((s) => ({
      id: String(s._id),
      assignmentId,
      assignmentTitle: assignment.title,
      maxScore: assignment.maxScore,
      studentId: s.studentId,
      studentName: byId.get(s.studentId)?.name ?? 'Siswa',
      studentEmail: byId.get(s.studentId)?.email ?? '',
      text: s.text ?? '',
      fileKey: s.fileKey || undefined,
      fileName: s.fileName || undefined,
      answers: s.answers?.length ? s.answers : undefined,
      status: s.status,
      score: s.score,
      feedback: s.feedback || undefined,
      submittedAt: s.createdAt,
      gradedAt: s.gradedAt,
    }));
  }

  async gradeSubmission(
    user: AuthenticatedUser,
    submissionId: string,
    input: SubmissionGradeInput,
  ): Promise<SubmissionRowDto> {
    if (!Types.ObjectId.isValid(submissionId))
      throw new NotFoundException('Pengumpulan tidak ditemukan');
    const sub = await this.submissionModel.findById(submissionId).exec();
    if (!sub) throw new NotFoundException('Pengumpulan tidak ditemukan');
    const assignment = await this.assignmentModel
      .findById(sub.assignmentId)
      .exec();
    if (!assignment) throw new NotFoundException('Tugas tidak ditemukan');
    await this.assertManager(user, assignment.courseId);
    if (input.score > assignment.maxScore) {
      throw new BadRequestException(
        `Nilai melebihi batas maksimal ${assignment.maxScore}`,
      );
    }
    sub.score = input.score;
    sub.feedback = input.feedback ?? '';
    sub.status = 'graded';
    sub.gradedBy = user.id;
    sub.gradedAt = new Date();
    await sub.save();
    await this.enrollmentsService.recomputeByUserCourse(
      sub.studentId,
      assignment.courseId,
    );
    const students = await this.usersService.findByIds([sub.studentId]);
    return {
      id: String(sub._id),
      assignmentId: assignment.id,
      assignmentTitle: assignment.title,
      maxScore: assignment.maxScore,
      studentId: sub.studentId,
      studentName: students[0]?.name ?? 'Siswa',
      studentEmail: students[0]?.email ?? '',
      text: sub.text ?? '',
      fileKey: sub.fileKey || undefined,
      fileName: sub.fileName || undefined,
      answers: sub.answers?.length ? sub.answers : undefined,
      status: sub.status,
      score: sub.score,
      feedback: sub.feedback || undefined,
      submittedAt: sub.createdAt,
      gradedAt: sub.gradedAt,
    };
  }

  // ===== Student =====

  async listForStudent(
    user: AuthenticatedUser,
    courseId: string,
  ): Promise<StudentAssignmentDto[]> {
    await this.assertReader(user, courseId);
    const [rows, mine] = await Promise.all([
      this.assignmentModel
        .find({ courseId, ...placedAssignmentFilter })
        .sort({ createdAt: 1 })
        .lean()
        .exec() as unknown as AssignmentDocument[],
      this.submissionModel
        .find({ courseId, studentId: user.id })
        .lean()
        .exec() as unknown as AssignmentSubmissionDocument[],
    ]);
    const mineByAssignment = new Map(mine.map((s) => [s.assignmentId, s]));
    return rows.map((a) => {
      const s = mineByAssignment.get(String(a._id));
      const mcqDetails =
        s && a.type === 'mcq' ? this.buildMcqSubmissionDetails(a, s) : {};
      return {
        ...this.toDto(a, 0, { forStudent: true }),
        mySubmission: s
          ? {
              id: String(s._id),
              text: s.text ?? '',
              fileKey: s.fileKey || undefined,
              fileName: s.fileName || undefined,
              answers: s.answers?.length ? s.answers : undefined,
              status: s.status,
              score: s.score,
              feedback: s.feedback || undefined,
              submittedAt: s.createdAt,
              gradedAt: s.gradedAt,
              ...mcqDetails,
            }
          : undefined,
      };
    });
  }

  async submit(
    user: AuthenticatedUser,
    assignmentId: string,
    input: SubmissionCreateInput,
  ): Promise<MySubmissionDto> {
    if (!Types.ObjectId.isValid(assignmentId))
      throw new NotFoundException('Tugas tidak ditemukan');
    const assignment = await this.assignmentModel
      .findById(assignmentId)
      .lean()
      .exec() as unknown as AssignmentDocument;
    if (!assignment) throw new NotFoundException('Tugas tidak ditemukan');
    if (!isAssignmentPlaced(assignment)) throw new NotFoundException('Tugas belum dipasang ke modul');
    const enrolled = await this.enrollmentModel
      .findOne({ userId: user.id, courseId: assignment.courseId })
      .select('_id')
      .lean()
      .exec();
    if (user.role !== 'admin' && !enrolled)
      throw new ForbiddenException('Khusus peserta course ini');
    const existing = await this.submissionModel
      .findOne({ assignmentId, studentId: user.id })
      .lean()
      .exec() as unknown as AssignmentSubmissionDocument | null;

    const type = (assignment.type as 'essay' | 'mcq') ?? 'essay';

    // Tugas pilihan ganda: nilai otomatis, mendukung batas nilai lulus & maksimal percobaan.
    if (type === 'mcq') {
      const passScore = assignment.passScore ?? 70;
      const maxAttempts = assignment.maxAttempts ?? 3;
      const priorAttempts = existing
        ? existing.attemptsUsed && existing.attemptsUsed > 0
          ? existing.attemptsUsed
          : 1
        : 0;
      const alreadyPassed = existing
        ? typeof existing.passed === 'boolean'
          ? existing.passed
          : existing.status === 'graded' && (existing.score ?? 0) >= passScore
        : false;
      if (alreadyPassed) {
        throw new BadRequestException(
          'Kuis pilihan ganda sudah lulus, tidak perlu mengulang',
        );
      }
      if (priorAttempts >= maxAttempts && maxAttempts > 0) {
        // maxAttempts 0 = tanpa batas percobaan.
        throw new BadRequestException('Kesempatan mencoba sudah habis');
      }

      const questions = assignment.questions ?? [];
      const answers = input.answers ?? [];
      if (answers.length < questions.length) {
        throw new BadRequestException('Jawab semua soal pilihan ganda');
      }
      let correct = 0;
      questions.forEach((q, i) => {
        if (matchesAssignmentAnswer(q, answers[i])) correct += 1;
      });
      const total = questions.length;
      const score =
        total > 0 ? Math.round((correct / total) * assignment.maxScore) : 0;
      const passed = score >= passScore;
      const attemptsUsed = priorAttempts + 1;
      const saved = await this.submissionModel
        .findOneAndUpdate(
          { assignmentId, studentId: user.id },
          {
            $set: {
              courseId: assignment.courseId,
              text: '',
              fileKey: '',
              fileName: '',
              answers,
              status: 'graded',
              score,
              attemptsUsed,
              passed,
              correctCount: correct,
              totalQuestions: total,
              feedback: `Benar ${correct} dari ${total} soal.`,
              gradedAt: new Date(),
            },
            $setOnInsert: { assignmentId, studentId: user.id },
          },
          { upsert: true, returnDocument: 'after' },
        )
        .exec();
      if (!saved) throw new NotFoundException('Gagal menyimpan jawaban');
      await this.enrollmentsService.recomputeByUserCourse(
        user.id,
        assignment.courseId,
      );
      const mcqDetails = this.buildMcqSubmissionDetails(assignment, saved);
      return {
        id: String(saved._id),
        text: '',
        answers: saved.answers ?? [],
        status: saved.status,
        score: saved.score,
        feedback: saved.feedback || undefined,
        submittedAt: saved.createdAt,
        gradedAt: saved.gradedAt,
        ...mcqDetails,
      };
    }

    if (existing && existing.status === 'graded') {
      throw new BadRequestException(
        'Tugas sudah dinilai, tidak bisa dikumpul ulang',
      );
    }

    // Tugas esai: teks/file, dinilai manual.
    const text = input.text ?? '';
    const fileKey = input.fileKey ?? '';
    const fileName = input.fileName ?? '';
    if (!text && !fileKey)
      throw new BadRequestException('Isi jawaban atau lampirkan file');
    let saved: AssignmentSubmissionDocument;
    if (existing) {
      existing.text = text;
      existing.fileKey = fileKey;
      existing.fileName = fileName;
      existing.answers = [];
      saved = await existing.save();
    } else {
      saved = await this.submissionModel.create({
        assignmentId,
        courseId: assignment.courseId,
        studentId: user.id,
        text,
        fileKey,
        fileName,
        answers: [],
        status: 'submitted',
      });
    }
    return {
      id: String(saved._id),
      text: saved.text ?? '',
      fileKey: saved.fileKey || undefined,
      fileName: saved.fileName || undefined,
      status: saved.status,
      score: saved.score,
      feedback: saved.feedback || undefined,
      submittedAt: saved.createdAt,
      gradedAt: saved.gradedAt,
    };
  }

  /** Rekap nilai siswa: percobaan kuis + pengumpulan tugas. */
  async myGrades(userId: string): Promise<{ items: GradeRowDto[] }> {
    const [attempts, subs] = await Promise.all([
      this.attemptModel
        .find({ userId })
        .sort({ createdAt: -1 })
        .limit(200)
        .lean()
        .exec() as unknown as QuizAttemptDocument[],
      this.submissionModel
        .find({ studentId: userId })
        .sort({ updatedAt: -1 })
        .limit(200)
        .lean()
        .exec() as unknown as AssignmentSubmissionDocument[],
    ]);
    const lectureIds = [...new Set(attempts.map((a) => a.lectureId))];
    const lectures = await this.lectureModel
      .find({ _id: { $in: lectureIds } })
      .select('title courseId quiz')
      .lean()
      .exec() as unknown as LectureDocument[];
    const courseIdSet = new Set<string>([
      ...subs.map((s) => s.courseId),
      ...lectures.map((l) => String(l.courseId)),
    ]);
    const courses = await this.courseModel
      .find({ _id: { $in: [...courseIdSet] } })
      .select('title')
      .lean()
      .exec() as unknown as CourseDocument[];
    const lectureById = new Map(lectures.map((l) => [String(l._id), l]));
    const courseTitle = new Map(courses.map((c) => [String(c._id), c.title]));
    const items: GradeRowDto[] = [];
    for (const a of attempts) {
      const lecture = lectureById.get(a.lectureId);
      if (!lecture) continue;
      items.push({
        kind: 'quiz',
        courseId: String(lecture.courseId),
        courseTitle: courseTitle.get(String(lecture.courseId)) ?? 'Kursus',
        title: lecture.title,
        submittedAt: a.createdAt,
        status: a.status,
        score: a.score,
        maxScore: 100,
        passed: a.passed,
        feedback: a.feedback || undefined,
      });
    }
    for (const s of subs) {
      const assignment = await this.assignmentModel
        .findById(s.assignmentId)
        .select('title maxScore')
        .exec();
      if (!assignment) continue;
      items.push({
        kind: 'assignment',
        courseId: s.courseId,
        courseTitle: courseTitle.get(s.courseId) ?? 'Kursus',
        title: assignment.title,
        submittedAt: s.createdAt,
        status: s.status,
        score: s.score,
        maxScore: assignment.maxScore,
        feedback: s.feedback || undefined,
      });
    }
    return { items };
  }
}
