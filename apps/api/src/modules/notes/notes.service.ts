import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Note, NoteDocument } from './note.schema.js';
import {
  Enrollment,
  EnrollmentDocument,
} from '../enrollments/enrollments.schema.js';
import { Lecture, LectureDocument } from '../courses/curriculum.schema.js';
import type { UpsertNoteInput } from './notes.schemas.js';

export interface NoteDto {
  id: string;
  courseId: string;
  lectureId: string;
  body: string;
  updatedAt?: string;
}

function toDto(doc: NoteDocument): NoteDto {
  return {
    id: String(doc._id),
    courseId: doc.courseId,
    lectureId: doc.lectureId,
    body: doc.body ?? '',
    updatedAt: doc.updatedAt
      ? new Date(doc.updatedAt).toISOString()
      : undefined,
  };
}

@Injectable()
export class NotesService {
  constructor(
    @InjectModel(Note.name) private readonly model: Model<NoteDocument>,
    @InjectModel(Enrollment.name)
    private readonly enrollmentModel: Model<EnrollmentDocument>,
    @InjectModel(Lecture.name)
    private readonly lectureModel: Model<LectureDocument>,
  ) {}

  private async assertAccess(
    userId: string,
    courseId: string,
    lectureId: string,
  ): Promise<void> {
    const enrolled = await this.enrollmentModel
      .findOne({ userId, courseId })
      .select('_id')
      .lean()
      .exec();
    if (!enrolled) throw new ForbiddenException('Khusus peserta course ini');
    if (!Types.ObjectId.isValid(lectureId))
      throw new NotFoundException('Materi tidak ditemukan');
    const lecture = await this.lectureModel
      .findOne({ _id: lectureId, courseId })
      .select('_id')
      .lean()
      .exec();
    if (!lecture) throw new NotFoundException('Materi tidak ditemukan');
  }

  async getMine(
    userId: string,
    courseId: string,
    lectureId: string,
  ): Promise<NoteDto | null> {
    await this.assertAccess(userId, courseId, lectureId);
    const row = await this.model
      .findOne({ userId, courseId, lectureId })
      .lean()
      .exec() as unknown as NoteDocument | null;
    return row ? toDto(row) : null;
  }

  async upsert(userId: string, dto: UpsertNoteInput): Promise<NoteDto> {
    await this.assertAccess(userId, dto.courseId, dto.lectureId);
    const row = await this.model
      .findOneAndUpdate(
        { userId, courseId: dto.courseId, lectureId: dto.lectureId },
        { $set: { body: dto.body ?? '' } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      )
      .exec();
    if (!row) throw new NotFoundException('Catatan gagal disimpan');
    return toDto(row);
  }

  async listByCourse(userId: string, courseId: string): Promise<NoteDto[]> {
    const enrolled = await this.enrollmentModel
      .findOne({ userId, courseId })
      .select('_id')
      .lean()
      .exec();
    if (!enrolled) throw new ForbiddenException('Khusus peserta course ini');
    const rows = await this.model
      .find({ userId, courseId })
      .sort({ updatedAt: -1 })
      .lean()
      .exec() as unknown as NoteDocument[];
    return rows.map(toDto);
  }
}
