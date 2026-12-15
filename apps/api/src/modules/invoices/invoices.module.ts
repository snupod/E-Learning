import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MailerModule } from '../../common/mail/mailer.module.js';
import { Invoice, InvoicesSchema } from './invoice.schema.js';
import { InvoicesService } from './invoices.service.js';
import { InvoicesController } from './invoices.controller.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Invoice.name, schema: InvoicesSchema }]),
    MailerModule,
  ],
  controllers: [InvoicesController],
  providers: [InvoicesService],
  exports: [InvoicesService],
})
export class InvoicesModule {}
