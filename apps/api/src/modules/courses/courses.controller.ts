import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator.js';
import { CoursesService } from './courses.service.js';
import { CurriculumService } from './curriculum.service.js';
import { toCourseCardDto } from './course.presenter.js';
import { ZQuery } from '../../common/decorators/z-params.decorator.js';
import { listCoursesQuerySchema } from './courses.schemas.js';
import type { ListCoursesQuery } from './courses.schemas.js';
import { UsersService } from '../users/users.service.js';
import { CategoriesService } from '../categories/categories.service.js';
import { MediaService } from '../media/media.service.js';
import { RedisService } from '../../common/redis/redis.service.js';
import type { LectureSummaryDto } from './curriculum.service.js';

const toPublicLecture = (l: LectureSummaryDto) => ({
  id: l.id,
  title: l.title,
  type: l.type,
  order: l.order,
  durationSec: l.durationSec,
  hasVideo: l.hasVideo,
  subSectionId: l.subSectionId,
  isPreview: Boolean(l.isPreview),
});

@Public()
@Controller('courses')
export class CoursesController {
  constructor(
    private readonly coursesService: CoursesService,
    private readonly curriculumService: CurriculumService,
    private readonly usersService: UsersService,
    private readonly categoriesService: CategoriesService,
    private readonly mediaService: MediaService,
    private readonly cache: RedisService,
  ) {}

  @Get()
  async list(@ZQuery(listCoursesQuerySchema) query: ListCoursesQuery) {
    return this.cache.cached('courses', query, () => this.listUncached(query));
  }
  private async listUncached(query: ListCoursesQuery) {
    const { items, total, page, limit } =
      await this.coursesService.listPublished(query);
    const cards = await this.decorate(items);
    return { items: cards, total, page, limit };
  }

  @Get(':slug')
  async detail(@Param('slug') slug: string) {
    const course = await this.coursesService.findBySlug(slug);
    if (!course || course.status !== 'published')
      throw new NotFoundException('Course tidak ditemukan');
    const [card] = await this.decorate([course]);
    const curriculum = await this.curriculumService.listSectionsWithLectures(
      String(course._id),
    );
    const publicCurriculum = curriculum.map((section) => ({
      id: section.id,
      title: section.title,
      order: section.order,
      lectures: section.lectures.map(toPublicLecture),
      subsections: section.subsections.map((sub) => ({
        id: sub.id,
        title: sub.title,
        order: sub.order,
        lectures: sub.lectures.map(toPublicLecture),
      })),
    }));
    const mentor = await this.usersService.findById(course.mentorId);
    const category = await this.categoriesService.getCategoryById(
      course.categoryId,
    );
    return {
      course: {
        ...card,
        description: course.description,
        learnings: course.learnings,
        requirements: course.requirements,
        mentor: {
          id: String(mentor?._id ?? ''),
          name: card.mentorName,
          bio: mentor?.bio ?? '',
        },
        category: category
          ? { id: category.id, name: category.name, slug: category.slug }
          : null,
        thumbnailKey: course.thumbnailKey || undefined,
        promoVideoUrl: course.promoVideoKey
          ? (
              await this.mediaService.createPresignedPlayback(
                course.promoVideoKey,
              )
            ).url
          : undefined,
      },
      curriculum: publicCurriculum,
    };
  }

  @Get(':slug/lectures/:lectureId/preview')
  async lecturePreview(
    @Param('slug') slug: string,
    @Param('lectureId') lectureId: string,
  ) {
    const course = await this.coursesService.findBySlug(slug);
    if (!course || course.status !== 'published')
      throw new NotFoundException('Course tidak ditemukan');
    const found = await this.curriculumService.lectureWithCourse(lectureId);
    if (!found || String(found.course._id) !== String(course._id)) {
      throw new NotFoundException('Lecture tidak ditemukan');
    }
    const { lecture } = found;
    if (!lecture.isPreview)
      throw new NotFoundException('Lecture ini tidak menyediakan pratinjau');
    if (lecture.type === 'video') {
      if (!lecture.videoKey)
        throw new NotFoundException('Lecture ini tidak menyediakan pratinjau');
      const playback = await this.mediaService.createPresignedPlayback(
        lecture.videoKey,
      );
      return {
        id: String(lecture._id),
        title: lecture.title,
        type: 'video',
        videoUrl: playback.url,
        expiresIn: playback.expiresIn,
      };
    }
    if (lecture.type === 'article') {
      return {
        id: String(lecture._id),
        title: lecture.title,
        type: 'article',
        body: lecture.contentBody ?? '',
      };
    }
    if (lecture.type === 'file') {
      if (!lecture.materialKey)
        throw new NotFoundException('Lecture ini tidak menyediakan pratinjau');
      // Pratinjau selalu inline; URL unduh hanya diberikan bila mentor
      // mengizinkan siswa mengunduh file materi ini.
      const preview = await this.mediaService.createPresignedPlayback(
        lecture.materialKey,
        'inline',
      );
      const download = lecture.materialDownloadable
        ? await this.mediaService.createPresignedPlayback(
            lecture.materialKey,
            'attachment',
          )
        : undefined;
      return {
        id: String(lecture._id),
        title: lecture.title,
        type: 'file',
        previewUrl: preview.url,
        downloadUrl: download?.url,
        materialDownloadable: Boolean(lecture.materialDownloadable),
        materialName: lecture.materialName ?? 'Materi',
        expiresIn: preview.expiresIn,
      };
    }
    throw new NotFoundException('Lecture ini tidak menyediakan pratinjau');
  }

  private async decorate(
    docs: Awaited<ReturnType<CoursesService['listPublished']>>['items'],
  ) {
    const [mentors, categories] = await Promise.all([
      this.usersService.findByIds([
        ...new Set(docs.map((doc) => doc.mentorId)),
      ]),
      this.categoriesService.list(),
    ]);
    const mentorNames = new Map(
      mentors.map((mentor) => [mentor.id, mentor.name]),
    );
    const categoryNames = new Map(
      categories.map((category) => [category.id, category.name]),
    );
    return Promise.all(
      docs.map(async (doc) => {
        const thumbnail = await (doc.thumbnailKey
          ? this.mediaService
              .createPresignedPlayback(doc.thumbnailKey)
              .catch(() => undefined)
          : Promise.resolve(undefined));
        return toCourseCardDto(doc, {
          mentorName: mentorNames.get(doc.mentorId) ?? 'Mentor',
          categoryName: categoryNames.get(doc.categoryId) ?? '-',
          thumbnailUrl: thumbnail?.url,
        });
      }),
    );
  }
}
