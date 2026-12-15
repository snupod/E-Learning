import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SearchService } from '../../dist/modules/search/search.service.js';
import {
  buildSearchBody,
  courseIndexDefinition,
} from '../../dist/modules/search/search.utils.js';
import { searchCoursesQuerySchema } from '../../dist/modules/search/search.schemas.js';
import { RedisService } from '../../dist/common/redis/redis.service.js';
import { RedisThrottleStorage } from '../../dist/common/redis/redis-throttle.storage.js';
import { renderMail } from '../../dist/common/mail/mail-template.js';
import { MediaService } from '../../dist/modules/media/media.service.js';
import sharp from 'sharp';

const config = { get: () => undefined };

test('ambiguous alias timeout never deletes a target that became active', async () => {
  const cursor = { async *[Symbol.asyncIterator]() {}, close: async () => {} };
  const chain = {
    select: () => chain,
    lean: () => chain,
    cursor: () => cursor,
  };
  const service = new SearchService(config, { find: () => chain }, {}, {}, {});
  let deleted = false;
  service.client.indices.create = async () => ({});
  service.client.indices.refresh = async () => ({});
  service.client.indices.exists = async () => false;
  service.client.indices.getAlias = async (args) =>
    args.index ? { target: { aliases: { 'lms-courses': {} } } } : {};
  service.client.indices.updateAliases = async () => {
    throw new Error('response lost after commit');
  };
  service.client.indices.delete = async () => {
    deleted = true;
  };
  try {
    await assert.rejects(service.reindexPublished(), /response lost/);
    assert.equal(deleted, false);
  } finally {
    await service.onModuleDestroy();
  }
});
function query(value) {
  const chain = {
    select: () => chain,
    sort: () => chain,
    skip: () => chain,
    limit: () => chain,
    lean: () => chain,
    exec: async () => value,
  };
  return chain;
}

test('ES outage uses MongoDB, opens circuit after 3 failures, then recovers', async () => {
  const courses = {
    find: () => query([]),
    countDocuments: () => query(3),
    aggregate: () => query([]),
  };
  const service = new SearchService(config, courses, {}, {}, {});
  let calls = 0;
  service.client.search = async () => {
    calls++;
    throw new Error('offline');
  };
  const input = searchCoursesQuerySchema.parse({
    q: 'pelatihan',
    freeOnly: false,
  });
  try {
    for (let i = 0; i < 4; i++) {
      const result = await service.search(input);
      assert.equal(result.source, 'mongodb');
      assert.equal(result.total, 3);
    }
    assert.equal(calls, 3);
    service.openUntil = 0;
    service.client.search = async () => ({
      hits: { total: { value: 0 }, hits: [] },
    });
    assert.equal((await service.search(input)).source, 'elasticsearch');
    assert.equal(service.failures, 0);
  } finally {
    await service.onModuleDestroy();
  }
});

test('failed bulk rebuild keeps the live alias untouched and cleans the incomplete index', async () => {
  const row = {
    _id: 'a',
    mentorId: 'b',
    categoryId: 'c',
    title: 'Kursus',
    price: 0,
    status: 'published',
  };
  const cursor = {
    async *[Symbol.asyncIterator]() {
      yield row;
    },
    close: async () => {},
  };
  const chain = {
    select: () => chain,
    lean: () => chain,
    cursor: () => cursor,
  };
  const service = new SearchService(
    config,
    { find: () => chain },
    { find: () => query([]) },
    { find: () => query([]) },
    {},
  );
  let switched = false,
    cleaned = false;
  service.client.indices.create = async () => ({});
  service.client.indices.getAlias = async () => ({});
  service.client.bulk = async () => ({ errors: true });
  service.client.indices.updateAliases = async () => {
    switched = true;
  };
  service.client.indices.delete = async () => {
    cleaned = true;
  };
  try {
    await assert.rejects(service.reindexPublished(), /Bulk index gagal/);
    assert.equal(switched, false);
    assert.equal(cleaned, true);
  } finally {
    await service.onModuleDestroy();
  }
});

test('search validates result window and includes published filter, exact totals, safe highlight markers', () => {
  assert.equal(
    searchCoursesQuerySchema.safeParse({ page: 900, limit: 50 }).success,
    false,
  );
  const body = buildSearchBody(
    searchCoursesQuerySchema.parse({ freeOnly: 'true', language: 'id' }),
  );
  assert.equal(body.track_total_hits, true);
  assert.ok(body.query.bool.filter.some((f) => f.term?.status === 'published'));
  assert.ok(body.query.bool.filter.some((f) => f.term?.isFree === true));
  assert.deepEqual(body.highlight.pre_tags, ['\uE000']);
  assert.equal(courseIndexDefinition().settings.number_of_replicas, 0);
});

test('Redis cache miss/failure returns fresh data and invalidation prevents reuse', async () => {
  const service = new RedisService(config);
  let value = 1,
    version = '1';
  const entries = new Map();
  Object.defineProperty(service.client, 'isReady', { value: true });
  service.client.get = async (key) =>
    key === `${service.prefix}catalog:version` ? version : entries.get(key);
  service.client.set = async (key, data) => {
    entries.set(key, data);
  };
  service.client.incr = async () => {
    version = String(Number(version) + 1);
  };
  assert.equal(await service.cached('courses', {}, async () => value), 1);
  value = 2;
  assert.equal(await service.cached('courses', {}, async () => value), 1);
  await service.invalidateCatalog();
  assert.equal(await service.cached('courses', {}, async () => value), 2);
  service.client.get = async () => {
    throw new Error('offline');
  };
  assert.equal(await service.cached('courses', {}, async () => 3), 3);
});

test('production throttling rejects requests when shared storage is unavailable', async () => {
  const storage = new RedisThrottleStorage(
    { client: { isReady: false } },
    { get: () => 'production' },
  );
  try {
    await assert.rejects(
      storage.increment('key', 1000, 3, 1000, 'default'),
      /Layanan keamanan/,
    );
  } finally {
    storage.onModuleDestroy();
  }
});

test('email subject is escaped and responsive wrapper preserves body', () => {
  const html = renderMail(
    '<script>alert(1)</script>',
    '<p>Kode Anda: 123456</p>',
  );
  assert.ok(html.includes('max-width:600px'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('<p>Kode Anda: 123456</p>'));
});

test('thumbnail completion generates 3 WebP variants once and bounds dimensions', async () => {
  const source = await sharp({
    create: { width: 1024, height: 768, channels: 3, background: '#2443c8' },
  })
    .png()
    .toBuffer();
  const objects = new Map();
  let uploads = 0;
  const s3 = {
    send: async (command) => {
      if (command.constructor.name === 'HeadObjectCommand') {
        if (objects.has(command.input.Key)) return {};
        throw { $metadata: { httpStatusCode: 404 } };
      }
      if (command.constructor.name === 'GetObjectCommand')
        return {
          ContentLength: source.length,
          Body: { transformToByteArray: async () => source },
        };
      uploads++;
      objects.set(command.input.Key, command.input.Body);
      return {};
    },
  };
  const media = new MediaService(s3, {}, config);
  const key = 'thumbnail/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.png';
  const [a, b] = await Promise.all([
    media.completeThumbnail(key),
    media.completeThumbnail(key),
  ]);
  assert.equal(a, b);
  assert.equal(uploads, 3);
  await media.completeThumbnail(key);
  assert.equal(uploads, 3);
  for (const width of [320, 640, 960]) {
    const data = objects.get(key.replace('.png', `_${width}.webp`));
    const metadata = await sharp(data).metadata();
    assert.equal(metadata.width, width);
    assert.equal(metadata.height, Math.round((width * 9) / 16));
    assert.equal(metadata.format, 'webp');
  }
});

test('ES results whitelist public card fields and preserve facets/highlights', async () => {
  const service = new SearchService(
    config,
    {},
    {},
    {},
    {
      createPresignedPlayback: async () => ({
        url: 'https://media.example/thumbnail',
      }),
    },
  );
  service.client.search = async () => ({
    hits: {
      total: { value: 1 },
      hits: [
        {
          _source: {
            id: '1',
            title: 'Pelatihan',
            summary: 'Ringkasan',
            thumbnailKey: 'thumbnail/private-key.png',
            description: 'Internal index content',
            internalSecret: 'never-return',
          },
          highlight: { title: ['\uE000Pelatihan\uE001'] },
        },
      ],
    },
    aggregations: {
      categories: { buckets: [{ key: 'medis', doc_count: 1 }] },
      free: { doc_count: 1 },
    },
  });
  try {
    const result = await service.search(searchCoursesQuerySchema.parse({}));
    assert.equal(result.total, 1);
    assert.equal(
      result.items[0].thumbnailUrl,
      'https://media.example/thumbnail',
    );
    assert.equal(result.items[0].description, undefined);
    assert.equal(result.items[0].thumbnailKey, undefined);
    assert.equal(result.items[0].internalSecret, undefined);
    assert.deepEqual(result.facets, {
      categories: [{ id: 'medis', count: 1 }],
      free: 1,
    });
    assert.deepEqual(result.items[0].highlight.title, [
      '\uE000Pelatihan\uE001',
    ]);
  } finally {
    await service.onModuleDestroy();
  }
});
