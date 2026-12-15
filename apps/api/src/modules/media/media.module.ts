import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MediaController } from './media.controller.js';
import { MediaService } from './media.service.js';
import { s3ClientProvider, s3PublicClientProvider } from './s3.provider.js';
import {
  Assignment,
  AssignmentSubmission,
  AssignmentsSchema,
  AssignmentSubmissionsSchema,
} from '../assignments/assignment.schema.js';
import {
  Certificate,
  CertificatesSchema,
} from '../certificates/certificate.schema.js';
import { Course, CoursesSchema } from '../courses/course.schema.js';
import { Lecture, LecturesSchema } from '../courses/curriculum.schema.js';
import {
  Enrollment,
  EnrollmentsSchema,
} from '../enrollments/enrollments.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Assignment.name, schema: AssignmentsSchema },
      { name: AssignmentSubmission.name, schema: AssignmentSubmissionsSchema },
      { name: Certificate.name, schema: CertificatesSchema },
      { name: Course.name, schema: CoursesSchema },
      { name: Lecture.name, schema: LecturesSchema },
      { name: Enrollment.name, schema: EnrollmentsSchema },
    ]),
  ],
  controllers: [MediaController],
  providers: [s3ClientProvider, s3PublicClientProvider, MediaService],
  exports: [MediaService],
})
export class MediaModule {}
