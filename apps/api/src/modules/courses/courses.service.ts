import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { CourseStatus } from '../../shared/index.js';
import type { CategoryDocument } from '../categories/categories.schema.js';
import { Course, CourseDocument } from './course.schema.js';
import type { ReadDocument } from '../../common/utils/read-document.js';
import {
  Lecture,
  LectureDocument,
  Section,
  SectionDocument,
  SubSection,
  SubSectionDocument,
} from './curriculum.schema.js';
import {
  Assignment,
  AssignmentDocument,
} from '../assignments/assignment.schema.js';
import { AuditService } from '../audit/audit.service.js';
import { slugify, randomSuffix } from '../../common/utils/slug.utils.js';
import type {
  CertificateTemplateInput,
  CreateCourseInput,
  ListCoursesQuery,
  ListMentorCoursesQuery,
  UpdateCourseInput,
} from './courses.schemas.js';

const EDITABLE_STATUSES = new Set<CourseStatus>(['draft', 'rejected']);

@Injectable()
export class CoursesService {
  constructor(
    @InjectModel(Course.name) private readonly model: Model<CourseDocument>,
    @InjectModel(Section.name)
    private readonly sectionModel: Model<SectionDocument>,
    @InjectModel(SubSection.name)
    private readonly subSectionModel: Model<SubSectionDocument>,
    @InjectModel(Lecture.name)
    private readonly lectureModel: Model<LectureDocument>,
    @InjectModel(Assignment.name)
    private readonly assignmentModel: Model<AssignmentDocument>,
    private readonly events: EventEmitter2,
    private readonly audit: AuditService,
  ) {}

  async createCourse(
    mentorId: string,
    dto: CreateCourseInput,
  ): Promise<CourseDocument> {
    const slug = await this.uniqueSlug(dto.title);
    const created = await this.model.create({
      title: dto.title,
      slug,
      summary: dto.summary,
      description: dto.description,
      mentorId,
      categoryId: dto.categoryId,
      price: dto.price,
      difficulty: dto.difficulty,
      language: dto.language,
      currency: 'IDR',
      thumbnailKey: dto.thumbnailKey || '',
      learnings: dto.learnings,
      requirements: dto.requirements,
      status: 'draft',
      studentsCount: 0,
    });
    return created;
  }

  private async uniqueSlug(title: string): Promise<string> {
    const base = slugify(title);
    if (!base) throw new BadRequestException('Judul tidak valid');
    for (let i = 0; i < 5; i++) {
      const candidate = i === 0 ? base : `${base}-${randomSuffix(6)}`;
      const exists = await this.model.exists({ slug: candidate });
      if (!exists) return candidate;
    }
    return `${base}-${randomSuffix(10)}`;
  }

  async findById(id: string): Promise<CourseDocument | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    return this.model.findById(id).exec();
  }

  /** Judul batch — dipakai list yang butuh nama kursus per baris (anti N+1). */
  async findByIds(ids: string[]): Promise<Array<{ id: string; title: string }>> {
    const valid = ids.filter((id) => Types.ObjectId.isValid(id));
    if (!valid.length) return [];
    const rows = await this.model
      .find({ _id: { $in: valid } })
      .select('title')
      .lean()
      .exec();
    return rows.map((c) => ({ id: String(c._id), title: c.title }));
  }

  async findBySlug(
    slug: string,
  ): Promise<ReadDocument<CourseDocument> | null> {
    return this.model
      .findOne({ slug })
      .lean()
      .exec() as unknown as ReadDocument<CourseDocument> | null;
  }

  assertOwned(
    course: CourseDocument,
    user: { id: string; role: string },
  ): void {
    if (course.mentorId !== user.id && user.role !== 'admin') {
      throw new ForbiddenException('Bukan course milik Anda');
    }
  }

  assertEditable(course: CourseDocument): void {
    if (!EDITABLE_STATUSES.has(course.status)) {
      throw new BadRequestException('Course sedang direview atau sudah terbit');
    }
  }

  async update(
    mentorId: string,
    courseId: string,
    patch: UpdateCourseInput,
    isAdmin = false,
  ): Promise<CourseDocument> {
    const course = await this.getOwnOrThrow(mentorId, courseId, isAdmin);
    // ALUR REVISI: mentor memperbaiki kursus terbit -> otomatis review ulang.
    // Kursus pending_review tetap boleh diedit (autosave & upload media jalan
    // normal tanpa mengubah status). Admin boleh mengedit status apa pun.
    if (course.status === 'published') {
      if (isAdmin) {
        // simpan langsung tanpa mengubah status
      } else if (course.mentorId === mentorId) {
        course.status = 'pending_review';
        course.rejectionNote = undefined;
      }
    } else if (course.status !== 'pending_review') {
      this.assertEditable(course);
    }
    if (patch.title !== undefined && patch.title !== course.title) {
      course.slug = await this.uniqueSlug(patch.title);
      course.title = patch.title;
    }
    if (patch.summary !== undefined) course.summary = patch.summary;
    if (patch.description !== undefined) course.description = patch.description;
    if (patch.price !== undefined) course.price = patch.price;
    if (patch.difficulty !== undefined) course.difficulty = patch.difficulty;
    if (patch.language !== undefined) course.language = patch.language;
    if (patch.thumbnailKey !== undefined)
      course.thumbnailKey = patch.thumbnailKey;
    if (patch.promoVideoKey !== undefined)
      course.promoVideoKey = patch.promoVideoKey;
    if (patch.learnings !== undefined) course.learnings = patch.learnings;
    if (patch.requirements !== undefined)
      course.requirements = patch.requirements;
    return course.save();
  }

  /** Simpan (atau timpa) template sertifikat kursus. */
  async setCertificateTemplate(
    mentorId: string,
    courseId: string,
    template: CertificateTemplateInput,
    isAdmin = false,
  ): Promise<CourseDocument> {
    const course = await this.getOwnOrThrow(mentorId, courseId, isAdmin);
    course.certificateTemplate = template;
    return course.save();
  }

  /** Hapus template sertifikat (kembali ke desain bawaan). */
  async clearCertificateTemplate(
    mentorId: string,
    courseId: string,
    isAdmin = false,
  ): Promise<CourseDocument> {
    const course = await this.getOwnOrThrow(mentorId, courseId, isAdmin);
    course.certificateTemplate = null;
    return course.save();
  }

  /** Ambil course: pemilik boleh; admin boleh semua course (untuk mengelola). */
  async getOwnOrThrow(
    mentorId: string,
    courseId: string,
    isAdmin = false,
  ): Promise<CourseDocument> {
    const course = await this.findById(courseId);
    if (!course) throw new NotFoundException('Course tidak ditemukan');
    if (!isAdmin && course.mentorId !== mentorId)
      throw new ForbiddenException('Bukan course milik Anda');
    return course;
  }

  /**
   * Hitung checklist kelengkapan kursus ala Udemy: tiap item harus selesai
   * sebelum kursus boleh diajukan review.
   */
  async completenessOf(course: CourseDocument): Promise<{
    items: Array<{ key: string; label: string; done: boolean }>;
    ready: boolean;
  }> {
    const [sectionCount, lectureCount, lectures, hasMcqAssignment] =
      await Promise.all([
        this.sectionModel
          .countDocuments({ courseId: String(course._id) })
          .exec(),
        this.lectureModel
          .countDocuments({ courseId: String(course._id) })
          .exec(),
        this.lectureModel
          .find({ courseId: String(course._id) })
          .select('type videoKey contentBody materialKey quiz')
          .exec(),
        // Tugas pilihan ganda juga menilai pemahaman siswa (nilai otomatis).
        this.assignmentModel
          .exists({ courseId: String(course._id), type: 'mcq' })
          .exec(),
      ]);
    const hasContent = lectures.some(
      (l) =>
        (l.type === 'video' && l.videoKey) ||
        (l.type === 'article' && (l.contentBody ?? '').length > 0) ||
        (l.type === 'file' && l.materialKey),
    );
    const hasQuiz =
      lectures.some((l) => l.type === 'quiz') || Boolean(hasMcqAssignment);

    const items = [
      {
        key: 'detail',
        label:
          'Detail dasar: judul, ringkasan, kategori, tingkat, bahasa & thumbnail',
        done:
          course.title.trim().length >= 4 &&
          course.summary.trim().length >= 10 &&
          Boolean(course.categoryId) &&
          Boolean(course.difficulty) &&
          Boolean(course.language) &&
          Boolean(course.thumbnailKey),
      },
      {
        key: 'description',
        label: 'Deskripsi kursus minimal 100 karakter',
        done: (course.description ?? '').trim().length >= 100,
      },
      {
        key: 'curriculum',
        label: 'Kurikulum terisi: minimal 1 modul & 1 materi',
        done: sectionCount > 0 && lectureCount > 0,
      },
      {
        key: 'content',
        label: 'Minimal satu materi berisi konten (video/artikel/file)',
        done: hasContent,
      },
      {
        key: 'quiz',
        label:
          'Minimal satu kuis — tugas pilihan ganda juga dihitung sebagai kuis',
        done: hasQuiz,
      },
    ];
    return { items, ready: items.every((i) => i.done) };
  }

  async submitForReview(
    mentorId: string,
    courseId: string,
    isAdmin = false,
  ): Promise<CourseDocument> {
    const course = await this.getOwnOrThrow(mentorId, courseId, isAdmin);
    if (!EDITABLE_STATUSES.has(course.status)) {
      throw new BadRequestException('Course sudah menunggu review atau terbit');
    }
    const { items, ready } = await this.completenessOf(course);
    if (!ready) {
      const missing = items
        .filter((i) => !i.done)
        .map((i) => `- ${i.label}`)
        .join('\n');
      throw new BadRequestException(
        `Lengkapi dulu item berikut sebelum mengajukan review:\n${missing}`,
      );
    }
    course.status = 'pending_review';
    course.statusBeforeArchived = undefined;
    course.rejectionNote = undefined;
    return course.save();
  }

  /** Simpan pesan otomatis (welcome & congratulations) untuk siswa. */
  async setMessages(
    mentorId: string,
    courseId: string,
    messages: { welcomeMessage?: string; congratsMessage?: string },
    isAdmin = false,
  ): Promise<CourseDocument> {
    const course = await this.getOwnOrThrow(mentorId, courseId, isAdmin);
    if (messages.welcomeMessage !== undefined)
      course.welcomeMessage = messages.welcomeMessage;
    if (messages.congratsMessage !== undefined)
      course.congratsMessage = messages.congratsMessage;
    return course.save();
  }

  async removeByMentor(
    mentorId: string,
    courseId: string,
  ): Promise<{ success: true }> {
    const course = await this.getOwnOrThrow(mentorId, courseId);
    if (
      !EDITABLE_STATUSES.has(course.status) &&
      course.status !== 'published'
    ) {
      throw new BadRequestException(
        'Course dalam review, tunggu keputusan admin',
      );
    }
    if (course.status === 'published' && course.studentsCount > 0) {
      throw new BadRequestException(
        'Course dengan pendaftar tidak boleh dihapus',
      );
    }
    const wasPublished = course.status === 'published';
    await this.model.deleteOne({ _id: course._id }).exec();
    if (wasPublished) {
      this.events.emit('course.unpublished', { courseId: String(course._id) });
    }
    return { success: true };
  }

  /** Duplikasi kursus (beserta kurikulum, tugas, jadwal live) menjadi draf baru milik mentor. */
  async duplicate(
    mentorId: string,
    courseId: string,
    isAdmin = false,
  ): Promise<CourseDocument> {
    const source = await this.getOwnOrThrow(mentorId, courseId, isAdmin);
    const slug = await this.uniqueSlug(`${source.title} (Salinan)`);
    const created = await this.model.create({
      title: `${source.title} (Salinan)`,
      slug,
      summary: source.summary,
      description: source.description,
      mentorId: source.mentorId,
      categoryId: source.categoryId,
      price: source.price,
      difficulty: source.difficulty,
      language: source.language,
      currency: source.currency ?? 'IDR',
      thumbnailKey: source.thumbnailKey || '',
      learnings: source.learnings ?? [],
      requirements: source.requirements ?? [],
      status: 'draft',
      studentsCount: 0,
      ratingAvg: 0,
      ratingCount: 0,
    });
    const newCourseId = String(created._id);

    // Sections
    const sections = await this.sectionModel
      .find({ courseId: String(source._id) })
      .sort({ order: 1, createdAt: 1 })
      .exec();
    const sectionIdMap = new Map<string, string>();
    for (const sec of sections) {
      const copy = await this.sectionModel.create({
        courseId: newCourseId,
        title: sec.title,
        order: sec.order,
      });
      sectionIdMap.set(String(sec._id), String(copy._id));
    }

    // SubSections
    const subSections = await this.subSectionModel
      .find({ courseId: String(source._id) })
      .sort({ order: 1, createdAt: 1 })
      .exec();
    const subIdMap = new Map<string, string>();
    for (const sub of subSections) {
      const newSectionId = sectionIdMap.get(String(sub.sectionId));
      if (!newSectionId) continue;
      const copy = await this.subSectionModel.create({
        courseId: newCourseId,
        sectionId: newSectionId,
        title: sub.title,
        order: sub.order,
      });
      subIdMap.set(String(sub._id), String(copy._id));
    }

    // Lectures (termasuk quiz)
    const lectures = await this.lectureModel
      .find({ courseId: String(source._id) })
      .sort({ order: 1, createdAt: 1 })
      .exec();
    for (const lec of lectures) {
      const newSectionId = sectionIdMap.get(String(lec.sectionId));
      if (!newSectionId) continue;
      const mappedSub = lec.subSectionId
        ? (subIdMap.get(String(lec.subSectionId)) ?? '')
        : '';
      await this.lectureModel.create({
        courseId: newCourseId,
        sectionId: newSectionId,
        subSectionId: mappedSub,
        title: lec.title,
        type: lec.type,
        contentBody: lec.contentBody ?? '',
        videoKey: lec.videoKey ?? '',
        materialKey: lec.materialKey ?? '',
        materialName: lec.materialName ?? '',
        durationSec: lec.durationSec ?? 0,
        isPreview: Boolean(lec.isPreview),
        order: lec.order,
        quiz: lec.quiz ? lec.quiz : undefined,
      });
    }

    // Assignments (tanpa submission)
    const assignments = await this.assignmentModel
      .find({ courseId: String(source._id) })
      .exec();
    for (const a of assignments) {
      const mappedSection = a.sectionId
        ? (sectionIdMap.get(String(a.sectionId)) ?? '')
        : '';
      const mappedSub = a.subSectionId
        ? (subIdMap.get(String(a.subSectionId)) ?? '')
        : '';
      await this.assignmentModel.create({
        courseId: newCourseId,
        mentorId: source.mentorId,
        subSectionId: mappedSub,
        sectionId: mappedSection,
        title: a.title,
        instructions: a.instructions,
        type: a.type ?? 'essay',
        questions: a.questions ?? [],
        isPreview: a.isPreview ?? false,
        dueAt: a.dueAt,
        maxScore: a.maxScore ?? 100,
        passScore: a.passScore ?? 70,
        maxAttempts: a.maxAttempts ?? 3,
        showAnswers: a.showAnswers ?? false,
      });
    }

    return created;
  }

  async unpublishByMentor(
    mentorId: string,
    courseId: string,
    actor?: { id: string; role: string },
  ): Promise<CourseDocument> {
    const course = await this.getOwnOrThrow(mentorId, courseId);
    if (course.status !== 'published')
      throw new BadRequestException('Course tidak terbit');
    course.status = 'draft';
    course.statusBeforeArchived = undefined;
    course.rejectionNote = undefined;
    const saved = await course.save();
    this.events.emit('course.unpublished', { courseId: String(course._id) });
    await this.audit.log({
      actorId: actor?.id ?? mentorId,
      actorRole: actor?.role ?? 'mentor',
      action: 'course.unpublish',
      targetType: 'course',
      targetId: String(saved._id),
      meta: { title: saved.title },
    });
    return saved;
  }

  async archiveByMentor(
    mentorId: string,
    courseId: string,
    actor?: { id: string; role: string },
  ): Promise<CourseDocument> {
    const course = await this.getOwnOrThrow(mentorId, courseId);
    if (course.status === 'archived')
      throw new BadRequestException('Course sudah diarsip');
    if (course.status === 'pending_review')
      throw new BadRequestException(
        'Course dalam review, tunggu keputusan admin',
      );
    const wasPublished = course.status === 'published';
    course.statusBeforeArchived = course.status;
    course.status = 'archived';
    const saved = await course.save();
    if (wasPublished)
      this.events.emit('course.unpublished', { courseId: String(course._id) });
    await this.audit.log({
      actorId: actor?.id ?? mentorId,
      actorRole: actor?.role ?? 'mentor',
      action: 'course.archive',
      targetType: 'course',
      targetId: String(saved._id),
      meta: { title: saved.title, previousStatus: course.statusBeforeArchived },
    });
    return saved;
  }

  async unarchiveByMentor(
    mentorId: string,
    courseId: string,
    actor?: { id: string; role: string },
  ): Promise<CourseDocument> {
    const course = await this.getOwnOrThrow(mentorId, courseId);
    if (course.status !== 'archived')
      throw new BadRequestException('Course tidak diarsip');
    const restoredStatus: CourseStatus =
      course.statusBeforeArchived === 'published' ||
      (!course.statusBeforeArchived && course.studentsCount > 0)
        ? 'published'
        : (course.statusBeforeArchived ?? 'draft');
    course.status = restoredStatus;
    course.statusBeforeArchived = undefined;
    course.rejectionNote = undefined;
    const saved = await course.save();
    if (restoredStatus === 'published') {
      this.events.emit('course.published', { courseId: String(saved._id) });
    }
    await this.audit.log({
      actorId: actor?.id ?? mentorId,
      actorRole: actor?.role ?? 'mentor',
      action: 'course.unarchive',
      targetType: 'course',
      targetId: String(saved._id),
      meta: { title: saved.title, restoredStatus },
    });
    return saved;
  }

  async listMentorCourses(
    mentorId: string,
    query: ListMentorCoursesQuery,
  ): Promise<Paged<ReadDocument<CourseDocument>>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const cond: Record<string, unknown> = { mentorId };
    if (query.status) cond.status = query.status;
    const [items, total] = await Promise.all([
      this.model
        .find(cond)
        .select(
          '-description -certificateTemplate -welcomeMessage -congratsMessage -learnings -requirements',
        )
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.model.countDocuments(cond).exec(),
    ]);
    return { items, total, page, limit } as Paged<ReadDocument<CourseDocument>>;
  }

  async listAdmin(query: {
    status?: CourseStatus;
    q?: string;
    page?: number;
    limit?: number;
    mentorId?: string;
  }): Promise<Paged<ReadDocument<CourseDocument>>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const cond: Record<string, unknown> = {};
    if (query.mentorId) cond.mentorId = query.mentorId;
    if (query.status) cond.status = query.status;
    else cond.status = { $ne: 'archived' };
    if (query.q) {
      const rx = new RegExp(
        query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        'i',
      );
      cond.$or = [{ title: { $regex: rx } }, { summary: { $regex: rx } }];
    }
    const [items, total] = await Promise.all([
      this.model
        .find(cond)
        .select(
          '-description -certificateTemplate -welcomeMessage -congratsMessage -learnings -requirements',
        )
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.model.countDocuments(cond).exec(),
    ]);
    return { items, total, page, limit } as Paged<ReadDocument<CourseDocument>>;
  }

  /** Tandai/lepas "Program Unggulan" di landing (aksi admin). */
  async setFeatured(
    courseId: string,
    featured: boolean,
    actor?: { id: string; role: string },
  ): Promise<CourseDocument> {
    const course = await this.getOrThrow(courseId);
    course.featured = featured;
    const saved = await course.save();
    await this.audit.log({
      actorId: actor?.id,
      actorRole: actor?.role,
      action: 'course.featured',
      targetType: 'course',
      targetId: String(saved._id),
      meta: { title: saved.title, featured },
    });
    return saved;
  }

  async approve(
    courseId: string,
    actor?: { id: string; role: string },
  ): Promise<CourseDocument> {
    const course = await this.getOrThrow(courseId);
    if (course.status !== 'pending_review')
      throw new BadRequestException('Course tidak sedang menunggu review');
    course.status = 'published';
    course.rejectionNote = undefined;
    const saved = await course.save();
    this.events.emit('course.published', { courseId: String(saved._id) });
    await this.audit.log({
      actorId: actor?.id,
      actorRole: actor?.role,
      action: 'course.approve',
      targetType: 'course',
      targetId: String(saved._id),
      meta: { title: saved.title },
    });
    return saved;
  }

  async reject(
    courseId: string,
    note: string,
    actor?: { id: string; role: string },
  ): Promise<CourseDocument> {
    const course = await this.getOrThrow(courseId);
    if (course.status !== 'pending_review')
      throw new BadRequestException('Course tidak sedang menunggu review');
    course.status = 'rejected';
    course.rejectionNote = note;
    const saved = await course.save();
    await this.audit.log({
      actorId: actor?.id,
      actorRole: actor?.role,
      action: 'course.reject',
      targetType: 'course',
      targetId: String(saved._id),
      meta: { title: saved.title, note },
    });
    return saved;
  }

  private async getOrThrow(courseId: string): Promise<CourseDocument> {
    const course = await this.findById(courseId);
    if (!course) throw new NotFoundException('Course tidak ditemukan');
    return course;
  }

  async listPublished(
    query: ListCoursesQuery,
  ): Promise<Paged<ReadDocument<CourseDocument>>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const cond: Record<string, unknown> = { status: 'published' };
    if (query.categoryId) cond.categoryId = query.categoryId;
    if (query.freeOnly) cond.price = 0;
    if (query.featured !== undefined) cond.featured = query.featured;
    if (query.difficulty) cond.difficulty = query.difficulty;
    if (query.language) cond.language = query.language;
    if (query.q) {
      const rx = new RegExp(
        query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        'i',
      );
      cond.$or = [{ title: { $regex: rx } }, { summary: { $regex: rx } }];
    }
    const sortSpec: Record<string, 1 | -1> =
      query.sort === 'popular' ? { studentsCount: -1 } : { createdAt: -1 };
    const [items, total] = await Promise.all([
      this.model
        .find(cond)
        .select(
          '-description -certificateTemplate -welcomeMessage -congratsMessage -learnings -requirements',
        )
        .sort(sortSpec)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.model.countDocuments(cond).exec(),
    ]);
    return { items, total, page, limit };
  }

  async listByCategory(
    category: CategoryDocument,
  ): Promise<ReadDocument<CourseDocument>[]> {
    return this.model
      .find({ categoryId: String(category._id), status: 'published' })
      .select(
        '-description -certificateTemplate -welcomeMessage -congratsMessage -learnings -requirements',
      )
      .sort({ studentsCount: -1 })
      .limit(10)
      .lean()
      .exec() as unknown as ReadDocument<CourseDocument>[];
  }

  async listPublishedAll(): Promise<ReadDocument<CourseDocument>[]> {
    return this.model
      .find({ status: 'published' })
      .select(
        '-description -certificateTemplate -welcomeMessage -congratsMessage -learnings -requirements',
      )
      .sort({ createdAt: -1 })
      .lean()
      .exec() as unknown as ReadDocument<CourseDocument>[];
  }
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}
