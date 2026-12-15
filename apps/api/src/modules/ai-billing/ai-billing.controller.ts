import { Controller, Get, Post, Put } from '@nestjs/common';
import { AiBillingService } from './ai-billing.service.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { ZBody } from '../../common/decorators/z-params.decorator.js';
import { paymentWebhookSchema } from '../payments/payments.schemas.js';
import type { PaymentWebhookInput } from '../payments/payments.schemas.js';
import {
  aiCheckoutSchema,
  aiDevSettleSchema,
  aiPricingUpdateSchema,
  type AiCheckoutInput,
  type AiDevSettleInput,
  type AiPricingUpdateInput,
} from './ai-billing.schemas.js';

@Controller('ai/billing')
export class AiBillingController {
  constructor(private readonly aiBilling: AiBillingService) {}

  /** Status langganan, kredit token, dan kuota Free user saat ini. */
  @Get('usage')
  async usage(@CurrentUser() user: AuthenticatedUser) {
    return this.aiBilling.getUsage(user.id);
  }

  /** Daftar produk yang bisa dibeli (langganan + top-up saldo). */
  @Get('products')
  async products() {
    return { items: await this.aiBilling.listProducts() };
  }

  /** Pengaturan harga AI (tarif per 1M token & top-up) — admin. */
  @Roles('admin')
  @Get('pricing')
  async getPricing() {
    return this.aiBilling.getPricingSettings();
  }

  /** Ubah pengaturan harga AI — admin. */
  @Roles('admin')
  @Put('pricing')
  async updatePricing(
    @ZBody(aiPricingUpdateSchema) body: AiPricingUpdateInput,
  ) {
    return this.aiBilling.updatePricingSettings(body);
  }

  /** Riwayat pesanan AI milik user. */
  @Get('orders/me')
  async orders(@CurrentUser() user: AuthenticatedUser) {
    return { items: await this.aiBilling.ordersMine(user.id) };
  }

  /** Buat transaksi Midtrans Snap (atau mode mock saat server key kosong). */
  @Post('checkout')
  async checkout(
    @CurrentUser() user: AuthenticatedUser,
    @ZBody(aiCheckoutSchema) body: AiCheckoutInput,
  ) {
    return this.aiBilling.checkout(user.id, body.productId, body.amount);
  }

  /** Setel manual saat pengembangan tanpa Midtrans (mock). */
  @Post('dev-settle')
  async devSettle(
    @CurrentUser() user: AuthenticatedUser,
    @ZBody(aiDevSettleSchema) body: AiDevSettleInput,
  ) {
    const order = await this.aiBilling.devSettle(user.id, body.orderId);
    return {
      id: String(order._id),
      orderId: order.orderId,
      status: order.status,
    };
  }

  /** Webhook Midtrans alternatif (utama tetap lewat /api/payments/webhook dengan prefix ai-). */
  @Public()
  @Post('webhook')
  async webhook(@ZBody(paymentWebhookSchema) body: PaymentWebhookInput) {
    return this.aiBilling.handleWebhook(body);
  }
}
