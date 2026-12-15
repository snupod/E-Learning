import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  EnrollmentsSchema,
  Enrollment,
  LectureProgress,
  LectureProgressSchema,
  QuizAttempt,
  QuizAttemptsSchema,
} from './enrollments.schema.js';
import {
  EnrollmentsController,
  AdminEnrollmentsController,
} from './enrollments.controller.js';
import { EnrollmentsService } from './enrollments.service.js';
import { Course, CoursesSchema } from '../courses/course.schema.js';
import { Lecture, LecturesSchema } from '../courses/curriculum.schema.js';
import {
  Assignment,
  AssignmentsSchema,
  AssignmentSubmission,
  AssignmentSubmissionsSchema,
} from '../assignments/assignment.schema.js';
import { CoursesModule } from '../courses/courses.module.js';
import { UsersModule } from '../users/users.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Enrollment.name, schema: EnrollmentsSchema },
      { name: LectureProgress.name, schema: LectureProgressSchema },
      { name: QuizAttempt.name, schema: QuizAttemptsSchema },
      { name: Course.name, schema: CoursesSchema },
      { name: Lecture.name, schema: LecturesSchema },
      { name: Assignment.name, schema: AssignmentsSchema },
      { name: AssignmentSubmission.name, schema: AssignmentSubmissionsSchema },
    ]),
    CoursesModule,
    UsersModule,
    NotificationsModule,
  ],
  controllers: [EnrollmentsController, AdminEnrollmentsController],
  providers: [EnrollmentsService],
  exports: [EnrollmentsService],
})
export class EnrollmentsModule {}
