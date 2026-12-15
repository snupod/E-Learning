import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  EarningsLedger,
  EarningsLedgerSchema,
  Transaction,
  TransactionsSchema,
} from './payment.schema.js';
import { Course, CoursesSchema } from '../courses/course.schema.js';
import {
  PaymentsController,
  AdminPaymentsController,
} from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { EnrollmentsModule } from '../enrollments/enrollments.module.js';
import { CoursesModule } from '../courses/courses.module.js';
import { UsersModule } from '../users/users.module.js';
import { MailerModule } from '../../common/mail/mailer.module.js';
import { CouponsModule } from '../coupons/coupons.module.js';
import { AiBillingModule } from '../ai-billing/ai-billing.module.js';
import { InvoicesModule } from '../invoices/invoices.module.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Transaction.name, schema: TransactionsSchema },
      { name: EarningsLedger.name, schema: EarningsLedgerSchema },
      { name: Course.name, schema: CoursesSchema },
    ]),
    EnrollmentsModule,
    CoursesModule,
    UsersModule,
    MailerModule,
    CouponsModule,
    AiBillingModule,
    InvoicesModule,
  ],
  controllers: [PaymentsController, AdminPaymentsController],
  providers: [PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
