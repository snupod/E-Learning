import { queryOptions } from '@tanstack/react-query';
import { searchCatalog, type CatalogQuery } from './api.js';

export function catalogQuery(query: CatalogQuery = {}) {
  return queryOptions({
    queryKey: [
      'catalog',
      query.q ?? '',
      query.categoryId,
      Boolean(query.freeOnly),
      query.difficulty,
      query.language,
      query.sort ?? 'newest',
      query.page ?? 1,
    ],
    queryFn: () => searchCatalog({ ...query, sort: query.sort ?? 'newest', page: query.page ?? 1 }),
    staleTime: 60_000,
  });
}
