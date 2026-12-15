import { Injectable, MessageEvent, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Observable, Subject } from 'rxjs';
import { Notification, NotificationDocument } from './notification.schema.js';
import type { ReadDocument } from '../../common/utils/read-document.js';

export interface NotificationDto {
  id: string;
  userId: string;
  type: string;
  title: string;
  body?: string;
  ref?: { kind?: string; id?: string; courseId?: string };
  readAt?: string | null;
  createdAt?: string;
}

export interface CreateNotificationInput {
  type: string;
  title: string;
  body?: string;
  ref?: { kind?: string; id?: string; courseId?: string };
}

function toDto(doc: ReadDocument<NotificationDocument>): NotificationDto {
  return {
    id: String(doc._id),
    userId: doc.userId,
    type: doc.type,
    title: doc.title,
    body: doc.body || undefined,
    ref:
      doc.ref && (doc.ref.kind || doc.ref.id || doc.ref.courseId)
        ? {
            kind: doc.ref.kind || undefined,
            id: doc.ref.id || undefined,
            courseId: doc.ref.courseId || undefined,
          }
        : undefined,
    readAt: doc.readAt ? new Date(doc.readAt).toISOString() : null,
    createdAt: doc.createdAt
      ? new Date(doc.createdAt).toISOString()
      : undefined,
  };
}

@Injectable()
export class NotificationsService {
  private readonly streams = new Map<string, Set<Subject<MessageEvent>>>();

  constructor(
    @InjectModel(Notification.name)
    private readonly model: Model<NotificationDocument>,
  ) {}

  subscribe(userId: string): Observable<MessageEvent> {
    const subject = new Subject<MessageEvent>();
    let set = this.streams.get(userId);
    if (!set) {
      set = new Set();
      this.streams.set(userId, set);
    }
    set.add(subject);
    // initial ping so client knows stream is alive
    setTimeout(
      () =>
        subject.next({
          data: JSON.stringify({ type: 'ready' }),
        } as MessageEvent),
      0,
    );
    const keepalive = setInterval(() => {
      subject.next({ data: JSON.stringify({ type: 'ping' }) } as MessageEvent);
    }, 25000);
    return new Observable<MessageEvent>((observer) => {
      const sub = subject.subscribe(observer);
      return () => {
        clearInterval(keepalive);
        sub.unsubscribe();
        const s = this.streams.get(userId);
        if (s) {
          s.delete(subject);
          if (s.size === 0) this.streams.delete(userId);
        }
        subject.complete();
      };
    });
  }

  private pushToUser(userId: string, event: unknown): void {
    const set = this.streams.get(userId);
    if (!set || set.size === 0) return;
    const msg: MessageEvent = { data: JSON.stringify(event) };
    for (const subject of set) {
      subject.next(msg);
    }
  }

  async createAndPush(
    targetUserIds: string[],
    payload: CreateNotificationInput,
  ): Promise<void> {
    const unique = Array.from(new Set(targetUserIds.filter(Boolean)));
    if (unique.length === 0) return;
    const docs = await this.model.insertMany(
      unique.map((userId) => ({
        userId,
        type: payload.type,
        title: payload.title,
        body: payload.body ?? '',
        ref: payload.ref ?? {},
        readAt: null,
      })),
    );
    for (const doc of docs) {
      this.pushToUser(doc.userId, {
        type: 'notification',
        item: toDto(doc as NotificationDocument),
      });
    }
  }

  async list(
    userId: string,
    opts: { page?: number; limit?: number; unreadOnly?: boolean } = {},
  ): Promise<{
    items: NotificationDto[];
    total: number;
    unreadCount: number;
    page: number;
    limit: number;
  }> {
    const page = Math.min(Math.max(opts.page ?? 1, 1), 200);
    const limit = Math.min(Math.max(opts.limit ?? 20, 1), 50);
    const cond: Record<string, unknown> = { userId };
    if (opts.unreadOnly) cond.readAt = null;
    const [rows, total, unreadCount] = await Promise.all([
      this.model
        .find(cond)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.model.countDocuments(cond).exec(),
      this.model.countDocuments({ userId, readAt: null }).exec(),
    ]);
    return { items: rows.map(toDto), total, unreadCount, page, limit };
  }

  async unreadCount(userId: string): Promise<{ count: number }> {
    const count = await this.model
      .countDocuments({ userId, readAt: null })
      .exec();
    return { count };
  }

  async markRead(userId: string, id: string): Promise<{ success: true }> {
    // ID tak valid ATAU bukan milik user → 404 (sebelumnya sukses palsu, no-op).
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Notifikasi tidak ditemukan');
    const res = await this.model
      .updateOne(
        { _id: id, userId, readAt: null },
        { $set: { readAt: new Date() } },
      )
      .exec();
    if (res.matchedCount === 0)
      throw new NotFoundException('Notifikasi tidak ditemukan');
    this.pushToUser(userId, { type: 'read', id });
    return { success: true };
  }

  async markAllRead(userId: string): Promise<{ success: true }> {
    await this.model
      .updateMany({ userId, readAt: null }, { $set: { readAt: new Date() } })
      .exec();
    this.pushToUser(userId, { type: 'read_all' });
    return { success: true };
  }

  /** Hapus satu notifikasi milik user (pojok kanan bawah tiap item di pusat notifikasi). */
  async remove(userId: string, id: string): Promise<{ success: true }> {
    if (!Types.ObjectId.isValid(id)) return { success: true };
    await this.model.deleteOne({ _id: id, userId }).exec();
    // Kabari tab/instance lain milik user yang sama agar daftarnya menyegarkan.
    this.pushToUser(userId, { type: 'deleted', id });
    return { success: true };
  }
}
