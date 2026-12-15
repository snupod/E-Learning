import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  AiAttachment,
  AiSession,
  AiSessionDocument,
} from './ai-session.schema.js';
import { AiBillingService } from '../ai-billing/ai-billing.service.js';
import { askExternalAi } from './ai-service-client.js';

export interface AiMessageDto {
  role: 'user' | 'assistant';
  text: string;
  attachments?: AiAttachment[];
  createdAt?: Date;
}

export interface AiSessionDto {
  id: string;
  tool: string;
  title: string;
  messages: AiMessageDto[];
  createdAt?: Date;
  updatedAt?: Date;
}

export interface AiSessionSummary {
  id: string;
  tool: string;
  title: string;
  messagesCount: number;
  createdAt?: Date;
  updatedAt?: Date;
}

const DEFAULT_TITLE = 'Percakapan baru';

@Injectable()
export class AiWorkspaceService {
  constructor(
    @InjectModel(AiSession.name)
    private readonly sessionModel: Model<AiSessionDocument>,
    private readonly billing: AiBillingService,
    private readonly config: ConfigService,
  ) {}

  private toDto(doc: AiSessionDocument): AiSessionDto {
    return {
      id: String(doc._id),
      tool: doc.tool,
      title: doc.title,
      messages: doc.messages.map((m) => ({
        role: m.role,
        text: m.text,
        attachments:
          m.attachments && m.attachments.length > 0 ? m.attachments : undefined,
        createdAt: m.createdAt,
      })),
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    };
  }

  private toSummary(doc: AiSessionDocument): AiSessionSummary {
    return {
      id: String(doc._id),
      tool: doc.tool,
      title: doc.title,
      messagesCount: doc.messages.length,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    };
  }

  async list(userId: string): Promise<{ items: AiSessionSummary[]; total: number }> {
    const rows = await this.sessionModel
      .find({ userId })
      .sort({ updatedAt: -1 })
      .limit(200)
      .lean()
      .exec() as unknown as AiSessionDocument[];
    return { items: rows.map((r) => this.toSummary(r)), total: rows.length };
  }

  async create(
    userId: string,
    input: { tool: string; title?: string },
  ): Promise<AiSessionDto> {
    const doc = await this.sessionModel.create({
      userId,
      tool: input.tool,
      title: input.title?.trim() || DEFAULT_TITLE,
      messages: [],
    });
    return this.toDto(doc);
  }

  async get(userId: string, id: string): Promise<AiSessionDto> {
    const doc = await this.sessionModel.findOne({ _id: id, userId }).exec();
    if (!doc) throw new NotFoundException('Sesi tidak ditemukan');
    return this.toDto(doc);
  }

  async rename(
    userId: string,
    id: string,
    title: string,
  ): Promise<AiSessionDto> {
    const doc = await this.sessionModel
      .findOneAndUpdate(
        { _id: id, userId },
        { $set: { title } },
        { new: true },
      )
      .exec();
    if (!doc) throw new NotFoundException('Sesi tidak ditemukan');
    return this.toDto(doc);
  }

  async remove(userId: string, id: string): Promise<{ success: boolean }> {
    const res = await this.sessionModel.deleteOne({ _id: id, userId }).exec();
    if (res.deletedCount === 0)
      throw new NotFoundException('Sesi tidak ditemukan');
    return { success: true };
  }

  async clearAll(userId: string): Promise<{ success: boolean; deleted: number }> {
    const res = await this.sessionModel.deleteMany({ userId }).exec();
    return { success: true, deleted: res.deletedCount ?? 0 };
  }

  /**
   * Menambahkan pesan user + balasan simulasi asisten.
   * Kuota/langganan diperiksa & dicatat lewat AiBillingService (402 saat habis).
   * Biaya dihitung per 1M token (input/output/cache) dari saldo uang.
   */
  async appendMessage(
    userId: string,
    id: string,
    input: { text: string; attachments?: Array<{ name: string; size: number }> },
  ): Promise<{
    session: AiSessionDto;
    usage: Awaited<ReturnType<AiBillingService['getUsage']>>;
    assistantText: string;
    breakdown: { inputTokens: number; outputTokens: number; cacheTokens: number; totalTokens: number };
    cost: number;
  }> {
    const doc = await this.sessionModel.findOne({ _id: id, userId }).exec();
    if (!doc) throw new NotFoundException('Sesi tidak ditemukan');
    const maxMessages =
      this.config.get<number>('ai.maxMessagesPerSession') ?? 400;
    if (doc.messages.length >= maxMessages)
      throw new BadRequestException(
        'Sesi sudah mencapai batas pesan. Mulai percakapan baru.',
      );

    // AI web = wadah chat; jawaban 100% dari LAYANAN AI/RAG eksternal
    // milik tool terkait (AI_DOCUMENTS_* / AI_MEDICAL_*). Backend hanya
    // relay — nol proses RAG/model di sini. Layanan gagal/belum diisi →
    // error 503 jujur (tanpa jawaban palsu), saldo tidak terpotong.
    const attachmentNote = input.attachments?.length
      ? `\n\n[Pengguna melampirkan berkas: ${input.attachments
          .map((a) => a.name)
          .join(', ')}]`
      : '';
    const direct = await askExternalAi(
      input.text + attachmentNote,
      doc.tool as 'documents' | 'medical',
    );
    if (!direct) {
      throw new ServiceUnavailableException(
        'Layanan AI sedang tidak tersedia. Silakan coba lagi beberapa saat.',
      );
    }
    const reply = direct;

    const consume = await this.billing.consumeForMessage(
      userId,
      input.text,
      input.attachments,
      reply,
    );

    doc.messages.push(
      {
        role: 'user',
        text: input.text,
        ...(input.attachments?.length ? { attachments: input.attachments } : {}),
        createdAt: new Date(),
      },
      { role: 'assistant', text: reply, createdAt: new Date() },
    );
    if (doc.title === DEFAULT_TITLE && input.text) {
      doc.title =
        input.text.length > 36 ? `${input.text.slice(0, 36)}...` : input.text;
    }
    await doc.save();
    return {
      session: this.toDto(doc),
      usage: consume.usage,
      assistantText: reply,
      breakdown: consume.breakdown,
      cost: consume.cost,
    };
  }
}
