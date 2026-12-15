import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { listCategories } from '../lib/api.js';
import { catalogQuery } from '../lib/catalog-query.js';
import { Header } from '../components/Header.js';
import { CourseCardTile } from '../components/CourseCardTile.js';
import { ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Input } from '../components/ui/inputs.js';
import { cn } from '../lib/utils.js';
import { DIFFICULTY_OPTIONS, LANGUAGE_OPTIONS } from '../lib/constants.js';

export function Catalog() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const searchInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // Back can arrive before React commits the submitted URL transition.
    // Sync the uncontrolled draft with browser history even in that case.
    const syncHistory = () => {
      if (searchInput.current)
        searchInput.current.value = new URLSearchParams(window.location.search).get('q') ?? '';
    };
    window.addEventListener('popstate', syncHistory);
    return () => window.removeEventListener('popstate', syncHistory);
  }, []);
  const categoryId = params.get('category') ?? undefined;
  const freeOnly = params.get('free') === '1';
  const difficulty = params.get('difficulty') ?? undefined;
  const language = params.get('language') ?? undefined;
  const sort = (params.get('sort') as 'newest' | 'popular' | null) ?? 'newest';
  const requestedPage = Number(params.get('page') ?? 1);
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  const cats = useQuery({ queryKey: ['cats'], queryFn: () => listCategories() });
  const courses = useQuery(
    catalogQuery({ q: q || undefined, categoryId, freeOnly, difficulty, language, sort, page }),
  );

  const patch = (next: Record<string, string | null>) => {
    setParams((prev) => {
      const merged = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(next)) {
        if (v === null) merged.delete(k);
        else merged.set(k, v);
      }
      return merged;
    });
  };

  return (
    <div className="min-h-screen">
      <Header />
      <section className="bg-[var(--color-heading)] py-12 text-white dark:bg-[#0a101d]">
        <div className="mx-auto max-w-7xl px-4 xl:px-6">
          <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">
            Skill bertahap, <span className="text-[#8ea4ff]">bersertifikat</span>
          </h1>
          <p className="mt-2 text-[#c5cede]">Cari kursus yang pas untuk kompetensi Anda.</p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-10 xl:px-6">
        <div className="mb-8 flex flex-wrap gap-2">
          <FilterChip
            active={!categoryId && !freeOnly && !difficulty && !language}
            onClick={() =>
              patch({ category: null, free: null, difficulty: null, language: null, page: null })
            }
          >
            Semua
          </FilterChip>
          <FilterChip
            active={freeOnly}
            onClick={() => patch({ free: freeOnly ? null : '1', category: null, page: null })}
          >
            Gratis{courses.data?.facets ? ` (${courses.data.facets.free})` : ''}
          </FilterChip>
          <FilterChip
            active={sort === 'popular'}
            onClick={() => patch({ sort: sort === 'popular' ? null : 'popular', page: null })}
          >
            Populer
          </FilterChip>
          <span aria-hidden className="mx-1 w-px self-stretch bg-[var(--line-strong)]" />
          <Input
            ref={searchInput}
            placeholder="Cari judul / ringkasan… (enter)"
            key={q}
            defaultValue={q}
            maxLength={120}
            onKeyDown={(e) => {
              if (e.key === 'Enter') patch({ q: e.currentTarget.value.trim() || null, page: null });
            }}
            className="h-10 w-full shadow-[var(--shadow-card)] sm:ms-auto sm:w-auto sm:min-w-[260px]"
          />
          <FilterSelect
            ariaLabel="Filter kategori"
            value={categoryId ?? ''}
            options={
              cats.data?.map((c) => ({
                value: c.id,
                label: `${c.name}${courses.data?.facets ? ` (${courses.data.facets.categories.find((b) => b.id === c.id)?.count ?? 0})` : ''}`,
              })) ?? []
            }
            allLabel="Semua kategori"
            active={Boolean(categoryId)}
            onChange={(v) => patch({ category: v || null, page: null })}
          />
          <FilterSelect
            ariaLabel="Filter tingkat kesulitan"
            value={difficulty ?? ''}
            options={DIFFICULTY_OPTIONS.map((d) => ({ value: d.value, label: d.label }))}
            allLabel="Semua tingkat"
            active={Boolean(difficulty)}
            onChange={(v) => patch({ difficulty: v || null, page: null })}
          />
          <FilterSelect
            ariaLabel="Filter bahasa"
            value={language ?? ''}
            options={LANGUAGE_OPTIONS.map((l) => ({ value: l.value, label: l.label }))}
            allLabel="Semua bahasa"
            active={Boolean(language)}
            onChange={(v) => patch({ language: v || null, page: null })}
          />
        </div>

        {courses.isError ? (
          <div role="alert" className="py-12 text-center">
            <p>Katalog belum dapat dimuat.</p>
            <button type="button" className="mt-3 underline" onClick={() => void courses.refetch()}>
              Coba lagi
            </button>
          </div>
        ) : courses.isLoading ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-80 animate-pulse rounded-[12px] bg-[var(--bg-soft)]" />
            ))}
          </div>
        ) : courses.data && courses.data.items.length > 0 ? (
          <>
            <div className="mb-5 font-mono text-[11px] tracking-[0.14em] text-[var(--fg-soft)]">
              {courses.data.total} HASIL
            </div>
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {courses.data.items.map((c) => (
                <CourseCardTile key={c.id} course={c} />
              ))}
            </div>
            {courses.data.total > courses.data.limit && (
              <Pagination
                page={courses.data.page}
                total={courses.data.total}
                limit={courses.data.limit}
                onChange={(p) => {
                  patch({ page: p === 1 ? null : String(p) });
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            )}
          </>
        ) : (
          <div className="rounded-[12px] border border-dashed border-[var(--line-strong)] px-4 py-10 text-center sm:p-14">
            <p className="text-lg font-bold">Tidak ada hasil</p>
            <p className="mt-1 text-sm text-[var(--fg-soft)]">
              Coba kata kunci atau filter berbeda.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/** Daftar nomor halaman dengan elipsis, mis. 1 … 4 5 6 … 20. */
function pageList(current: number, total: number): Array<number | '…'> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const uniq = new Set<number>([1, 2, current - 1, current, current + 1, total - 1, total]);
  const nums = [...uniq].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const out: Array<number | '…'> = [];
  let prev = 0;
  for (const n of nums) {
    if (n - prev > 1) out.push('…');
    out.push(n);
    prev = n;
  }
  return out;
}

function Pagination({
  page,
  total,
  limit,
  onChange,
}: {
  page: number;
  total: number;
  limit: number;
  onChange: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / limit));
  const btn = cn(
    'grid h-11 min-w-11 place-items-center rounded-lg border px-3 text-sm font-semibold transition',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/50',
    'disabled:cursor-not-allowed disabled:opacity-40',
  );
  return (
    <nav
      className="mt-10 flex flex-wrap items-center justify-center gap-2"
      aria-label="Navigasi halaman"
    >
      <button
        type="button"
        className={btn}
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
        aria-label="Halaman sebelumnya"
      >
        <span className="flex items-center gap-1">
          <ChevronLeft className="h-4 w-4" /> Sebelumnya
        </span>
      </button>
      {pageList(page, pages).map((p, i) =>
        p === '…' ? (
          <span
            key={`dots-${i}`}
            aria-hidden
            className="grid h-11 min-w-6 place-items-center text-sm text-[var(--fg-soft)]"
          >
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            onClick={() => onChange(p)}
            aria-current={p === page ? 'page' : undefined}
            aria-label={`Halaman ${p}`}
            className={cn(
              btn,
              p === page
                ? 'border-transparent bg-[image:var(--grad)] text-white'
                : 'border-[var(--line-strong)] hover:bg-[var(--bg-soft)]',
            )}
          >
            {p}
          </button>
        ),
      )}
      <button
        type="button"
        className={btn}
        onClick={() => onChange(page + 1)}
        disabled={page >= pages}
        aria-label="Halaman berikutnya"
      >
        <span className="flex items-center gap-1">
          Berikutnya <ChevronRight className="h-4 w-4" />
        </span>
      </button>
    </nav>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'rounded-full border px-4 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/50',
        active
          ? 'border-transparent bg-[image:var(--grad)] text-white shadow-[var(--shadow-lift)]'
          : 'border-[var(--line-strong)] bg-[var(--card)] text-[var(--fg)] hover:border-[var(--accent)] hover:text-[var(--accent)]',
      )}
    >
      {children}
    </button>
  );
}

function FilterSelect({
  ariaLabel,
  value,
  options,
  allLabel,
  active,
  onChange,
}: {
  ariaLabel: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  allLabel: string;
  active?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div
      className={cn(
        'relative flex h-11 w-full min-w-0 items-center rounded-full border transition focus-within:ring-2 focus-within:ring-[var(--accent)]/40 sm:h-10 sm:w-52',
        active
          ? 'border-transparent bg-[image:var(--grad)] text-white shadow-[var(--shadow-lift)]'
          : 'border-[var(--line-strong)] bg-[var(--card)] text-[var(--fg)] hover:border-[var(--accent)] hover:text-[var(--accent)]',
      )}
    >
      <select
        aria-label={ariaLabel}
        className="h-full min-w-0 w-full cursor-pointer appearance-none bg-transparent pl-4 pr-16 text-base font-semibold outline-none sm:text-sm"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="" className="bg-[var(--card)] text-[var(--fg)]">
          {allLabel}
        </option>
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-[var(--card)] text-[var(--fg)]">
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute right-12 top-1/2 h-4 w-4 -translate-y-1/2 opacity-70"
      />
      {active && (
        <button
          type="button"
          aria-label={`Hapus ${ariaLabel}`}
          onClick={() => onChange('')}
          className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full bg-white text-[#2443c8] shadow-sm transition hover:bg-white/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <X aria-hidden className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
