import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  AssignmentsSchema,
  Assignment,
  AssignmentSubmissionsSchema,
  AssignmentSubmission,
} from './assignment.schema.js';
import { CoursesSchema, Course } from '../courses/course.schema.js';
import { Lecture, LecturesSchema } from '../courses/curriculum.schema.js';
import {
  Enrollment,
  EnrollmentsSchema,
  QuizAttempt,
  QuizAttemptsSchema,
} from '../enrollments/enrollments.schema.js';
import { UsersModule } from '../users/users.module.js';
import { EnrollmentsModule } from '../enrollments/enrollments.module.js';
import { AssignmentsService } from './assignments.service.js';
import {
  AssignmentsController,
  MeGradesController,
} from './assignments.controller.js';
import {
  MentorAssignmentCreateController,
  MentorAssignmentsController,
} from './mentor-assignments.controller.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Assignment.name, schema: AssignmentsSchema },
      { name: AssignmentSubmission.name, schema: AssignmentSubmissionsSchema },
      { name: Course.name, schema: CoursesSchema },
      { name: Lecture.name, schema: LecturesSchema },
      { name: Enrollment.name, schema: EnrollmentsSchema },
      { name: QuizAttempt.name, schema: QuizAttemptsSchema },
    ]),
    UsersModule,
    EnrollmentsModule,
  ],
  controllers: [
    AssignmentsController,
    MeGradesController,
    MentorAssignmentCreateController,
    MentorAssignmentsController,
  ],
  providers: [AssignmentsService],
})
export class AssignmentsModule {}
