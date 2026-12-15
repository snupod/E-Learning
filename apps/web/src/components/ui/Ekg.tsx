import { cn } from '../../lib/utils.js';

interface EkgProps {
  percent: number;
  className?: string;
  showBeat?: boolean;
}

/** Progres sebagai garis EKG: polyline biru brand; penuh saat 100%. */
export function Ekg({ percent, className, showBeat = true }: EkgProps) {
  const clamped = Math.max(0, Math.min(100, percent));
  const w = 240;
  const h = 28;
  const px = (clamped / 100) * w;
  const beat =
    'M0 14 L26 14 L32 6 L38 22 L44 14 L60 14 L66 8 L72 20 L78 14 L120 14 L126 5 L132 23 L138 14 L180 14 L186 7 L192 21 L198 14 L240 14';
  const dotFrom = clamped > 0 ? Math.max(px - 30, 0) : 0;
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-7 w-60 max-w-full" aria-hidden>
        <path d={beat} fill="none" stroke="var(--line-strong)" strokeWidth="1.5" />
        <path
          d={beat}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2.2"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={`${clamped} ${100 - clamped + 0.01}`}
          className="transition-[stroke-dasharray] duration-700 ease-out"
        />
        {showBeat && clamped < 100 && (
          <circle r="3.2" fill="var(--violet)">
            <animate
              attributeName="cx"
              values={`${dotFrom};${px}`}
              dur="1.4s"
              repeatCount="indefinite"
            />
            <animate attributeName="cy" values="16;10;16" dur="1.4s" repeatCount="indefinite" />
            <animate
              attributeName="opacity"
              values="0;1;1;0"
              keyTimes="0;0.15;0.75;1"
              dur="1.4s"
              repeatCount="indefinite"
            />
          </circle>
        )}
      </svg>
      <span className="font-mono text-sm font-bold tabular-nums text-[var(--fg-soft)]">
        {clamped}%
      </span>
    </div>
  );
}
