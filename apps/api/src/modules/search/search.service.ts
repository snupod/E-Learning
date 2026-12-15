import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Client, errors } from '@elastic/elasticsearch';
import { randomUUID } from 'node:crypto';
import { trace, SpanStatusCode } from '@opentelemetry/api';
import { Course } from '../courses/course.schema.js';
import { User } from '../users/users.schema.js';
import { Category } from '../categories/categories.schema.js';
import { MediaService } from '../media/media.service.js';
import { escapeRegExp } from '../../common/utils/escape-regexp.utils.js';
import type { SearchCoursesQueryDto } from './search.schemas.js';
import { courseIndexDefinition, buildSearchBody } from './search.utils.js';

type IndexedCourse = {
  id: string;
  title: string;
  slug: string;
  summary: string;
  description: string;
  price: number;
  currency: string;
  status: string;
  isFree: boolean;
  studentsCount: number;
  ratingAvg: number;
  ratingCount: number;
  mentorName: string;
  categoryName: string;
  categoryId: string;
  difficulty: string;
  language: string;
  thumbnailKey: string;
  featured: boolean;
  createdAt: string;
};
type CourseRow = Course & { _id: unknown; createdAt?: Date };
type SearchHit = {
  _source: IndexedCourse;
  highlight?: Record<string, string[]>;
};

@Injectable()
export class SearchService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(SearchService.name);
  private readonly client: Client;
  private timer?: ReturnType<typeof setTimeout>;
  private stopped = false;
  private writes: Promise<unknown> = Promise.resolve();
  private reconciliation?: Promise<number>;
  private failures = 0;
  private openUntil = 0;
  private syncFailureWarned = false;

  constructor(
    private readonly config: ConfigService,
    @InjectModel(Course.name) private readonly courses: Model<Course>,
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(Category.name) private readonly categories: Model<Category>,
    private readonly media: MediaService,
  ) {
    this.client = new Client({
      node: config.get<string>('elasticsearch.node') ?? 'http://127.0.0.1:9200',
      requestTimeout: 5000,
      maxRetries: 1,
    });
  }

  private get index(): string {
    return (
      this.config.get<string>('elasticsearch.coursesIndex') ?? 'lms-courses'
    );
  }
  private serialize<T>(work: () => Promise<T>): Promise<T> {
    const result = this.writes.then(work);
    this.writes = result.catch(() => undefined);
    return result;
  }
  onApplicationBootstrap(): void {
    this.schedule(0);
  }
  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.writes;
    await this.client.close();
  }
  private schedule(delay: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => void this.reconcileAutomatically(), delay);
    this.timer.unref();
  }
  private async reconcileAutomatically(): Promise<void> {
    try {
      await this.reindexPublished();
      this.syncFailureWarned = false;
    } catch {
      // ES mati = katalog fallback ke MongoDB (didesain begitu); warn sekali
      // per masa gagal saja, bukan tiap siklus interval.
      if (!this.syncFailureWarned) {
        this.syncFailureWarned = true;
        this.logger.warn('Sinkronisasi pencarian gagal; katalog memakai MongoDB');
      }
    } finally {
      const interval = Number(this.config.get('elasticsearch.syncIntervalMs'));
      this.schedule(
        Number.isFinite(interval) && interval >= 1000 ? interval : 3_600_000,
      );
    }
  }
  private async documents(rows: CourseRow[]): Promise<IndexedCourse[]> {
    if (!rows.length) return [];
    const [mentors, categories] = await Promise.all([
      this.users
        .find({ _id: { $in: [...new Set(rows.map((c) => c.mentorId))] } })
        .select('name')
        .lean()
        .exec(),
      this.categories
        .find({ _id: { $in: [...new Set(rows.map((c) => c.categoryId))] } })
        .select('name')
        .lean()
        .exec(),
    ]);
    const mentorNames = new Map(mentors.map((m) => [String(m._id), m.name]));
    const categoryNames = new Map(
      categories.map((c) => [String(c._id), c.name]),
    );
    return rows.map((c) => ({
      id: String(c._id),
      title: c.title,
      slug: c.slug,
      summary: c.summary,
      description: c.description,
      price: c.price,
      currency: c.currency ?? 'IDR',
      status: c.status,
      isFree: c.price === 0,
      studentsCount: c.studentsCount ?? 0,
      ratingAvg: c.ratingAvg ?? 0,
      ratingCount: c.ratingCount ?? 0,
      mentorName: mentorNames.get(c.mentorId) ?? 'Mentor',
      categoryName: categoryNames.get(c.categoryId) ?? '-',
      categoryId: c.categoryId,
      difficulty: c.difficulty ?? 'beginner',
      language: c.language ?? 'id',
      thumbnailKey: c.thumbnailKey ?? '',
      featured: Boolean(c.featured),
      createdAt: (c.createdAt ?? new Date()).toISOString(),
    }));
  }
  private async cards(hits: SearchHit[]) {
    return Promise.all(
      hits.map(async ({ _source: d, highlight }) => ({
        id: d.id,
        title: d.title,
        slug: d.slug,
        summary: d.summary,
        price: d.price,
        currency: d.currency,
        status: d.status,
        isFree: d.isFree,
        studentsCount: d.studentsCount,
        ratingAvg: d.ratingAvg,
        ratingCount: d.ratingCount,
        mentorName: d.mentorName,
        categoryName: d.categoryName,
        categoryId: d.categoryId,
        difficulty: d.difficulty,
        language: d.language,
        featured: d.featured,
        createdAt: d.createdAt,
        hasThumbnail: Boolean(d.thumbnailKey),
        thumbnailUrl: d.thumbnailKey
          ? (
              await this.media
                .createPresignedPlayback(d.thumbnailKey)
                .catch(() => undefined)
            )?.url
          : undefined,
        highlight,
      })),
    );
  }
  @OnEvent('course.published')
  @OnEvent('course.unpublished')
  @OnEvent('course.enrolled')
  @OnEvent('course.review-updated')
  async onCourseChanged(payload: { courseId: string }): Promise<void> {
    if (this.stopped) return;
    try {
      await this.serialize(async () => {
        const course = await this.courses
          .findById(payload.courseId)
          .lean()
          .exec();
        if (course?.status === 'published') {
          const [document] = await this.documents([course]);
          await this.client.index({
            index: this.index,
            id: payload.courseId,
            document,
            refresh: 'wait_for',
            require_alias: true,
          });
        } else
          await this.client.delete(
            { index: this.index, id: payload.courseId, refresh: 'wait_for' },
            { ignore: [404] },
          );
      });
    } catch {
      this.logger.warn(
        `Sinkronisasi kursus ${payload.courseId} tertunda sampai reindex`,
      );
    }
  }
  async search(query: SearchCoursesQueryDto) {
    const page = query.page ?? 1,
      limit = query.limit ?? 12;
    if (Date.now() < this.openUntil) return this.fallback(query);
    return trace
      .getTracer('lms-search')
      .startActiveSpan('elasticsearch.search', async (span) => {
        try {
          const response = await this.client.search<
            IndexedCourse,
            {
              categories: {
                buckets: Array<{ key: string; doc_count: number }>;
              };
              free: { doc_count: number };
            }
          >(
            { index: this.index, ...buildSearchBody(query) },
            { maxRetries: 0 },
          );
          this.failures = 0;
          this.openUntil = 0;
          const facets = {
            categories:
              response.aggregations?.categories.buckets.map((b) => ({
                id: b.key,
                count: b.doc_count,
              })) ?? [],
            free: response.aggregations?.free.doc_count ?? 0,
          };
          const hits = response.hits.hits
            .filter((h) => h._source)
            .map((h) => ({ _source: h._source!, highlight: h.highlight }));
          const total =
            typeof response.hits.total === 'number'
              ? response.hits.total
              : (response.hits.total?.value ?? 0);
          return {
            items: await this.cards(hits),
            total,
            page,
            limit,
            facets,
            source: 'elasticsearch',
          };
        } catch {
          span.setStatus({ code: SpanStatusCode.ERROR });
          if (++this.failures >= 3) this.openUntil = Date.now() + 30_000;
          if (this.failures === 1)
            this.logger.warn('Pencarian Elasticsearch gagal; beralih ke MongoDB');
          return this.fallback(query);
        } finally {
          span.end();
        }
      });
  }
  private async fallback(query: SearchCoursesQueryDto) {
    const page = query.page ?? 1,
      limit = query.limit ?? 12;
    const filter: Record<string, unknown> = { status: 'published' };
    if (query.categoryId) filter.categoryId = query.categoryId;
    if (query.freeOnly) filter.price = 0;
    if (query.difficulty) filter.difficulty = query.difficulty;
    if (query.language) filter.language = query.language;
    if (query.q) {
      const rx = new RegExp(escapeRegExp(query.q), 'i');
      filter.$or = [{ title: rx }, { summary: rx }];
    }
    const [rows, total, buckets] = await Promise.all([
      this.courses
        .find(filter)
        .select(
          '-certificateTemplate -learnings -requirements -welcomeMessage -congratsMessage',
        )
        .sort(
          query.sort === 'popular'
            ? { studentsCount: -1, _id: -1 }
            : { createdAt: -1, _id: -1 },
        )
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.courses.countDocuments(filter).exec(),
      this.courses
        .aggregate<{ _id: string; count: number; free: number }>([
          { $match: filter },
          {
            $group: {
              _id: '$categoryId',
              count: { $sum: 1 },
              free: { $sum: { $cond: [{ $eq: ['$price', 0] }, 1, 0] } },
            },
          },
        ])
        .exec(),
    ]);
    return {
      items: await this.cards(
        (await this.documents(rows)).map((d) => ({ _source: d })),
      ),
      total,
      page,
      limit,
      facets: {
        categories: buckets.map((b) => ({ id: b._id, count: b.count })),
        free: buckets.reduce((n, b) => n + b.free, 0),
      },
      source: 'mongodb',
    };
  }
  reindexPublished(): Promise<number> {
    if (this.reconciliation) return this.reconciliation;
    this.reconciliation = this.serialize(() => this.rebuild()).finally(() => {
      this.reconciliation = undefined;
    });
    return this.reconciliation;
  }
  private async rebuild(): Promise<number> {
    const target = `${this.index}-v-${Date.now()}-${randomUUID().slice(0, 8)}`;
    await this.client.indices.create({
      index: target,
      ...courseIndexDefinition({
        shards: this.config.get<number>('elasticsearch.shards'),
        replicas: this.config.get<number>('elasticsearch.replicas'),
        refreshInterval: this.config.get<string>('elasticsearch.refreshInterval'),
      }),
    });
    let count = 0,
      switched = false;
    const cursor = this.courses
      .find({ status: 'published' })
      .select(
        '-certificateTemplate -learnings -requirements -welcomeMessage -congratsMessage',
      )
      .lean()
      .cursor({ batchSize: 200 });
    try {
      let batch: CourseRow[] = [];
      const flush = async () => {
        const documents = await this.documents(batch);
        const result = await this.client.bulk({
          operations: documents.flatMap((d) => [
            { index: { _index: target, _id: d.id } },
            d,
          ]),
        });
        if (result.errors)
          throw new Error('Bulk index gagal; alias lama dipertahankan');
        count += documents.length;
        batch = [];
      };
      for await (const row of cursor) {
        if (this.stopped) throw new Error('Aplikasi berhenti');
        batch.push(row);
        if (batch.length === 200) await flush();
      }
      if (batch.length) await flush();
      await this.client.indices.refresh({ index: target });
      let previous: string[] = [];
      try {
        previous = Object.keys(
          await this.client.indices.getAlias({ name: this.index }),
        );
      } catch (e) {
        if (!(e instanceof errors.ResponseError && e.statusCode === 404))
          throw e;
      }
      const legacy =
        previous.length === 0 &&
        (await this.client.indices.exists({ index: this.index }));
      await this.client.indices.updateAliases({
        actions: [
          ...previous.map((index) => ({
            remove: { index, alias: this.index },
          })),
          ...(legacy ? [{ remove_index: { index: this.index } }] : []),
          { add: { index: target, alias: this.index, is_write_index: true } },
        ],
      });
      switched = true;
      for (const index of previous.filter((i) =>
        i.startsWith(`${this.index}-v-`),
      )) {
        await this.client.indices
          .delete({ index })
          .catch(() => this.logger.warn(`Indeks lama ${index} belum terhapus`));
      }
      this.logger.log(`Reindex selesai: ${count} kursus`);
      return count;
    } finally {
      await cursor.close();
      if (!switched) {
        // A switch can commit before its response times out. Delete the target
        // only after Elasticsearch confirms it is not serving the live alias.
        try {
          const aliases = await this.client.indices.getAlias({ index: target });
          const active = Object.values(aliases).some((entry) =>
            Boolean(entry.aliases?.[this.index]),
          );
          if (!active) await this.client.indices.delete({ index: target });
        } catch {
          this.logger.warn(
            `Pembersihan indeks ${target} ditunda karena status alias belum pasti`,
          );
        }
      }
    }
  }
}
