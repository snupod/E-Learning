import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { MailerService } from '../../common/mail/mailer.service.js';
import {
  ContactMessage,
  ContactMessageDocument,
} from './contact-message.schema.js';
import type { CreateContactMessageInput } from './contact.schemas.js';

const escapeHtml = (raw: string): string =>
  raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

@Injectable()
export class ContactService {
  constructor(
    @InjectModel(ContactMessage.name)
    private readonly model: Model<ContactMessageDocument>,
    private readonly mailer: MailerService,
    private readonly config: ConfigService,
  ) {}

  /** Simpan pesan ke database lalu teruskan ke inbox tim (kegagalan email tidak menggagalkan request). */
  async create(input: CreateContactMessageInput) {
    const record = await this.model.create({ ...input, handled: false });
    const to = this.config.get<string>('mail.supportTo') ?? '';
    // Database adalah sumber kebenaran — kegagalan email tidak menggagalkan request.
    if (to) {
      try {
        const rows: Array<[string, string]> = [
          ['Nama', input.name],
          ['Email', input.email],
          ['Organisasi', input.organization || '—'],
          ['Kebutuhan', input.topic],
        ];
        const table = rows
          .map(
            ([label, value]) =>
              `<tr><td style="padding:4px 12px 4px 0;color:#64748b;font-size:13px;">${label}</td><td style="padding:4px 0;color:#0f172a;font-size:13px;font-weight:600;">${escapeHtml(value)}</td></tr>`,
          )
          .join('');
        await this.mailer.send(
          to,
          `[Kontak] ${input.topic} — ${input.name}`,
          `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background:#f8fafc;padding:24px;color:#1e293b;">
            <div style="max-width:520px;margin:0 auto;background:#fff;border-radius:12px;border:1px solid #e2e8f0;overflow:hidden;">
              <div style="background:#0f172a;padding:16px 24px;color:#fff;font-weight:700;">Pesan baru dari form kontak</div>
              <div style="padding:24px;">
                <table style="border-collapse:collapse;">${table}</table>
                <p style="margin:16px 0 0;font-size:14px;line-height:1.7;color:#334155;white-space:pre-line;">${escapeHtml(input.message)}</p>
              </div>
            </div>
          </div>`,
        );
      } catch (error) {
        console.error('[contact] notifikasi email gagal dikirim');
      }
    }
    return { id: String(record._id) };
  }
}
