import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Announcement, AnnouncementSchema } from './announcement.schema.js';
import { Course, CoursesSchema } from '../courses/course.schema.js';
import {
  Enrollment,
  EnrollmentsSchema,
} from '../enrollments/enrollments.schema.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { AnnouncementsService } from './announcements.service.js';
import { AnnouncementsController } from './announcements.controller.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Announcement.name, schema: AnnouncementSchema },
      { name: Course.name, schema: CoursesSchema },
      { name: Enrollment.name, schema: EnrollmentsSchema },
    ]),
    NotificationsModule,
  ],
  controllers: [AnnouncementsController],
  providers: [AnnouncementsService],
})
export class AnnouncementsModule {}
