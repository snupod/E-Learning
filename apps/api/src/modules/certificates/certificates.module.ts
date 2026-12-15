import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Certificate, CertificatesSchema } from './certificate.schema.js';
import { CertificatesController } from './certificates.controller.js';
import { CertificatesService } from './certificates.service.js';
import { EnrollmentsModule } from '../enrollments/enrollments.module.js';
import { CoursesModule } from '../courses/courses.module.js';
import { UsersModule } from '../users/users.module.js';
import { MediaModule } from '../media/media.module.js';
import { MailerModule } from '../../common/mail/mailer.module.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Certificate.name, schema: CertificatesSchema },
    ]),
    EnrollmentsModule,
    CoursesModule,
    UsersModule,
    MediaModule,
    MailerModule,
  ],
  controllers: [CertificatesController],
  providers: [CertificatesService],
})
export class CertificatesModule {}
