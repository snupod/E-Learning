import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CoursesSchema, Course } from './course.schema.js';
import {
  LecturesSchema,
  SectionsSchema,
  SubSectionsSchema,
  Lecture,
  Section,
  SubSection,
} from './curriculum.schema.js';
import {
  EnrollmentsSchema,
  Enrollment,
  LectureProgress,
  LectureProgressSchema,
  QuizAttempt,
  QuizAttemptsSchema,
} from '../enrollments/enrollments.schema.js';
import {
  Assignment,
  AssignmentsSchema,
  AssignmentSubmission,
  AssignmentSubmissionsSchema,
} from '../assignments/assignment.schema.js';
import {
  DiscussionThread,
  DiscussionsSchema,
} from '../discussions/discussions.schema.js';
import { CoursesService } from './courses.service.js';
import { CurriculumService } from './curriculum.service.js';
import { MentorInsightsService } from './mentor-insights.service.js';
import { CoursesController } from './courses.controller.js';
import { MentorCoursesController } from './mentor-courses.controller.js';
import { AdminCoursesController } from './admin-courses.controller.js';
import { CategoriesModule } from '../categories/categories.module.js';
import { UsersModule } from '../users/users.module.js';
import { MediaModule } from '../media/media.module.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Course.name, schema: CoursesSchema },
      { name: Section.name, schema: SectionsSchema },
      { name: SubSection.name, schema: SubSectionsSchema },
      { name: Lecture.name, schema: LecturesSchema },
      { name: Enrollment.name, schema: EnrollmentsSchema },
      { name: LectureProgress.name, schema: LectureProgressSchema },
      { name: QuizAttempt.name, schema: QuizAttemptsSchema },
      { name: Assignment.name, schema: AssignmentsSchema },
      { name: AssignmentSubmission.name, schema: AssignmentSubmissionsSchema },
      { name: DiscussionThread.name, schema: DiscussionsSchema },
    ]),
    CategoriesModule,
    UsersModule,
    MediaModule,
  ],
  controllers: [
    CoursesController,
    MentorCoursesController,
    AdminCoursesController,
  ],
  providers: [CoursesService, CurriculumService, MentorInsightsService],
  exports: [CoursesService, CurriculumService],
})
export class CoursesModule {}
