import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AuditLog, AuditLogDocument } from './audit.schema.js';

export interface AuditLogDto {
  id: string;
  actorId?: string;
  actorRole?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  meta?: Record<string, unknown>;
  createdAt?: string;
}

function toDto(doc: AuditLogDocument): AuditLogDto {
  return {
    id: String(doc._id),
    actorId: doc.actorId || undefined,
    actorRole: doc.actorRole || undefined,
    action: doc.action,
    targetType: doc.targetType || undefined,
    targetId: doc.targetId || undefined,
    meta:
      doc.meta && Object.keys(doc.meta).length > 0
        ? (doc.meta as Record<string, unknown>)
        : undefined,
    createdAt: doc.createdAt
      ? new Date(doc.createdAt).toISOString()
      : undefined,
  };
}

@Injectable()
export class AuditService {
  constructor(
    @InjectModel(AuditLog.name) private readonly model: Model<AuditLogDocument>,
  ) {}

  async log(entry: {
    actorId?: string;
    actorRole?: string;
    action: string;
    targetType?: string;
    targetId?: string;
    meta?: Record<string, unknown>;
  }): Promise<void> {
    try {
      await this.model.create({
        actorId: entry.actorId ?? '',
        actorRole: entry.actorRole ?? '',
        action: entry.action,
        targetType: entry.targetType ?? '',
        targetId: entry.targetId ?? '',
        meta: entry.meta ?? {},
      });
    } catch {
      // audit logging must not break main flow
    }
  }

  async list(
    opts: {
      page?: number;
      limit?: number;
      action?: string;
      targetType?: string;
    } = {},
  ): Promise<{
    items: AuditLogDto[];
    total: number;
    page: number;
    limit: number;
  }> {
    const page = Math.min(Math.max(opts.page ?? 1, 1), 500);
    const limit = Math.min(Math.max(opts.limit ?? 50, 1), 100);
    const cond: Record<string, unknown> = {};
    if (opts.action) cond.action = opts.action;
    if (opts.targetType) cond.targetType = opts.targetType;
    const [rows, total] = await Promise.all([
      this.model
        .find(cond)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec() as unknown as AuditLogDocument[],
      this.model.countDocuments(cond).exec(),
    ]);
    return { items: rows.map(toDto), total, page, limit };
  }
}
