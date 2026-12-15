import { Link } from 'react-router';
import { formatIDR } from '../lib/utils.js';
import { Chip } from './ui/Panel.js';
import type { CourseCard } from '../lib/types.js';
import { thumbnailSrcSet } from '../lib/media.js';

export function CourseCardTile({ course }: { course: CourseCard }) {
  return (
    <article className="group h-full">
      <div className="flex h-full flex-col overflow-hidden rounded-[12px] border border-[var(--line)] bg-[var(--card)] shadow-[var(--shadow-card)] transition duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-lift)]">
        <Link to={`/courses/${course.slug}`} className="block">
          {course.hasThumbnail && course.thumbnailUrl ? (
            <img
              src={course.thumbnailUrl}
              srcSet={thumbnailSrcSet(course.thumbnailUrl)}
              sizes="(min-width: 1024px) 400px, (min-width: 768px) 50vw, 100vw"
              alt={course.title}
              loading="lazy"
              decoding="async"
              width={640}
              height={360}
              className="aspect-[16/9] w-full object-cover transition duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="relative aspect-[16/9] w-full overflow-hidden bg-[image:var(--grad)]">
              <span className="absolute bottom-3 left-4 font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-white/90">
                {course.categoryName}
              </span>
            </div>
          )}
        </Link>

        <div className="flex flex-1 flex-col p-4">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Chip tone="brand">{course.categoryName}</Chip>
            {course.isFree ? (
              <Chip tone="ok">GRATIS</Chip>
            ) : (
              <Chip tone="violet">{formatIDR(course.price)}</Chip>
            )}
            {(course.ratingCount ?? 0) > 0 && (
              <Chip tone="ok">
                ★ {course.ratingAvg?.toFixed(1)} ({course.ratingCount})
              </Chip>
            )}
          </div>

          <Link
            to={`/courses/${course.slug}`}
            className="font-bold leading-snug text-[var(--fg)] transition group-hover:text-[var(--accent)]"
          >
            <Highlighted text={course.title} fragment={course.highlight?.title?.[0]} />
          </Link>

          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[var(--fg-soft)]">
            <Highlighted text={course.summary} fragment={course.highlight?.summary?.[0]} />
          </p>

          <div className="mt-3 flex items-center gap-2 text-[12px] font-semibold text-[var(--fg-soft)]">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-[var(--bg-soft)] font-mono text-[10px] text-[var(--fg)]">
              {course.mentorName.slice(0, 1).toUpperCase()}
            </span>
            Oleh <span className="text-[var(--fg)]">{course.mentorName}</span>
          </div>

          <div className="mt-auto pt-4">
            <div className="mb-3 flex items-center gap-3 border-t border-[var(--line)] pt-3 font-mono text-[11px] font-semibold text-[var(--fg-soft)]">
              <span>{course.studentsCount} Siswa</span>
              <span aria-hidden className="h-1 w-1 rounded-full bg-[var(--line-strong)]" />
              <span>
                {new Date(course.createdAt).toLocaleDateString('id-ID', {
                  month: 'short',
                  year: 'numeric',
                })}
              </span>
            </div>
            <Link
              to={`/courses/${course.slug}`}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[var(--line-strong)] text-sm font-bold text-[var(--fg)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              Pelajari!
              <span aria-hidden>→</span>
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

// Render only text and our markers. Elasticsearch/user content is never HTML.
function Highlighted({ text, fragment }: { text: string; fragment?: string }) {
  if (!fragment) return text;
  return fragment.split(/(\uE000[^\uE001]*\uE001)/g).map((part, i) =>
    part.startsWith('\uE000') && part.endsWith('\uE001') ? (
      <mark key={i} className="rounded bg-amber-100 text-slate-950">
        {part.slice(1, -1)}
      </mark>
    ) : (
      part
    ),
  );
}
