import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import type { ReadDocument } from '../../common/utils/read-document.js';
import {
  DiscussionThread,
  DiscussionThreadDocument,
  DiscussionReplyEntry,
} from './discussions.schema.js';
import { Course, CourseDocument } from '../courses/course.schema.js';
import {
  Enrollment,
  EnrollmentDocument,
} from '../enrollments/enrollments.schema.js';
import { Lecture, LectureDocument } from '../courses/curriculum.schema.js';
import { UsersService } from '../users/users.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';

/** Pertanyaan (thread diskusi) untuk antrian Tanya Jawab di dashboard mentor. */
export interface MentorQuestionDto {
  id: string;
  courseId: string;
  courseTitle: string;
  lectureId?: string;
  lectureTitle?: string;
  body: string;
  createdAt?: Date;
  author: { id: string; name: string; role: string };
  replyCount: number;
}

export interface MentorQuestionPage {
  items: MentorQuestionDto[];
  /** Total pertanyaan belum dijawab (semua kursus mentor). */
  total: number;
}

export interface ThreadDto {
  id: string;
  courseId: string;
  lectureId?: string;
  body: string;
  createdAt?: Date;
  /** Viewer boleh menghapus thread ini (penulis / admin saja — mentor tanpa hak moderasi). */
  canDelete: boolean;
  author: { id: string; name: string; role: string };
  replies: Array<{
    id: string;
    body: string;
    parentReplyId?: string;
    createdAt?: Date;
    userId: string;
    authorName: string;
    /** Role penulis balasan ('student' | 'mentor' | 'admin') untuk badge di UI. */
    authorRole: string;
    canDelete: boolean;
  }>;
}

export interface ThreadPage {
  items: ThreadDto[];
  total: number;
  page: number;
  limit: number;
}

const MAX_PAGE_LIMIT = 50;

@Injectable()
export class DiscussionsService {
  constructor(
    @InjectModel(DiscussionThread.name)
    private readonly threadModel: Model<DiscussionThreadDocument>,
    @InjectModel(Course.name)
    private readonly courseModel: Model<CourseDocument>,
    @InjectModel(Enrollment.name)
    private readonly enrollmentModel: Model<EnrollmentDocument>,
    @InjectModel(Lecture.name)
    private readonly lectureModel: Model<LectureDocument>,
    private readonly usersService: UsersService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private async assertCanDiscuss(
    user: AuthenticatedUser,
    courseId: string,
  ): Promise<ReadDocument<CourseDocument>> {
    if (!Types.ObjectId.isValid(courseId))
      throw new NotFoundException('Course tidak ditemukan');
    const course = await this.courseModel
      .findById(courseId)
      .lean()
      .exec() as unknown as ReadDocument<CourseDocument>;
    if (!course) throw new NotFoundException('Course tidak ditemukan');
    if (user.role === 'admin') return course;
    if (String(course.mentorId) === user.id) return course;
    const enrolled = await this.enrollmentModel
      .findOne({ userId: user.id, courseId })
      .select('_id')
      .lean()
      .exec();
    if (!enrolled)
      throw new ForbiddenException('Forum khusus peserta course ini');
    return course;
  }

  private async authorNamesById(
    ids: string[],
  ): Promise<Map<string, { name: string; role: string }>> {
    const map = new Map<string, { name: string; role: string }>();
    const unique = [...new Set(ids)];
    const users = await this.usersService.findByIds(unique);
    for (const user of users)
      map.set(user.id, { name: user.name, role: user.role });
    return map;
  }

  private async toThreadDtos(
    rows: Array<ReadDocument<DiscussionThreadDocument>>,
    page: number,
    limit: number,
    total: number,
    viewer: { id: string; role: string },
  ): Promise<ThreadPage> {
    const nameMap = await this.authorNamesById(
      rows.flatMap((row) => [row.userId, ...row.replies.map((r) => r.userId)]),
    );
    const items: ThreadDto[] = rows.map((row) =>
      this.mapThread(row, nameMap, viewer),
    );
    return { items, total, page, limit };
  }

  private replyId(reply: DiscussionReplyEntry): string {
    return String(
      (reply as DiscussionReplyEntry & { _id?: Types.ObjectId })._id ?? '',
    );
  }

  private mapThread(
    thread: ReadDocument<DiscussionThreadDocument>,
    nameMap: Map<string, { name: string; role: string }>,
    viewer: { id: string; role: string },
  ): ThreadDto {
    // Mentor hanya bisa menghapus konten miliknya sendiri; admin bisa semuanya.
    const mayDelete = (ownerId: string): boolean =>
      viewer.role === 'admin' || ownerId === viewer.id;
    return {
      id: String(thread._id),
      courseId: thread.courseId,
      lectureId: thread.lectureId || undefined,
      body: thread.body,
      createdAt: thread.createdAt,
      canDelete: mayDelete(thread.userId),
      author: {
        id: thread.userId,
        name: nameMap.get(thread.userId)?.name ?? 'Pengguna',
        role: nameMap.get(thread.userId)?.role ?? 'student',
      },
      replies: thread.replies.map((r) => ({
        id: this.replyId(r),
        body: r.body,
        parentReplyId: r.parentReplyId || undefined,
        createdAt: r.createdAt,
        userId: r.userId,
        authorName: nameMap.get(r.userId)?.name ?? 'Pengguna',
        authorRole: nameMap.get(r.userId)?.role ?? 'student',
        canDelete: mayDelete(r.userId),
      })),
    };
  }

  async listThreads(
    user: AuthenticatedUser,
    courseId: string,
    pageRaw = 1,
    limitRaw = 20,
  ): Promise<ThreadPage> {
    await this.assertCanDiscuss(user, courseId);
    const page = Math.min(Math.max(pageRaw, 1), 100);
    const limit = Math.min(Math.max(limitRaw, 1), MAX_PAGE_LIMIT);
    const cond = { courseId };
    const [rows, total] = await Promise.all([
      this.threadModel
        .find(cond)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.threadModel.countDocuments(cond).exec(),
    ]);
    return this.toThreadDtos(
      rows as unknown as Array<ReadDocument<DiscussionThreadDocument>>,
      page,
      limit,
      total,
      user,
    );
  }

  async createThread(
    user: AuthenticatedUser,
    courseId: string,
    body: string,
    lectureId?: string,
  ): Promise<ThreadDto> {
    await this.assertCanDiscuss(user, courseId);
    if (lectureId) {
      if (!Types.ObjectId.isValid(lectureId))
        throw new BadRequestException('Lecture tidak valid');
      const lecture = await this.lectureModel
        .findOne({ _id: lectureId, courseId })
        .select('_id')
        .lean()
        .exec();
      if (!lecture)
        throw new NotFoundException('Lecture tidak ditemukan di course ini');
    }
    const created = await this.threadModel.create({
      courseId,
      userId: user.id,
      body,
      lectureId,
    });
    const course = await this.courseModel
      .findById(courseId)
      .select('title mentorId')
      .lean()
      .exec();
    if (
      course &&
      String(course.mentorId) &&
      String(course.mentorId) !== user.id
    ) {
      const author = await this.usersService.findById(user.id);
      await this.notificationsService
        .createAndPush([String(course.mentorId)], {
          type: 'discussion_question',
          title: 'Pertanyaan baru dari siswa',
          body: `${author?.name ?? 'Siswa'} bertanya di kursus "${course.title}": ${body.slice(0, 120)}`,
          ref: { kind: 'discussion', id: String(created._id), courseId },
        })
        .catch(() => undefined);
    }
    const nameMap = await this.authorNamesById([user.id]);
    return {
      id: String(created._id),
      courseId,
      lectureId,
      body: created.body,
      createdAt: created.createdAt,
      canDelete: true,
      author: {
        id: user.id,
        name: nameMap.get(user.id)?.name ?? 'Pengguna',
        role: user.role,
      },
      replies: [],
    };
  }

  async createReply(
    user: AuthenticatedUser,
    threadId: string,
    body: string,
    parentReplyId?: string,
  ): Promise<ThreadDto> {
    if (!Types.ObjectId.isValid(threadId))
      throw new NotFoundException('Diskusi tidak ditemukan');
    const thread = await this.threadModel.findById(threadId).exec();
    if (!thread) throw new NotFoundException('Diskusi tidak ditemukan');
    const course = await this.assertCanDiscuss(user, thread.courseId);
    if (
      parentReplyId &&
      !thread.replies.some((r) => this.replyId(r) === parentReplyId)
    ) {
      throw new NotFoundException('Balasan induk tidak ditemukan');
    }
    thread.replies.push({
      userId: user.id,
      body,
      parentReplyId: parentReplyId || undefined,
      createdAt: new Date(),
    } as DiscussionReplyEntry);
    await thread.save();
    // Notifikasi balasan: kabari penulis thread & mentor pemilik course
    // (kecuali penulis balasan sendiri, tanpa penerima ganda).
    const mentorId = course.mentorId ? String(course.mentorId) : '';
    const threadAuthorId = String(thread.userId);
    const notifTargets = new Set<string>();
    if (threadAuthorId !== user.id) notifTargets.add(threadAuthorId);
    if (mentorId && mentorId !== user.id) notifTargets.add(mentorId);
    if (notifTargets.size > 0) {
      const replier = await this.usersService.findById(user.id);
      await Promise.all(
        [...notifTargets].map((targetId) => {
          const forMentor = targetId === mentorId;
          return this.notificationsService
            .createAndPush([targetId], {
              type: 'discussion_reply',
              title: forMentor
                ? targetId === threadAuthorId
                  ? 'Balasan baru di diskusi Anda'
                  : 'Balasan baru di forum diskusi'
                : 'Pertanyaan Anda dijawab',
              body: forMentor
                ? `${replier?.name ?? 'Siswa'} membalas di forum kursus "${course.title}": ${body.slice(0, 120)}`
                : `${replier?.name ?? 'Instructor'} membalas: ${body.slice(0, 120)}`,
              ref: {
                kind: 'discussion',
                id: String(thread._id),
                courseId: thread.courseId,
              },
            })
            .catch(() => undefined);
        }),
      );
    }
    const nameMap = await this.authorNamesById([user.id]);
    return this.mapThread(thread, nameMap, user);
  }

  async removeThread(user: AuthenticatedUser, threadId: string): Promise<void> {
    if (!Types.ObjectId.isValid(threadId))
      throw new NotFoundException('Diskusi tidak ditemukan');
    const thread = await this.threadModel
      .findById(threadId)
      .select('_id userId courseId')
      .lean()
      .exec();
    if (!thread) throw new NotFoundException('Diskusi tidak ditemukan');
    await this.assertCanDiscuss(user, thread.courseId);
    // Hanya penulis atau admin yang boleh menghapus (mentor tanpa hak moderasi).
    if (user.role !== 'admin' && thread.userId !== user.id) {
      throw new ForbiddenException(
        'Hanya penulis atau admin yang boleh menghapus',
      );
    }
    await this.threadModel.deleteOne({ _id: thread._id }).exec();
  }

  async removeReply(
    user: AuthenticatedUser,
    threadId: string,
    replyId: string,
  ): Promise<ThreadDto> {
    if (!Types.ObjectId.isValid(threadId))
      throw new NotFoundException('Diskusi tidak ditemukan');
    const thread = await this.threadModel
      .findById(threadId)
      .lean()
      .exec() as unknown as ReadDocument<DiscussionThreadDocument>;
    if (!thread) throw new NotFoundException('Diskusi tidak ditemukan');
    await this.assertCanDiscuss(user, thread.courseId);
    const reply = thread.replies.find((r) => this.replyId(r) === replyId);
    if (!reply) throw new NotFoundException('Balasan tidak ditemukan');
    // Hanya penulis balasan atau admin yang boleh menghapus.
    if (user.role !== 'admin' && reply.userId !== user.id) {
      throw new ForbiddenException(
        'Hanya penulis atau admin yang boleh menghapus',
      );
    }
    const toRemove = new Set<string>([replyId]);
    let added = true;
    while (added) {
      added = false;
      for (const r of thread.replies) {
        const rid = this.replyId(r);
        if (
          r.parentReplyId &&
          toRemove.has(r.parentReplyId) &&
          !toRemove.has(rid)
        ) {
          toRemove.add(rid);
          added = true;
        }
      }
    }
    const removeObjectIds = [...toRemove]
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    await this.threadModel
      .updateOne(
        { _id: thread._id },
        { $pull: { replies: { _id: { $in: removeObjectIds } } } },
      )
      .exec();
    const fresh = await this.threadModel
      .findById(threadId)
      .lean()
      .exec() as unknown as ReadDocument<DiscussionThreadDocument>;
    if (!fresh) throw new NotFoundException('Diskusi tidak ditemukan');
    const nameMap = await this.authorNamesById([
      thread.userId,
      ...fresh.replies.map((r) => r.userId),
    ]);
    return this.mapThread(fresh, nameMap, user);
  }

  /** ID course milik mentor (admin: semua course). */
  private async mentorCourseIds(user: AuthenticatedUser): Promise<string[]> {
    const courses =
      user.role === 'admin'
        ? await this.courseModel.find({}).select('_id').lean().exec()
        : await this.courseModel
            .find({ mentorId: user.id })
            .select('_id')
            .lean()
            .exec();
    return courses
      .map((c) => String(c._id))
      .filter((id) => Types.ObjectId.isValid(id));
  }

  /** Antrian Tanya Jawab mentor: pertanyaan (thread) yang belum punya balasan. */
  async listUnansweredForMentor(
    user: AuthenticatedUser,
    limitRaw = 50,
  ): Promise<MentorQuestionPage> {
    const courseIds = await this.mentorCourseIds(user);
    if (courseIds.length === 0) return { items: [], total: 0 };
    const limit = Math.min(Math.max(limitRaw, 1), 100);
    const cond = { courseId: { $in: courseIds }, replies: { $size: 0 } };
    const [rows, total] = await Promise.all([
      this.threadModel
        .find(cond)
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean()
        .exec(),
      this.threadModel.countDocuments(cond).exec(),
    ]);
    const [courses, lectures] = await Promise.all([
      this.courseModel
        .find({ _id: { $in: [...new Set(rows.map((r) => r.courseId))] } })
        .select('title')
        .lean()
        .exec(),
      this.lectureModel
        .find({
          _id: {
            $in: rows
              .map((r) => r.lectureId)
              .filter((id): id is string => Boolean(id)),
          },
        })
        .select('title')
        .lean()
        .exec(),
    ]);
    const courseTitle = new Map(courses.map((c) => [String(c._id), c.title]));
    const lectureTitle = new Map(lectures.map((l) => [String(l._id), l.title]));
    const nameMap = await this.authorNamesById(rows.map((r) => r.userId));
    return {
      items: rows.map((r) => ({
        id: String(r._id),
        courseId: r.courseId,
        courseTitle: courseTitle.get(r.courseId) ?? 'Kursus',
        lectureId: r.lectureId || undefined,
        lectureTitle: r.lectureId
          ? (lectureTitle.get(r.lectureId) ?? undefined)
          : undefined,
        body: r.body,
        createdAt: r.createdAt,
        author: {
          id: r.userId,
          name: nameMap.get(r.userId)?.name ?? 'Siswa',
          role: nameMap.get(r.userId)?.role ?? 'student',
        },
        replyCount: r.replies.length,
      })),
      total,
    };
  }

  /** Badge: jumlah pertanyaan belum dijawab di semua kursus mentor. */
  async countUnansweredForMentor(user: AuthenticatedUser): Promise<number> {
    const courseIds = await this.mentorCourseIds(user);
    if (courseIds.length === 0) return 0;
    return this.threadModel
      .countDocuments({
        courseId: { $in: courseIds },
        replies: { $size: 0 },
      })
      .exec();
  }
}
