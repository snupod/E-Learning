import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { PayoutRequest, PayoutRequestDocument } from './payout.schema.js';
import { UsersService } from '../users/users.service.js';
import { MailerService } from '../../common/mail/mailer.service.js';
import { formatIDR } from './payouts.utils.js';
import { AuditService } from '../audit/audit.service.js';
import type { ReadDocument } from '../../common/utils/read-document.js';

export interface PayoutDto {
  id: string;
  mentorId: string;
  amount: number;
  status: 'pending' | 'paid' | 'rejected';
  bankInfo: string;
  adminNote?: string;
  processedAt?: Date;
  createdAt?: Date;
  mentorName?: string;
}

export function toPayoutDto(
  doc: ReadDocument<PayoutRequestDocument>,
  extras: Partial<PayoutDto> = {},
): PayoutDto {
  return {
    id: String(doc._id),
    mentorId: doc.mentorId,
    amount: doc.amount,
    status: doc.status,
    bankInfo: doc.bankInfo,
    adminNote: doc.adminNote || undefined,
    processedAt: doc.processedAt,
    createdAt: doc.createdAt,
    ...extras,
  };
}

@Injectable()
export class PayoutsService {
  constructor(
    @InjectModel(PayoutRequest.name)
    private readonly model: Model<PayoutRequestDocument>,
    private readonly usersService: UsersService,
    private readonly mailerService: MailerService,
    private readonly audit: AuditService,
  ) {}

  /** Admin mencatat pencairan yang ditransfer langsung ke mentor (status langsung 'paid'). */
  async createFor(
    mentorId: string,
    dto: { amount: number; bankInfo: string },
    adminId: string,
  ): Promise<PayoutDto> {
    if (!Types.ObjectId.isValid(mentorId))
      throw new NotFoundException('Mentor tidak ditemukan');
    const mentor = await this.usersService.findById(mentorId);
    if (!mentor || mentor.role !== 'mentor')
      throw new NotFoundException('Mentor tidak ditemukan');
    const row = await this.model.create({
      mentorId,
      amount: dto.amount,
      bankInfo: dto.bankInfo,
      status: 'paid',
      processedBy: adminId,
      processedAt: new Date(),
    });
    await this.mailerService.send(
      mentor.email,
      'Payout Anda telah dikirim',
      `<p>Halo ${mentor.name}, pencairan dana sebesar <b>${formatIDR(row.amount)}</b> ke ${row.bankInfo} telah diproses. Terima kasih!</p>`,
    );
    await this.audit.log({
      actorId: adminId,
      actorRole: 'admin',
      action: 'payout.create_paid',
      targetType: 'payout',
      targetId: String(row._id),
      meta: { mentorId, amount: row.amount },
    });
    return toPayoutDto(row, { mentorName: mentor.name });
  }

  async listAdmin(
    status?: 'pending' | 'paid' | 'rejected',
    pageRaw = 1,
    limitRaw = 50,
  ): Promise<{ items: PayoutDto[]; total: number }> {
    const page = Math.min(Math.max(pageRaw, 1), 100);
    const limit = Math.min(Math.max(limitRaw, 1), 100);
    const cond: Record<string, unknown> = {};
    if (status) cond.status = status;
    const [rows, total] = await Promise.all([
      this.model
        .find(cond)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.model.countDocuments(cond).exec(),
    ]);
    const items: PayoutDto[] = [];
    const mentors = await this.usersService.findByIds([
      ...new Set(rows.map((row) => row.mentorId)),
    ]);
    const names = new Map(mentors.map((mentor) => [mentor.id, mentor.name]));
    for (const row of rows) {
      items.push(toPayoutDto(row, { mentorName: names.get(row.mentorId) }));
    }
    return { items, total };
  }

  async exportCsv(status?: 'pending' | 'paid' | 'rejected'): Promise<string> {
    const cond: Record<string, unknown> = {};
    if (status) cond.status = status;
    const rows = await this.model
      .find(cond)
      .sort({ createdAt: -1 })
      .limit(5000)
      .lean()
      .exec();
    const header = [
      'id',
      'mentorId',
      'mentorName',
      'amount',
      'status',
      'bankInfo',
      'adminNote',
      'processedAt',
      'createdAt',
    ];
    const lines = [header.join(',')];
    const mentors = await this.usersService.findByIds([
      ...new Set(rows.map((row) => row.mentorId)),
    ]);
    const names = new Map(mentors.map((mentor) => [mentor.id, mentor.name]));
    for (const row of rows) {
      const values = [
        String(row._id),
        row.mentorId,
        names.get(row.mentorId) ?? '',
        String(row.amount),
        row.status,
        row.bankInfo ?? '',
        row.adminNote ?? '',
        row.processedAt ? new Date(row.processedAt).toISOString() : '',
        row.createdAt ? new Date(row.createdAt).toISOString() : '',
      ].map((v) => `"${String(v).replace(/"/g, '""')}"`);
      lines.push(values.join(','));
    }
    return lines.join('\n');
  }

  async pay(id: string, adminId: string): Promise<PayoutDto> {
    const row = await this.loadPending(id);
    row.status = 'paid';
    row.processedBy = adminId;
    row.processedAt = new Date();
    await row.save();
    const mentor = await this.usersService.findById(row.mentorId);
    if (mentor) {
      await this.mailerService.send(
        mentor.email,
        'Payout Anda telah dikirim',
        `<p>Halo ${mentor.name}, pencairan dana sebesar <b>${formatIDR(row.amount)}</b> ke ${row.bankInfo} telah diproses. Terima kasih!</p>`,
      );
    }
    await this.audit.log({
      actorId: adminId,
      actorRole: 'admin',
      action: 'payout.pay',
      targetType: 'payout',
      targetId: String(row._id),
      meta: { amount: row.amount },
    });
    return toPayoutDto(row);
  }

  async reject(id: string, adminId: string, note: string): Promise<PayoutDto> {
    const row = await this.loadPending(id);
    row.status = 'rejected';
    row.processedBy = adminId;
    row.processedAt = new Date();
    row.adminNote = note;
    await row.save();
    await this.audit.log({
      actorId: adminId,
      actorRole: 'admin',
      action: 'payout.reject',
      targetType: 'payout',
      targetId: String(row._id),
      meta: { note },
    });
    return toPayoutDto(row);
  }

  private async loadPending(id: string): Promise<PayoutRequestDocument> {
    if (!Types.ObjectId.isValid(id))
      throw new NotFoundException('Payout tidak ditemukan');
    const row = await this.model.findById(id).exec();
    if (!row) throw new NotFoundException('Payout tidak ditemukan');
    if (row.status !== 'pending')
      throw new BadRequestException('Payout ini sudah diproses sebelumnya');
    return row;
  }
}
