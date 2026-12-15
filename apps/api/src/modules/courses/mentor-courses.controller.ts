import { Controller, Delete, Get, Patch, Post, Put, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { CoursesService } from './courses.service.js';
import { CurriculumService } from './curriculum.service.js';
import { toCourseCardDto } from './course.presenter.js';
import {
  ZBody,
  ZParam,
  ZQuery,
} from '../../common/decorators/z-params.decorator.js';
import {
  certificateTemplateSchema,
  courseMessagesSchema,
  createCourseSchema,
  lectureCreateSchema,
  lectureUpdateSchema,
  listMentorCoursesQuerySchema,
  sectionCreateSchema,
  sectionUpdateSchema,
  subSectionCreateSchema,
  subSectionUpdateSchema,
  updateCourseSchema,
} from './courses.schemas.js';
import { quizSetSchema } from '../enrollments/enrollments.schemas.js';
import type { QuizSetInput } from '../enrollments/enrollments.schemas.js';
import type {
  CertificateTemplateInput,
  CourseMessagesInput,
  CreateCourseInput,
  LectureCreateInput,
  LectureUpdateInput,
  ListMentorCoursesQuery,
  SectionCreateInput,
  SectionUpdateInput,
  SubSectionCreateInput,
  SubSectionUpdateInput,
  UpdateCourseInput,
} from './courses.schemas.js';
import { MediaService } from '../media/media.service.js';
import { UsersService } from '../users/users.service.js';
import { CategoriesService } from '../categories/categories.service.js';
import { MentorInsightsService } from './mentor-insights.service.js';
import { essayGradeSchema } from '../enrollments/enrollments.schemas.js';
import type { EssayGradeInput } from '../enrollments/enrollments.schemas.js';
import { objectIdsSchema } from '../auth/auth.schemas.js';

@Roles('mentor', 'admin')
@Controller('mentor/courses')
export class MentorCoursesController {
  constructor(
    private readonly coursesService: CoursesService,
    private readonly curriculumService: CurriculumService,
    private readonly usersService: UsersService,
    private readonly categoriesService: CategoriesService,
    private readonly mediaService: MediaService,
    private readonly insights: MentorInsightsService,
  ) {}

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @ZBody(createCourseSchema) body: CreateCourseInput,
  ) {
    const course = await this.coursesService.createCourse(user.id, body);
    return this.detail(user, String(course._id));
  }

  @Get()
  async listMine(
    @CurrentUser() user: AuthenticatedUser,
    @ZQuery(listMentorCoursesQuerySchema) query: ListMentorCoursesQuery,
  ) {
    const { items, total, page, limit } =
      await this.coursesService.listMentorCourses(user.id, query);
    const cards = await this.decorate(items);
    return { items: cards, total, page, limit };
  }

  /** Ringkasan statistik mentor (non-keuangan). */
  @Get('dashboard-stats')
  async dashboardStats(@CurrentUser() user: AuthenticatedUser) {
    return this.insights.getMentorStats(user.id);
  }

  @Get(':id')
  async detail(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
  ) {
    const course = await this.coursesService.getOwnOrThrow(
      user.id,
      id,
      user.role === 'admin',
    );
    const [card] = await this.decorate([course]);
    const curriculum = await this.curriculumService.listSectionsWithLectures(
      id,
      { withVideoKey: true },
    );
    return {
      course: {
        ...card,
        description: course.description,
        learnings: course.learnings,
        requirements: course.requirements,
        rejectionNote: course.rejectionNote,
        thumbnailKey: course.thumbnailKey || undefined,
        promoVideoKey: course.promoVideoKey || undefined,
        certificateTemplate: course.certificateTemplate ?? null,
      },
      curriculum,
    };
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
    @ZBody(updateCourseSchema) body: UpdateCourseInput,
  ) {
    await this.coursesService.update(user.id, id, body, user.role === 'admin');
    return this.detail(user, id);
  }

  /** Simpan template sertifikat (gambar desain + posisi persen nama & kode). */
  @Put(':id/certificate-template')
  async setCertificateTemplate(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
    @ZBody(certificateTemplateSchema) body: CertificateTemplateInput,
  ) {
    const course = await this.coursesService.setCertificateTemplate(
      user.id,
      id,
      body,
      user.role === 'admin',
    );
    return { certificateTemplate: course.certificateTemplate ?? null };
  }

  /** Reset template sertifikat (kembali ke desain bawaan). */
  @Delete(':id/certificate-template')
  async clearCertificateTemplate(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
  ) {
    await this.coursesService.clearCertificateTemplate(
      user.id,
      id,
      user.role === 'admin',
    );
    return { certificateTemplate: null };
  }

  /** Checklist kelengkapan kursus (ala Udemy) — dipakai panel mentor. */
  @Get(':id/completeness')
  async completeness(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
  ) {
    const course = await this.coursesService.getOwnOrThrow(
      user.id,
      id,
      user.role === 'admin',
    );
    return this.coursesService.completenessOf(course);
  }

  /** Ambil pesan otomatis (welcome & congratulations) yang tersimpan. */
  @Get(':id/messages')
  async getMessages(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
  ) {
    const course = await this.coursesService.getOwnOrThrow(
      user.id,
      id,
      user.role === 'admin',
    );
    return {
      welcomeMessage: course.welcomeMessage ?? '',
      congratsMessage: course.congratsMessage ?? '',
    };
  }

  /** Simpan pesan otomatis: welcome (saat enroll) & congratulations (selesai). */
  @Patch(':id/messages')
  async setMessages(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
    @ZBody(courseMessagesSchema) body: CourseMessagesInput,
  ) {
    await this.coursesService.setMessages(
      user.id,
      id,
      body,
      user.role === 'admin',
    );
    const course = await this.coursesService.findById(id);
    return {
      welcomeMessage: course?.welcomeMessage ?? '',
      congratsMessage: course?.congratsMessage ?? '',
    };
  }

  @Post(':id/submit')
  async submit(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
  ) {
    const course = await this.coursesService.submitForReview(
      user.id,
      id,
      user.role === 'admin',
    );
    return { status: course.status };
  }

  @Post(':id/unpublish')
  async unpublish(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
  ) {
    const course = await this.coursesService.unpublishByMentor(
      user.id,
      id,
      user,
    );
    return { status: course.status };
  }

  @Post(':id/archive')
  async archive(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
  ) {
    const course = await this.coursesService.archiveByMentor(user.id, id, user);
    return { status: course.status };
  }

  @Post(':id/unarchive')
  async unarchive(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
  ) {
    const course = await this.coursesService.unarchiveByMentor(
      user.id,
      id,
      user,
    );
    return { status: course.status };
  }

  @Delete(':id')
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
  ) {
    await this.coursesService.removeByMentor(user.id, id);
    return { success: true };
  }

  @Post(':id/duplicate')
  async duplicate(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
  ) {
    const course = await this.coursesService.duplicate(
      user.id,
      id,
      user.role === 'admin',
    );
    return { id: String(course._id), slug: course.slug, status: course.status };
  }

  @Post(':id/sections')
  async createSection(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) courseId: string,
    @ZBody(sectionCreateSchema) body: SectionCreateInput,
  ) {
    const section = await this.curriculumService.createSection(
      user.id,
      courseId,
      body,
      user.role === 'admin',
    );
    return {
      id: String(section._id),
      title: section.title,
      order: section.order,
    };
  }

  @Patch('sections/:sectionId')
  async updateSection(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('sectionId', objectIdsSchema) sectionId: string,
    @ZBody(sectionUpdateSchema) body: SectionUpdateInput,
  ) {
    const section = await this.curriculumService.updateSection(
      user.id,
      sectionId,
      body,
      user.role === 'admin',
    );
    return {
      id: String(section._id),
      title: section.title,
      order: section.order,
    };
  }

  @Delete('sections/:sectionId')
  async removeSection(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('sectionId', objectIdsSchema) sectionId: string,
  ) {
    return this.curriculumService.removeSection(
      user.id,
      sectionId,
      user.role === 'admin',
    );
  }

  @Post('sections/:sectionId/subsections')
  async createSubSection(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('sectionId', objectIdsSchema) sectionId: string,
    @ZBody(subSectionCreateSchema) body: SubSectionCreateInput,
  ) {
    const sub = await this.curriculumService.createSubSection(
      user.id,
      sectionId,
      body,
      user.role === 'admin',
    );
    return { id: String(sub._id), title: sub.title, order: sub.order };
  }

  @Patch('subsections/:subSectionId')
  async updateSubSection(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('subSectionId', objectIdsSchema) subSectionId: string,
    @ZBody(subSectionUpdateSchema) body: SubSectionUpdateInput,
  ) {
    const sub = await this.curriculumService.updateSubSection(
      user.id,
      subSectionId,
      body,
      user.role === 'admin',
    );
    return { id: String(sub._id), title: sub.title, order: sub.order };
  }

  @Delete('subsections/:subSectionId')
  async removeSubSection(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('subSectionId', objectIdsSchema) subSectionId: string,
  ) {
    return this.curriculumService.removeSubSection(
      user.id,
      subSectionId,
      user.role === 'admin',
    );
  }

  @Post('sections/:sectionId/lectures')
  async createLecture(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('sectionId', objectIdsSchema) sectionId: string,
    @ZBody(lectureCreateSchema) body: LectureCreateInput,
  ) {
    const lecture = await this.curriculumService.createLecture(
      user.id,
      sectionId,
      body,
      user.role === 'admin',
    );
    return {
      id: String(lecture._id),
      title: lecture.title,
      type: lecture.type,
      order: lecture.order,
      subSectionId: lecture.subSectionId || undefined,
    };
  }

  @Patch('lectures/:lectureId')
  async updateLecture(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('lectureId', objectIdsSchema) lectureId: string,
    @ZBody(lectureUpdateSchema) body: LectureUpdateInput,
  ) {
    const lecture = await this.curriculumService.updateLecture(
      user.id,
      lectureId,
      body,
      user.role === 'admin',
    );
    return {
      id: String(lecture._id),
      title: lecture.title,
      type: lecture.type,
      order: lecture.order,
      videoKey: lecture.videoKey,
      durationSec: lecture.durationSec,
    };
  }

  @Delete('lectures/:lectureId')
  async removeLecture(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('lectureId', objectIdsSchema) lectureId: string,
  ) {
    return this.curriculumService.removeLecture(
      user.id,
      lectureId,
      user.role === 'admin',
    );
  }

  @Post('lectures/:lectureId/quiz')
  async setQuiz(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('lectureId', objectIdsSchema) lectureId: string,
    @ZBody(quizSetSchema) body: QuizSetInput,
  ) {
    const updated = await this.curriculumService.setQuiz(
      user.id,
      lectureId,
      body,
      user.role === 'admin',
    );
    return { id: String(updated._id), type: updated.type, quiz: updated.quiz };
  }

  @Get('lectures/:lectureId/quiz')
  async getQuiz(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('lectureId', objectIdsSchema) lectureId: string,
  ) {
    const quiz = await this.curriculumService.getQuiz(
      user.id,
      lectureId,
      user.role === 'admin',
    );
    return { quiz };
  }

  @Get(':id/progress')
  async courseProgress(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
  ) {
    return this.insights.courseProgress(user, id);
  }

  @Get(':id/progress/export')
  async exportProgress(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
    @Res() res: Response,
  ) {
    const csv = await this.insights.exportCourseProgressCsv(user, id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="course-progress.csv"',
    );
    res.send('\ufeff' + csv);
  }

  @Get(':id/quiz-grading')
  async pendingEssays(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
  ) {
    return { items: await this.insights.listPendingEssays(user, id) };
  }

  @Get(':id/quiz-stats')
  async quizStats(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
  ) {
    return this.insights.quizStats(user, id);
  }

  @Post(':id/quiz-grading/:attemptId/grade')
  async gradeEssay(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) _id: string,
    @ZParam('attemptId', objectIdsSchema) attemptId: string,
    @ZBody(essayGradeSchema) body: EssayGradeInput,
  ) {
    return this.insights.gradeEssay(user, attemptId, body.score, body.feedback);
  }

  private async decorate(
    docs: Awaited<ReturnType<CoursesService['listMentorCourses']>>['items'],
  ) {
    // Batch mentor & kategori sekali — hindari 2N lookup per baris.
    const [mentors, categories] = await Promise.all([
      this.usersService.findByIds([
        ...new Set(docs.map((doc) => doc.mentorId)),
      ]),
      this.categoriesService.list(),
    ]);
    const mentorNames = new Map(mentors.map((m) => [m.id, m.name]));
    const categoryNames = new Map(categories.map((c) => [c.id, c.name]));
    return Promise.all(
      docs.map(async (doc) => {
        const thumbnail = await (doc.thumbnailKey
          ? this.mediaService
              .createPresignedPlayback(doc.thumbnailKey)
              .catch(() => undefined)
          : Promise.resolve(undefined));
        return toCourseCardDto(doc, {
          mentorName: mentorNames.get(doc.mentorId) ?? 'Mentor',
          categoryName: categoryNames.get(doc.categoryId) ?? '-',
          thumbnailUrl: thumbnail?.url,
        });
      }),
    );
  }
}
