import { Module } from '@nestjs/common';
import {
  SearchController,
  AdminSearchController,
} from './search.controller.js';
import { SearchService } from './search.service.js';
import { MongooseModule } from '@nestjs/mongoose';
import { Course, CoursesSchema } from '../courses/course.schema.js';
import { User, UsersSchema } from '../users/users.schema.js';
import { Category, CategoriesSchema } from '../categories/categories.schema.js';
import { MediaModule } from '../media/media.module.js';

@Module({
  imports: [
    MediaModule,
    MongooseModule.forFeature([
      { name: Course.name, schema: CoursesSchema },
      { name: User.name, schema: UsersSchema },
      { name: Category.name, schema: CategoriesSchema },
    ]),
  ],
  controllers: [SearchController, AdminSearchController],
  providers: [SearchService],
  exports: [SearchService],
})
export class SearchModule {}
