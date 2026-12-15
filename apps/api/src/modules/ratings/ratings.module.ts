import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Rating, RatingsSchema } from './ratings.schema.js';
import { Course, CoursesSchema } from '../courses/course.schema.js';
import {
  Enrollment,
  EnrollmentsSchema,
} from '../enrollments/enrollments.schema.js';
import { UsersModule } from '../users/users.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { RatingsService } from './ratings.service.js';
import { ReviewsController } from './ratings.controller.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Rating.name, schema: RatingsSchema },
      { name: Course.name, schema: CoursesSchema },
      { name: Enrollment.name, schema: EnrollmentsSchema },
    ]),
    UsersModule,
    NotificationsModule,
  ],
  controllers: [ReviewsController],
  providers: [RatingsService],
  exports: [RatingsService],
})
export class RatingsModule {}
