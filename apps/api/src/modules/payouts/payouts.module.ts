import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PayoutRequest, PayoutsSchema } from './payout.schema.js';
import { UsersModule } from '../users/users.module.js';
import { MailerModule } from '../../common/mail/mailer.module.js';
import { PayoutsService } from './payouts.service.js';
import { AdminPayoutsController } from './payouts.controller.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PayoutRequest.name, schema: PayoutsSchema },
    ]),
    UsersModule,
    MailerModule,
  ],
  controllers: [AdminPayoutsController],
  providers: [PayoutsService],
  exports: [PayoutsService],
})
export class PayoutsModule {}
