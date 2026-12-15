import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  AiCreditLedger,
  AiCreditLedgerSchema,
} from './ai-credit-ledger.schema.js';
import { AiOrder, AiOrdersSchema } from './ai-order.schema.js';
import {
  AiSubscription,
  AiSubscriptionsSchema,
} from './ai-subscription.schema.js';
import { AiUsageDaily, AiUsageDailySchema } from './ai-usage.schema.js';
import {
  AiPricingSettings,
  AiPricingSettingsSchema,
} from './ai-pricing.schema.js';
import { UsersModule } from '../users/users.module.js';
import { InvoicesModule } from '../invoices/invoices.module.js';
import { AiBillingController } from './ai-billing.controller.js';
import { AiBillingService } from './ai-billing.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AiOrder.name, schema: AiOrdersSchema },
      { name: AiSubscription.name, schema: AiSubscriptionsSchema },
      { name: AiCreditLedger.name, schema: AiCreditLedgerSchema },
      { name: AiUsageDaily.name, schema: AiUsageDailySchema },
      { name: AiPricingSettings.name, schema: AiPricingSettingsSchema },
    ]),
    UsersModule,
    InvoicesModule,
  ],
  controllers: [AiBillingController],
  providers: [AiBillingService],
  exports: [AiBillingService],
})
export class AiBillingModule {}
