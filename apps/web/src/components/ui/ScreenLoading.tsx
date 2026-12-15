import { cn } from '../../lib/utils.js';

/** Loading bergaya aplikasi: logo M berdenyut + label mono.
 *  full=true mengisi seluruh layar; tanpa full = di dalam area konten. */
export function ScreenLoading({
  label = 'MEMUAT…',
  full = false,
}: {
  label?: string;
  full?: boolean;
}) {
  return (
    <div
      className={cn(
        'grid place-items-center gap-3',
        full ? 'min-h-screen' : 'py-16',
      )}
      role="status"
      aria-live="polite"
    >
      <span className="relative grid size-12 animate-pulse place-items-center rounded-xl bg-[image:var(--grad)] text-white shadow-[var(--shadow-lift)]">
        <span className="text-lg font-extrabold leading-none">M</span>
        <span
          aria-hidden
          className="absolute -right-1 -top-1 size-3 rounded-full border-2 border-[var(--card)] bg-[var(--violet)]"
        />
      </span>
      <p className="font-mono text-xs font-bold tracking-widest text-[var(--fg-soft)]">{label}</p>
    </div>
  );
}
