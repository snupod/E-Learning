import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  ContactMessage,
  ContactMessageSchema,
} from './contact-message.schema.js';
import { ContactService } from './contact.service.js';
import { ContactController } from './contact.controller.js';
import { MailerModule } from '../../common/mail/mailer.module.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ContactMessage.name, schema: ContactMessageSchema },
    ]),
    MailerModule,
  ],
  controllers: [ContactController],
  providers: [ContactService],
})
export class ContactModule {}
