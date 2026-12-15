import { Controller, Get, Post, StreamableFile } from '@nestjs/common';
import { Readable } from 'node:stream';
import { PaymentsService } from './payments.service.js';
import { AiBillingService } from '../ai-billing/ai-billing.service.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { ZBody, ZQuery } from '../../common/decorators/z-params.decorator.js';
import {
  createPaymentSchema,
  devSettleSchema,
  listPaymentsQuerySchema,
  paymentWebhookSchema,
  syncCourseSchema,
  syncOrderSchema,
} from './payments.schemas.js';
import type {
  CreatePaymentInput,
  DevSettleInput,
  ListPaymentsQuery,
  PaymentWebhookInput,
  SyncCourseInput,
  SyncOrderInput,
} from './payments.schemas.js';
import {} from '../auth/auth.schemas.js';

@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly aiBillingService: AiBillingService,
  ) {}

  @Post('create')
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @ZBody(createPaymentSchema) body: CreatePaymentInput,
  ) {
    return this.paymentsService.create(user.id, body);
  }

  @Get('me')
  async mine(
    @CurrentUser() user: AuthenticatedUser,
    @ZQuery(listPaymentsQuerySchema) query: ListPaymentsQuery,
  ) {
    return this.paymentsService.listMine(user.id, query);
  }

  @Roles('mentor', 'admin')
  @Get('mentor/earnings.csv')
  exportMentorEarnings(@CurrentUser() user: AuthenticatedUser): StreamableFile {
    return new StreamableFile(
      Readable.from(this.paymentsService.exportMentorEarningsCsv(user.id)),
      {
        type: 'text/csv; charset=utf-8',
        disposition: 'attachment; filename="pendapatan.csv"',
      },
    );
  }

  /** Sinkronisasi on-demand: cek status satu pesanan langsung ke Midtrans saat user kembali dari Snap. */
  @Post('sync-order')
  async syncOrder(
    @CurrentUser() user: AuthenticatedUser,
    @ZBody(syncOrderSchema) body: SyncOrderInput,
  ) {
    return this.paymentsService.syncOrder(body.orderId, user.id);
  }

  /** Sinkronisasi on-demand semua pesanan pending satu course (halaman detail course). */
  @Post('sync-course')
  async syncCourse(
    @CurrentUser() user: AuthenticatedUser,
    @ZBody(syncCourseSchema) body: SyncCourseInput,
  ) {
    return this.paymentsService.syncCourse(user.id, body.courseId);
  }

  @Public()
  @Post('webhook')
  async webhook(@ZBody(paymentWebhookSchema) body: PaymentWebhookInput) {
    // Pesanan AI Tools memakai orderId berawalan `ai-` dan ditangani modul ai-billing.
    if (body.order_id.startsWith('ai-')) {
      return this.aiBillingService.handleWebhook(body);
    }
    return this.paymentsService.handleWebhook(body);
  }

  @Post('dev-settle')
  async devSettle(
    @CurrentUser() user: AuthenticatedUser,
    @ZBody(devSettleSchema) body: DevSettleInput,
  ) {
    return this.paymentsService.devSettle(body.orderId, user.id);
  }
}

@Roles('admin')
@Controller('admin/payments')
export class AdminPaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get()
  async list(@ZQuery(listPaymentsQuerySchema) query: ListPaymentsQuery) {
    return this.paymentsService.listAdmin(query);
  }
}
