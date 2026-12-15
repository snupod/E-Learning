import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DiscussionsSchema, DiscussionThread } from './discussions.schema.js';
import { DiscussionsController } from './discussions.controller.js';
import { DiscussionsService } from './discussions.service.js';
import { Course, CoursesSchema } from '../courses/course.schema.js';
import {
  Enrollment,
  EnrollmentsSchema,
} from '../enrollments/enrollments.schema.js';
import { Lecture, LecturesSchema } from '../courses/curriculum.schema.js';
import { UsersModule } from '../users/users.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: DiscussionThread.name, schema: DiscussionsSchema },
      { name: Course.name, schema: CoursesSchema },
      { name: Enrollment.name, schema: EnrollmentsSchema },
      { name: Lecture.name, schema: LecturesSchema },
    ]),
    UsersModule,
    NotificationsModule,
  ],
  controllers: [DiscussionsController],
  providers: [DiscussionsService],
})
export class DiscussionsModule {}
