import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  QuizAttempt,
  QuizAttemptsSchema,
} from '../enrollments/enrollments.schema.js';
import { Course, CoursesSchema } from '../courses/course.schema.js';
import { LearningController } from './learning.controller.js';
import { LearningService } from './learning.service.js';
import { EnrollmentsModule } from '../enrollments/enrollments.module.js';
import { CoursesModule } from '../courses/courses.module.js';
import { MediaModule } from '../media/media.module.js';
import { UsersModule } from '../users/users.module.js';
import { CategoriesModule } from '../categories/categories.module.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: QuizAttempt.name, schema: QuizAttemptsSchema },
      { name: Course.name, schema: CoursesSchema },
    ]),
    EnrollmentsModule,
    CoursesModule,
    MediaModule,
    UsersModule,
    CategoriesModule,
  ],
  controllers: [LearningController],
  providers: [LearningService],
})
export class LearningModule {}
