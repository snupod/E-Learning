import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Coupon, CouponsSchema } from './coupon.schema.js';
import { Course, CoursesSchema } from '../courses/course.schema.js';
import { User, UsersSchema } from '../users/users.schema.js';
import { CouponsService } from './coupons.service.js';
import {
  AdminCouponsController,
  MentorCouponsController,
} from './coupons.controller.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Coupon.name, schema: CouponsSchema },
      { name: Course.name, schema: CoursesSchema },
      { name: User.name, schema: UsersSchema },
    ]),
  ],
  controllers: [AdminCouponsController, MentorCouponsController],
  providers: [CouponsService],
  exports: [CouponsService],
})
export class CouponsModule {}
