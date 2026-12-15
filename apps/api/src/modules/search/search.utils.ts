import type { estypes } from '@elastic/elasticsearch';
import type { SearchCoursesQueryDto } from './search.schemas.js';

/** Topologi index mengikuti env — node tunggal (dev) → multi-node (skala) tanpa ubah kode. */
export function courseIndexDefinition(opts?: {
  shards?: number;
  replicas?: number;
  refreshInterval?: string;
}): Pick<estypes.IndicesCreateRequest, 'settings' | 'mappings'> {
  return {
    settings: {
      number_of_shards: opts?.shards ?? 1,
      number_of_replicas: opts?.replicas ?? 0,
      refresh_interval: opts?.refreshInterval ?? '1s',
      analysis: {
        filter: {
          indonesian_stop: { type: 'stop', stopwords: '_indonesian_' },
          indonesian_stemmer: { type: 'stemmer', language: 'indonesian' },
          course_synonyms: { type: 'synonym_graph', synonyms: ['ajar, latih'] },
        },
        analyzer: {
          course_search: {
            type: 'custom',
            tokenizer: 'standard',
            filter: [
              'lowercase',
              'indonesian_stop',
              'indonesian_stemmer',
              'course_synonyms',
            ],
          },
        },
      },
    },
    mappings: {
      dynamic: 'strict',
      properties: {
        id: { type: 'keyword' },
        title: {
          type: 'text',
          analyzer: 'indonesian',
          search_analyzer: 'course_search',
        },
        summary: {
          type: 'text',
          analyzer: 'indonesian',
          search_analyzer: 'course_search',
        },
        description: {
          type: 'text',
          analyzer: 'indonesian',
          search_analyzer: 'course_search',
        },
        mentorName: { type: 'text' },
        categoryName: { type: 'text' },
        categoryId: { type: 'keyword' },
        status: { type: 'keyword' },
        slug: { type: 'keyword' },
        price: { type: 'integer' },
        currency: { type: 'keyword' },
        isFree: { type: 'boolean' },
        difficulty: { type: 'keyword' },
        language: { type: 'keyword' },
        studentsCount: { type: 'integer' },
        ratingAvg: { type: 'double' },
        ratingCount: { type: 'integer' },
        thumbnailKey: { type: 'keyword', index: false },
        featured: { type: 'boolean' },
        createdAt: { type: 'date' },
      },
    },
  };
}
export function buildSearchBody(
  query: SearchCoursesQueryDto,
): Omit<estypes.SearchRequest, 'index'> {
  const filter: estypes.QueryDslQueryContainer[] = [
    { term: { status: 'published' } },
  ];
  if (query.categoryId) filter.push({ term: { categoryId: query.categoryId } });
  if (query.freeOnly) filter.push({ term: { isFree: true } });
  if (query.difficulty) filter.push({ term: { difficulty: query.difficulty } });
  if (query.language) filter.push({ term: { language: query.language } });
  return {
    from: ((query.page ?? 1) - 1) * (query.limit ?? 12),
    size: query.limit ?? 12,
    track_total_hits: true,
    _source: { excludes: ['description'] },
    query: {
      bool: {
        filter,
        must: query.q
          ? [
              {
                multi_match: {
                  query: query.q,
                  fields: [
                    'title^3',
                    'summary^2',
                    'description',
                    'categoryName',
                    'mentorName',
                  ],
                  fuzziness: 'AUTO',
                },
              },
            ]
          : [{ match_all: {} }],
      },
    },
    sort:
      query.sort === 'popular'
        ? [{ studentsCount: 'desc' }, { id: 'asc' }]
        : query.q && query.sort !== 'newest'
          ? [{ _score: { order: 'desc' } }, { id: 'asc' }]
          : [{ createdAt: 'desc' }, { id: 'asc' }],
    highlight: {
      pre_tags: ['\uE000'],
      post_tags: ['\uE001'],
      fields: {
        title: { number_of_fragments: 0 },
        summary: { number_of_fragments: 0 },
      },
    },
    aggs: {
      categories: { terms: { field: 'categoryId', size: 1000 } },
      free: { filter: { term: { isFree: true } } },
    },
  };
}
