import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import sanitizeHtml from 'sanitize-html';
import type { ReadDocument } from '../../common/utils/read-document.js';
import { Course, CourseDocument } from './course.schema.js';
import {
  Lecture,
  LectureDocument,
  Section,
  SectionDocument,
  SubSection,
  SubSectionDocument,
  type LectureQuiz,
  type LectureQuizQuestion,
} from './curriculum.schema.js';
import type {
  LectureCreateInput,
  LectureUpdateInput,
  SectionCreateInput,
  SectionUpdateInput,
  SubSectionCreateInput,
  SubSectionUpdateInput,
} from './courses.schemas.js';

/** Bersihkan HTML artikel: hanya tag/atribut aman yang diizinkan. */
export function sanitizeArticleHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      'p',
      'br',
      'b',
      'strong',
      'i',
      'em',
      'u',
      's',
      'strike',
      'mark',
      'h1',
      'h2',
      'h3',
      'h4',
      'ul',
      'ol',
      'li',
      'blockquote',
      'code',
      'pre',
      'a',
      'img',
      'figure',
      'figcaption',
      'span',
      'div',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
    ],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      img: ['src', 'alt', 'width'],
      span: ['data-type'],
    },
    allowedSchemes: ['http', 'https'],
  });
}

@Injectable()
export class CurriculumService {
  constructor(
    @InjectModel(Section.name)
    private readonly sectionModel: Model<SectionDocument>,
    @InjectModel(SubSection.name)
    private readonly subSectionModel: Model<SubSectionDocument>,
    @InjectModel(Lecture.name)
    private readonly lectureModel: Model<LectureDocument>,
    @InjectModel(Course.name)
    private readonly courseModel: Model<CourseDocument>,
  ) {}

  private async assertCourseEditable(
    courseId: string,
    mentorId: string,
    isAdmin = false,
  ): Promise<CourseDocument> {
    if (!Types.ObjectId.isValid(courseId))
      throw new NotFoundException('Course tidak ditemukan');
    const course = await this.courseModel.findById(courseId).exec();
    if (!course) throw new NotFoundException('Course tidak ditemukan');
    // Admin boleh mengelola kurikulum course milik instructor mana pun.
    if (!isAdmin && course.mentorId !== mentorId)
      throw new ForbiddenException('Bukan course milik Anda');
    // ALUR REVISI: mentor boleh memperbaiki kursus TERBIT. Perubahan pertama
    // otomatis mengembalikannya ke antrean review (pending_review) — siswa
    // tetap bisa mengakses materi via enrollment, sertifikat tetap sah.
    if (
      !isAdmin &&
      course.status === 'published' &&
      course.mentorId === mentorId
    ) {
      course.status = 'pending_review';
      course.rejectionNote = undefined;
      await course.save();
      console.log(
        `[Kurikulum] Course "${course.title}" masuk review ulang (revisi mentor).`,
      );
    }
    // pending_review tetap boleh dilanjutkan revisinya oleh mentor pemilik.
    return course;
  }

  async listSectionsWithLectures(
    courseId: string,
    opts: { withVideoKey?: boolean } = {},
  ): Promise<SectionWithLectures[]> {
    if (!Types.ObjectId.isValid(courseId)) return [];
    const [sections, subsections, lectures] = await Promise.all([
      this.sectionModel
        .find({ courseId: String(courseId) })
        .sort({ order: 1, createdAt: 1 })
        .lean()
        .exec() as unknown as SectionDocument[],
      this.subSectionModel
        .find({ courseId: String(courseId) })
        .sort({ order: 1, createdAt: 1 })
        .lean()
        .exec() as unknown as SubSectionDocument[],
      this.lectureModel
        .find({ courseId: String(courseId) })
        .sort({ order: 1, createdAt: 1 })
        .lean()
        .exec() as unknown as LectureDocument[],
    ]);
    const toSummary = (l: LectureDocument): LectureSummaryDto => ({
      id: String(l._id),
      title: l.title,
      type: l.type,
      order: l.order,
      durationSec: l.durationSec ?? 0,
      hasVideo: Boolean(l.videoKey),
      subSectionId: l.subSectionId || undefined,
      isPreview: Boolean(l.isPreview),
      contentBody: l.type === 'article' ? l.contentBody : undefined,
      videoKey: opts.withVideoKey ? (l.videoKey ?? undefined) : undefined,
      materialKey: opts.withVideoKey ? (l.materialKey ?? undefined) : undefined,
      materialName:
        l.type === 'file' ? (l.materialName ?? undefined) : undefined,
      materialDownloadable: l.type === 'file'
        ? Boolean(l.materialDownloadable)
        : undefined,
    });
    return sections.map((s) => ({
      id: String(s._id),
      title: s.title,
      order: s.order,
      // Materi langsung di bab (tanpa sub-bab) — kompatibel data lama.
      lectures: lectures
        .filter((l) => String(l.sectionId) === String(s._id) && !l.subSectionId)
        .map(toSummary),
      subsections: subsections
        .filter((sub) => String(sub.sectionId) === String(s._id))
        .map((sub) => ({
          id: String(sub._id),
          title: sub.title,
          order: sub.order,
          lectures: lectures
            .filter((l) => l.subSectionId === String(sub._id))
            .map(toSummary),
        })),
    }));
  }

  async createSubSection(
    mentorId: string,
    sectionId: string,
    dto: SubSectionCreateInput,
    isAdmin = false,
  ): Promise<SubSectionDocument> {
    const section = await this.getSectionOwned(sectionId, mentorId, {
      editable: true,
      isAdmin,
    });
    const count = await this.subSectionModel
      .countDocuments({ sectionId: String(section._id) })
      .exec();
    const order = dto.order ?? count;
    return this.subSectionModel.create({
      courseId: String(section.courseId),
      sectionId: String(section._id),
      title: dto.title,
      order,
    });
  }

  async updateSubSection(
    mentorId: string,
    subSectionId: string,
    dto: SubSectionUpdateInput,
    isAdmin = false,
  ): Promise<SubSectionDocument> {
    const sub = await this.getSubSectionOwned(subSectionId, mentorId, {
      editable: true,
      isAdmin,
    });
    if (dto.title !== undefined) sub.title = dto.title;
    if (dto.order !== undefined) sub.order = dto.order;
    return sub.save();
  }

  async removeSubSection(
    mentorId: string,
    subSectionId: string,
    isAdmin = false,
  ): Promise<{ success: true }> {
    const sub = await this.getSubSectionOwned(subSectionId, mentorId, {
      editable: true,
      isAdmin,
    });
    // Materi di dalamnya tetap aman: turun ke posisi "langsung di bab".
    await this.lectureModel
      .updateMany(
        { subSectionId: String(sub._id) },
        { $set: { subSectionId: '' } },
      )
      .exec();
    await this.subSectionModel.deleteOne({ _id: sub._id }).exec();
    return { success: true };
  }

  private async getSubSectionOwned(
    subSectionId: string,
    mentorId: string,
    opts: { editable?: boolean; isAdmin?: boolean } = {},
  ): Promise<SubSectionDocument> {
    if (!Types.ObjectId.isValid(subSectionId))
      throw new NotFoundException('Sub-bab tidak ditemukan');
    const sub = await this.subSectionModel.findById(subSectionId).exec();
    if (!sub) throw new NotFoundException('Sub-bab tidak ditemukan');
    const section = await this.getSectionOwned(
      String(sub.sectionId),
      mentorId,
      opts,
    );
    if (String(sub.courseId) !== String(section.courseId))
      throw new NotFoundException('Sub-bab tidak ditemukan');
    return sub;
  }

  async createSection(
    mentorId: string,
    courseId: string,
    dto: SectionCreateInput,
    isAdmin = false,
  ): Promise<SectionDocument> {
    await this.assertCourseEditable(courseId, mentorId, isAdmin);
    const count = await this.sectionModel.countDocuments({ courseId }).exec();
    const order = dto.order ?? count;
    return this.sectionModel.create({ courseId, title: dto.title, order });
  }

  async updateSection(
    mentorId: string,
    sectionId: string,
    dto: SectionUpdateInput,
    isAdmin = false,
  ): Promise<SectionDocument> {
    const section = await this.getSectionOwned(sectionId, mentorId, {
      editable: true,
      isAdmin,
    });
    if (dto.title !== undefined) section.title = dto.title;
    if (dto.order !== undefined) section.order = dto.order;
    return section.save();
  }

  async removeSection(
    mentorId: string,
    sectionId: string,
    isAdmin = false,
  ): Promise<{ success: true }> {
    const section = await this.getSectionOwned(sectionId, mentorId, {
      editable: true,
      isAdmin,
    });
    await this.lectureModel
      .deleteMany({ sectionId: String(section._id) })
      .exec();
    await this.subSectionModel
      .deleteMany({ sectionId: String(section._id) })
      .exec();
    await this.sectionModel.deleteOne({ _id: section._id }).exec();
    return { success: true };
  }

  async createLecture(
    mentorId: string,
    sectionId: string,
    dto: LectureCreateInput,
    isAdmin = false,
  ): Promise<LectureDocument> {
    const section = await this.getSectionOwned(sectionId, mentorId, {
      editable: true,
      isAdmin,
    });
    let subSectionId = '';
    if (dto.subSectionId) {
      const sub = await this.subSectionModel
        .findById(dto.subSectionId)
        .select('_id sectionId')
        .lean()
        .exec() as unknown as SubSectionDocument | null;
      if (!sub || String(sub.sectionId) !== String(section._id)) {
        throw new BadRequestException('Sub-bab tidak ditemukan di bab ini');
      }
      subSectionId = String(sub._id);
    }
    const parentFilter = subSectionId
      ? { sectionId: String(section._id), subSectionId }
      : { sectionId: String(section._id), subSectionId: '' };
    const count = await this.lectureModel.countDocuments(parentFilter).exec();
    const order = dto.order ?? count;
    return this.lectureModel.create({
      courseId: String(section.courseId),
      sectionId: String(section._id),
      subSectionId,
      title: dto.title,
      type: dto.type,
      contentBody:
        dto.type === 'article'
          ? dto.contentBody
            ? sanitizeArticleHtml(dto.contentBody)
            : ''
          : (dto.contentBody ?? ''),
      videoKey: dto.videoKey ?? '',
      materialKey: dto.materialKey ?? '',
      materialName: dto.materialName ?? '',
      materialDownloadable: Boolean(dto.materialDownloadable),
      durationSec: dto.durationSec ?? 0,
      isPreview: Boolean(dto.isPreview),
      order,
      ...(dto.type === 'quiz'
        ? {
            quiz: {
              passScore: 70,
              maxAttempts: 3,
              showAnswers: true,
              questions: [
                {
                  type: 'mcq' as const,
                  prompt:
                    'Tuliskan pertanyaan evaluasi untuk mengukur pemahaman peserta pada bab ini.',
                  options: ['Pilihan A', 'Pilihan B'],
                  answerIndex: 0,
                },
              ],
            },
          }
        : {}),
    });
  }

  async updateLecture(
    mentorId: string,
    lectureId: string,
    dto: LectureUpdateInput,
    isAdmin = false,
  ): Promise<LectureDocument> {
    const lecture = await this.lectureModel.findById(lectureId).exec();
    if (!lecture) throw new NotFoundException('Lecture tidak ditemukan');
    const section = await this.getSectionOwned(
      String(lecture.sectionId),
      mentorId,
      { editable: true, isAdmin },
    );
    if (String(lecture.courseId) !== String(section.courseId))
      throw new ForbiddenException('Bukan course milik Anda');
    if (dto.subSectionId !== undefined) {
      if (dto.subSectionId === '') {
        // Pindah ke posisi langsung di bab.
        lecture.subSectionId = '';
      } else {
        const sub = await this.subSectionModel
          .findById(dto.subSectionId)
          .select('_id sectionId')
          .lean()
          .exec() as unknown as SubSectionDocument | null;
        if (!sub || String(sub.sectionId) !== String(section._id)) {
          throw new BadRequestException('Sub-bab tidak ditemukan di bab ini');
        }
        lecture.subSectionId = String(sub._id);
      }
    }
    if (dto.title !== undefined) lecture.title = dto.title;
    if (dto.contentBody !== undefined)
      lecture.contentBody = sanitizeArticleHtml(dto.contentBody);
    if (dto.videoKey !== undefined) lecture.videoKey = dto.videoKey;
    if (dto.materialKey !== undefined) lecture.materialKey = dto.materialKey;
    if (dto.materialName !== undefined) lecture.materialName = dto.materialName;
    if (dto.materialDownloadable !== undefined)
      lecture.materialDownloadable = dto.materialDownloadable;
    if (dto.durationSec !== undefined) lecture.durationSec = dto.durationSec;
    if (dto.isPreview !== undefined) lecture.isPreview = dto.isPreview;
    if (dto.order !== undefined) lecture.order = dto.order;
    return lecture.save();
  }

  async removeLecture(
    mentorId: string,
    lectureId: string,
    isAdmin = false,
  ): Promise<{ success: true }> {
    const lecture = await this.lectureModel
      .findById(lectureId)
      .select('_id sectionId')
      .lean()
      .exec() as unknown as LectureDocument | null;
    if (!lecture) throw new NotFoundException('Lecture tidak ditemukan');
    await this.getSectionOwned(String(lecture.sectionId), mentorId, {
      editable: true,
      isAdmin,
    });
    await this.lectureModel.deleteOne({ _id: lecture._id }).exec();
    return { success: true };
  }

  private async getSectionOwned(
    sectionId: string,
    mentorId: string,
    opts: { editable?: boolean; isAdmin?: boolean } = {},
  ): Promise<SectionDocument> {
    if (!Types.ObjectId.isValid(sectionId))
      throw new NotFoundException('Section tidak ditemukan');
    const section = await this.sectionModel.findById(sectionId).exec();
    if (!section) throw new NotFoundException('Section tidak ditemukan');
    const course = await this.courseModel.findById(section.courseId).exec();
    if (!course) throw new NotFoundException('Course tidak ditemukan');
    if (!opts.isAdmin && course.mentorId !== mentorId)
      throw new ForbiddenException('Bukan course milik Anda');
    // ALUR REVISI: mentor pemilik boleh mengedit kursus TERBIT — perubahan
    // pertama otomatis mengembalikannya ke antrean review (pending_review).
    if (
      !opts.isAdmin &&
      opts.editable &&
      course.status === 'published' &&
      course.mentorId === mentorId
    ) {
      course.status = 'pending_review';
      course.rejectionNote = undefined;
      await course.save();
      console.log(
        `[Kurikulum] Course "${course.title}" masuk review ulang (revisi mentor).`,
      );
    }
    // pending_review boleh dilanjutkan revisinya oleh mentor pemilik.
    return section;
  }

  async lectureWithCourse(
    lectureId: string,
  ): Promise<
    | { lecture: ReadDocument<LectureDocument>; course: ReadDocument<CourseDocument> }
    | null
  > {
    if (!Types.ObjectId.isValid(lectureId)) return null;
    const lecture = await this.lectureModel
      .findById(lectureId)
      .lean()
      .exec() as unknown as ReadDocument<LectureDocument> | null;
    if (!lecture) return null;
    const course = await this.courseModel
      .findById(lecture.courseId)
      .lean()
      .exec() as unknown as ReadDocument<CourseDocument> | null;
    if (!course) return null;
    return { lecture, course };
  }

  async setQuiz(
    mentorId: string,
    lectureId: string,
    quiz: {
      passScore: number;
      maxAttempts: number;
      questions: LectureQuizQuestion[];
    },
    isAdmin = false,
  ): Promise<LectureDocument> {
    const lecture = await this.lectureModel.findById(lectureId).exec();
    if (!lecture) throw new NotFoundException('Lecture tidak ditemukan');
    await this.getSectionOwned(String(lecture.sectionId), mentorId, {
      editable: true,
      isAdmin,
    });
    lecture.type = 'quiz';
    lecture.quiz = quiz;
    return lecture.save();
  }

  async getQuiz(
    mentorId: string,
    lectureId: string,
    isAdmin = false,
  ): Promise<LectureQuiz | null> {
    const lecture = await this.lectureModel
      .findById(lectureId)
      .select('_id sectionId quiz')
      .lean()
      .exec() as unknown as LectureDocument | null;
    if (!lecture) throw new NotFoundException('Lecture tidak ditemukan');
    await this.getSectionOwned(String(lecture.sectionId), mentorId, {
      isAdmin,
    });
    return lecture.quiz ?? null;
  }

  async listLecturesOfCourse(
    courseId: string,
  ): Promise<ReadDocument<LectureDocument>[]> {
    return this.lectureModel
      .find({ courseId })
      .sort({ order: 1, createdAt: 1 })
      .lean()
      .exec() as unknown as ReadDocument<LectureDocument>[];
  }
}

export interface LectureSummaryDto {
  id: string;
  title: string;
  type: 'video' | 'article' | 'quiz' | 'file' | 'discussion';
  order: number;
  durationSec: number;
  hasVideo: boolean;
  subSectionId?: string;
  isPreview?: boolean;
  contentBody?: string;
  videoKey?: string;
  materialKey?: string;
  materialName?: string;
  materialDownloadable?: boolean;
}

export interface SubSectionWithLectures {
  id: string;
  title: string;
  order: number;
  lectures: LectureSummaryDto[];
}

export interface SectionWithLectures {
  id: string;
  title: string;
  order: number;
  /** Materi tanpa sub-bab (data lama / materi langsung di bab). */
  lectures: LectureSummaryDto[];
  subsections: SubSectionWithLectures[];
}
