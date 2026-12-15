import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';
import { trace } from '@opentelemetry/api';
import { renderMail } from './mail-template.js';

export interface MailAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
}

@Injectable()
export class MailerService {
  private transporter: Transporter;
  private tracer = trace.getTracer('lms-mailer');

  constructor(private readonly config: ConfigService) {
    const secure =
      String(config.get<boolean | string>('mail.secure') ?? false) === 'true';
    this.transporter = nodemailer.createTransport({
      host: config.get<string>('mail.host') ?? '127.0.0.1',
      port: Number(config.get<number>('mail.port') ?? 1025),
      secure,
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 30_000,
      auth: this.mailAuth() ?? undefined,
    });
  }

  private mailAuth(): { user: string; pass: string } | null {
    const user = this.config.get<string>('mail.user') ?? '';
    const pass = this.config.get<string>('mail.pass') ?? '';
    return user ? { user, pass } : null;
  }

  async send(
    to: string,
    subject: string,
    html: string,
    required = false,
    attachments?: MailAttachment[],
  ): Promise<void> {
    // Span manual: SMTP tidak tercakup instrumentasi otomatis OTel.
    // Tanpa SDK aktif, tracer ini no-op (tanpa biaya apa pun).
    return this.tracer.startActiveSpan(
      'mail.send',
      {
        attributes: {
          'mail.to': to,
          'mail.subject': subject,
          'mail.attachments': attachments?.length ?? 0,
        },
      },
      async (span) => {
        try {
          await this.transporter.sendMail({
            from:
              this.config.get<string>('mail.from') ??
              'Arjuna Insight <no-reply@arjunainsight.id>',
            to,
            subject,
            html: renderMail(subject, html),
            attachments,
          });
          span.setStatus({ code: 1 }); // OK
        } catch (error) {
          span.recordException(error as Error);
          span.setStatus({ code: 2, message: 'pengiriman gagal' }); // ERROR
          if (required) throw error;
          console.error('[mailer] pengiriman gagal');
        } finally {
          span.end();
        }
      },
    );
  }
}
