import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { EnrollmentsService } from '../enrollments/enrollments.service.js';
import {
  QuizAttempt,
  QuizAttemptDocument,
} from '../enrollments/enrollments.schema.js';
import { CurriculumService } from '../courses/curriculum.service.js';
import { MediaService } from '../media/media.service.js';
import { Course, CourseDocument } from '../courses/course.schema.js';
import { UsersService } from '../users/users.service.js';
import { CategoriesService } from '../categories/categories.service.js';
import { toCourseCardDto } from '../courses/course.presenter.js';
import type {
  LectureQuiz,
  LectureQuizQuestion,
} from '../courses/curriculum.schema.js';
import { gradeQuiz } from '../../common/utils/grade-quiz.utils.js';
import { kuisSelesai } from '../../telemetry/business-metrics.js';
import type {
  GradeResult,
  QuizAnswer,
} from '../../common/utils/grade-quiz.utils.js';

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
  /** true bila mentor mengizinkan siswa mengunduh file materi. */
  materialDownloadable?: boolean;
  body?: string;
  quiz?: {
    passScore: number;
    maxAttempts: number;
    attemptsUsed: number;
    attemptsLeft: number;
    passed: boolean;
    /** Skor tertinggi yang pernah dicapai siswa pada kuis ini (null bila belum pernah mengerjakan). */
    bestScore: number | null;
    /** True bila attempt terakhir menunggu penilaian esai. */
    pendingReview: boolean;
    essayCount: number;
    /** Opsi mentor: siswa melihat penanda benar/salah setelah mengirim. */
    showAnswers: boolean;
    questions: Array<{
      prompt: string;
      type: 'mcq' | 'essay';
      options?: string[];
    }>;
  };
}

/** Penanda per soal setelah submit — hanya dikirim bila kuis mengaktifkan showAnswers. */
export interface AttemptReviewItem {
  index: number;
  /** Jawaban siswa benar (hanya soal mcq). */
  correct: boolean;
  /** Indeks kunci jawaban (hanya soal mcq). */
  correctIndex?: number;
}

export interface AttemptResult {
  score: number;
  passed: boolean;
  correct: number;
  total: number;
  attemptsUsed: number;
  attemptsLeft: number;
  /** True bila ada esai → skor menunggu penilaian instructor. */
  pendingReview: boolean;
  /** Review per soal — hanya bila kuis mengaktifkan showAnswers. */
  review?: AttemptReviewItem[];
  progress: { percent: number; done: number; total: number };
}

@Injectable()
export class LearningService {
  constructor(
    private readonly enrollmentsService: EnrollmentsService,
    private readonly curriculumService: CurriculumService,
    private readonly mediaService: MediaService,
    @InjectModel(QuizAttempt.name)
    private readonly attemptModel: Model<QuizAttemptDocument>,
    @InjectModel(Course.name)
    private readonly courseModel: Model<CourseDocument>,
    @Optional() private readonly usersService?: UsersService,
    @Optional() private readonly categoriesService?: CategoriesService,
  ) {}

  async getCourse(user: { id: string; role?: string }, courseId: string) {
    if (!Types.ObjectId.isValid(courseId)) {
      throw new NotFoundException('Course tidak ditemukan');
    }
    const course = await this.courseModel.findById(courseId).lean().exec();
    if (!course) {
      throw new NotFoundException('Course tidak ditemukan');
    }
    const canPreview =
      user.role === 'admin' || String(course.mentorId) === user.id;
    if (!canPreview) {
      await this.enrollmentsService.loadEnrollment(user.id, courseId);
    }
    if (
      course.status !== 'published' &&
      course.status !== 'archived' &&
      !canPreview
    ) {
      throw new ForbiddenException('Course belum terbit');
    }

    const [mentor, category, thumbnail] = await Promise.all([
      this.usersService
        ? this.usersService.findById(course.mentorId)
        : Promise.resolve(null),
      this.categoriesService
        ? this.categoriesService.getCategoryById(course.categoryId)
        : Promise.resolve(null),
      course.thumbnailKey
        ? this.mediaService
            .createPresignedPlayback(course.thumbnailKey)
            .catch(() => undefined)
        : Promise.resolve(undefined),
    ]);

    const card = toCourseCardDto(course, {
      mentorName: mentor?.name ?? 'Mentor',
      categoryName: category?.name ?? '-',
      thumbnailUrl: thumbnail?.url,
    });

    const curriculum =
      await this.curriculumService.listSectionsWithLectures(courseId);
    const toPublicLecture = (l: {
      id: string;
      title: string;
      type: 'video' | 'article' | 'quiz' | 'file' | 'discussion';
      order: number;
      durationSec: number;
      hasVideo: boolean;
      subSectionId?: string;
      isPreview?: boolean;
    }) => ({
      id: l.id,
      title: l.title,
      type: l.type,
      order: l.order,
      durationSec: l.durationSec,
      hasVideo: l.hasVideo,
      subSectionId: l.subSectionId,
      isPreview: Boolean(l.isPreview),
    });

    const publicCurriculum = curriculum.map((section) => ({
      id: section.id,
      title: section.title,
      order: section.order,
      lectures: section.lectures.map(toPublicLecture),
      subsections: section.subsections.map((sub) => ({
        id: sub.id,
        title: sub.title,
        order: sub.order,
        lectures: sub.lectures.map(toPublicLecture),
      })),
    }));

    return {
      course: {
        ...card,
        description: course.description,
        learnings: course.learnings,
        requirements: course.requirements,
        mentor: {
          id: String(mentor?._id ?? ''),
          name: card.mentorName,
          bio: mentor?.bio ?? '',
        },
        category: category
          ? { id: category.id, name: category.name, slug: category.slug }
          : null,
        thumbnailKey: course.thumbnailKey || undefined,
        promoVideoUrl: course.promoVideoKey
          ? (
              await this.mediaService.createPresignedPlayback(
                course.promoVideoKey,
              )
            ).url
          : undefined,
      },
      curriculum: publicCurriculum,
    };
  }

  async getLecture(
    user: { id: string; role?: string },
    courseId: string,
    lectureId: string,
  ): Promise<LearnLectureDto> {
    const found = await this.curriculumService.lectureWithCourse(lectureId);
    if (!found || String(found.course._id) !== courseId) {
      throw new NotFoundException('Lecture tidak ditemukan');
    }
    const { course } = found;
    const canPreview =
      user.role === 'admin' || String(course.mentorId) === user.id;
    if (!canPreview) {
      await this.enrollmentsService.loadEnrollment(user.id, courseId);
    } else {
      // pemilik/admin boleh pratinjau tanpa enrollment; jika terdaftar, biarkan (akses tetap valid)
      try {
        await this.enrollmentsService.loadEnrollment(user.id, courseId);
      } catch {
        /* preview mode: no enrollment required */
      }
    }
    const { lecture } = found;
    const base = {
      id: String(lecture._id),
      title: lecture.title,
      type: lecture.type,
      order: lecture.order,
      sectionId: String(lecture.sectionId),
      subSectionId: lecture.subSectionId ?? '',
      durationSec: lecture.durationSec ?? 0,
    };
    if (lecture.type === 'video' && lecture.videoKey) {
      const playback = await this.mediaService.createPresignedPlayback(
        lecture.videoKey,
      );
      return {
        ...base,
        videoUrl: playback.url,
        videoKey: lecture.videoKey,
        expiresIn: playback.expiresIn,
      } as LearnLectureDto & { expiresIn: number };
    }
    if (lecture.type === 'article') {
      return { ...base, body: lecture.contentBody ?? '' };
    }
    if (lecture.type === 'file') {
      if (!lecture.materialKey)
        return {
          ...base,
          materialName: lecture.materialName ?? '',
          materialDownloadable: Boolean(lecture.materialDownloadable),
        };
      const preview = await this.mediaService.createPresignedPlayback(
        lecture.materialKey,
        'inline',
      );
      const download = lecture.materialDownloadable
        ? await this.mediaService.createPresignedPlayback(
            lecture.materialKey,
            'attachment',
          )
        : undefined;
      return {
        ...base,
        previewUrl: preview.url,
        downloadUrl: download?.url,
        materialName: lecture.materialName ?? 'Materi',
        materialDownloadable: Boolean(lecture.materialDownloadable),
        expiresIn: download?.expiresIn ?? preview.expiresIn,
      } as LearnLectureDto & { expiresIn: number };
    }
    if (lecture.type === 'quiz' && lecture.quiz) {
      return {
        ...base,
        quiz: await this.quizMeta(user.id, String(lecture._id), lecture.quiz),
      };
    }
    return base;
  }

  private async quizMeta(
    userId: string,
    lectureId: string,
    quiz: LectureQuiz,
  ): Promise<NonNullable<LearnLectureDto['quiz']>> {
    const [used, passed, pending, best] = await Promise.all([
      this.attemptModel.countDocuments({ lectureId, userId }).exec(),
      this.attemptModel.exists({ lectureId, userId, passed: true }).exec(),
      this.attemptModel.exists({ lectureId, userId, status: 'pending' }).exec(),
      this.attemptModel
        .findOne({ lectureId, userId })
        .sort({ score: -1 })
        .select('score')
        .lean()
        .exec(),
    ]);
    return {
      passScore: quiz.passScore,
      maxAttempts: quiz.maxAttempts,
      attemptsUsed: used,
      attemptsLeft: Math.max(0, quiz.maxAttempts - used),
      passed: Boolean(passed),
      pendingReview: Boolean(pending),
      bestScore: best?.score ?? null,
      essayCount: quiz.questions.filter(
        (q: LectureQuizQuestion) => q.type === 'essay',
      ).length,
      showAnswers: Boolean(quiz.showAnswers),
      questions: quiz.questions.map((q: LectureQuizQuestion) => ({
        prompt: q.prompt,
        type: q.type === 'essay' ? ('essay' as const) : ('mcq' as const),
        ...(q.type === 'essay' ? {} : { options: q.options ?? [] }),
      })),
    };
  }

  async attemptQuiz(
    user: { id: string; role?: string },
    courseId: string,
    lectureId: string,
    answers: QuizAnswer[],
  ): Promise<AttemptResult> {
    // Admin diperlakukan sama seperti mentor: pratinjau bersifat read-only.
    // Tanpa ini admin yang punya enrollment bisa mengerjakan kuis dan
    // menghasilkan nilai/record attempt — inkonsisten dengan mentor (komplen QC).
    if (user.role === 'admin') {
      throw new ForbiddenException(
        'Mode pratinjau hanya melihat — kuis hanya dapat dikerjakan siswa yang terdaftar',
      );
    }
    const enrollment = await this.enrollmentsService.loadEnrollment(
      user.id,
      courseId,
    );
    const found = await this.curriculumService.lectureWithCourse(lectureId);
    if (!found || String(found.course._id) !== courseId) {
      throw new NotFoundException('Lecture tidak ditemukan');
    }
    const { lecture, course } = found;
    // Mentor pemilik/admin boleh menguji kuis di kursus draft miliknya sendiri.
    const ownerOrAdmin =
      user.role === 'admin' || String(course.mentorId) === user.id;
    if (
      course.status !== 'published' &&
      course.status !== 'archived' &&
      !ownerOrAdmin
    )
      throw new ForbiddenException('Course belum terbit');
    if (lecture.type !== 'quiz' || !lecture.quiz) {
      throw new NotFoundException('Lecture ini bukan kuis');
    }
    if (lecture.quiz.questions.length !== answers.length) {
      throw new NotFoundException(
        'Jumlah jawaban tidak sesuai jumlah pertanyaan',
      );
    }
    const priorAttempt = await this.attemptModel
      .findOne({ lectureId, userId: user.id, passed: true })
      .select('_id')
      .lean()
      .exec();
    if (priorAttempt) {
      throw new ForbiddenException('Kuis sudah lulus, tidak perlu mengulang');
    }
    const priorCount = await this.attemptModel
      .countDocuments({ lectureId, userId: user.id })
      .exec();
    if (priorCount >= lecture.quiz.maxAttempts) {
      throw new ForbiddenException('Kesempatan mencoba kuis sudah habis');
    }
    const result: GradeResult = gradeQuiz(lecture.quiz, answers);
    // Pisahkan jawaban MCQ (angka) dan esai (teks) sesuai urutan pertanyaan.
    const mcqAnswers = answers.map((a) => (typeof a === 'number' ? a : -1));
    const essayAnswers = answers.filter(
      (a): a is string => typeof a === 'string',
    );
    await this.attemptModel.create({
      enrollmentId: String(enrollment._id),
      lectureId,
      userId: user.id,
      answers: mcqAnswers,
      essayAnswers,
      score: result.score,
      passed: result.passed,
      status: result.hasEssay ? 'pending' : 'auto',
    });
    kuisSelesai.add(1, { passed: result.passed, has_essay: result.hasEssay });
    let progress: AttemptResult['progress'] = {
      percent: enrollment.progressPercent,
      done: 0,
      total: 0,
    };
    // Hanya attempt MCQ murni yang lulus otomatis — esai menunggu penilaian instructor.
    if (result.passed) {
      const report = await this.enrollmentsService.markLectureComplete(
        user.id,
        courseId,
        lectureId,
      );
      progress = {
        percent: report.percent,
        done: report.done,
        total: report.total,
      };
    }
    const used = priorCount + 1;
    const attemptsLeft = Math.max(0, lecture.quiz.maxAttempts - used);
    // Kunci jawaban dikirim hanya bila Mentor mengaktifkan opsi showAnswers.
    const revealAnswerKey = Boolean(lecture.quiz.showAnswers);
    const review: AttemptReviewItem[] = lecture.quiz.questions.reduce<
      AttemptReviewItem[]
    >((acc, q: LectureQuizQuestion, i: number) => {
      if (q.type !== 'essay') {
        acc.push({
          index: i,
          correct:
            typeof answers[i] === 'number' && answers[i] === q.answerIndex,
          ...(revealAnswerKey ? { correctIndex: q.answerIndex } : {}),
        });
      }
      return acc;
    }, []);
    return {
      score: result.score,
      passed: result.passed,
      correct: result.correct,
      total: result.total,
      attemptsUsed: used,
      attemptsLeft,
      pendingReview: result.hasEssay,
      ...(review ? { review } : {}),
      progress,
    };
  }
}
