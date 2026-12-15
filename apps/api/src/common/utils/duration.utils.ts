const DURATION_UNIT_MS = {
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
} as const;

/** Parse bentuk "15m" | "7d" | "3600s" | "12h" ke milidetik. Fallback 15 menit. */
export function parseDurationMs(
  value: string | undefined,
  fallbackMs = 15 * 60 * 1000,
): number {
  if (!value) return fallbackMs;
  const m = /^([0-9]+)([smhd])$/.exec(value.trim());
  if (!m) return fallbackMs;
  return Number(m[1]) * DURATION_UNIT_MS[m[2] as keyof typeof DURATION_UNIT_MS];
}
