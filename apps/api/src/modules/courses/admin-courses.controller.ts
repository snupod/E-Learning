import { Controller, Get, Post } from '@nestjs/common';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { CoursesService } from './courses.service.js';
import { toCourseCardDto } from './course.presenter.js';
import {
  ZBody,
  ZParam,
  ZQuery,
} from '../../common/decorators/z-params.decorator.js';
import {
  adminListCoursesQuerySchema,
  rejectCourseSchema,
  setFeaturedSchema,
} from './courses.schemas.js';
import type {
  AdminListCoursesQuery,
  RejectCourseInput,
  SetFeaturedInput,
} from './courses.schemas.js';
import { objectIdsSchema } from '../auth/auth.schemas.js';
import { UsersService } from '../users/users.service.js';
import { CategoriesService } from '../categories/categories.service.js';

@Roles('admin')
@Controller('admin/courses')
export class AdminCoursesController {
  constructor(
    private readonly coursesService: CoursesService,
    private readonly usersService: UsersService,
    private readonly categoriesService: CategoriesService,
  ) {}

  @Get()
  async list(
    @ZQuery(adminListCoursesQuerySchema) query: AdminListCoursesQuery,
  ) {
    const { items, total, page, limit } =
      await this.coursesService.listAdmin(query);
    // Batch mentor & kategori sekali — hindari 2N lookup per baris.
    const [mentors, categories] = await Promise.all([
      this.usersService.findByIds([
        ...new Set(items.map((doc) => doc.mentorId)),
      ]),
      this.categoriesService.list(),
    ]);
    const mentorNames = new Map(mentors.map((m) => [m.id, m.name]));
    const categoryNames = new Map(categories.map((c) => [c.id, c.name]));
    const cards = items.map((doc) => ({
      ...toCourseCardDto(doc, {
        mentorName: mentorNames.get(doc.mentorId) ?? 'Mentor',
        categoryName: categoryNames.get(doc.categoryId) ?? '-',
      }),
      // Catatan penolakan hanya untuk admin — tidak diekspos di DTO publik/mentor.
      rejectionNote: doc.rejectionNote ?? undefined,
    }));
    return { items: cards, total, page, limit };
  }

  @Post(':id/approve')
  async approve(
    @CurrentUser() user: { id: string; role: string },
    @ZParam('id', objectIdsSchema) id: string,
  ) {
    await this.coursesService.approve(id, user);
    return { success: true };
  }

  @Post(':id/reject')
  async reject(
    @CurrentUser() user: { id: string; role: string },
    @ZParam('id', objectIdsSchema) id: string,
    @ZBody(rejectCourseSchema) body: RejectCourseInput,
  ) {
    await this.coursesService.reject(id, body.note, user);
    return { success: true };
  }

  @Post(':id/featured')
  async setFeatured(
    @CurrentUser() user: { id: string; role: string },
    @ZParam('id', objectIdsSchema) id: string,
    @ZBody(setFeaturedSchema) body: SetFeaturedInput,
  ) {
    await this.coursesService.setFeatured(id, body.featured, user);
    return { success: true };
  }
}
