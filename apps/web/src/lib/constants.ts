/** Opsi label untuk filter & tampilan course (disinkronkan dengan apps/api/src/shared/index.ts). */

/** Tautan ekosistem Arjuna (dipakai di landing & footer). */
export const AI_TOOLS_URL = 'https://ai.asvuro.com/';
export const ERM_URL = '/web-rme';

/** Aplikasi HelpDesk terpisah (chat agen, tiket, FAQ, forum).
 *  Dev: :3001 (menghindari bentrok dengan API LMS di :3000). Ganti saat deploy
 *  lewat VITE_HELPDESK_URL. */
export const HELPDESK_URL =
  (import.meta.env.VITE_HELPDESK_URL as string | undefined) || 'http://localhost:3001';

export const DIFFICULTY_OPTIONS = [
  { value: 'beginner', label: 'Pemula' },
  { value: 'intermediate', label: 'Menengah' },
  { value: 'advanced', label: 'Mahir' },
] as const;

export const LANGUAGE_OPTIONS = [
  { value: 'id', label: 'Bahasa Indonesia' },
  { value: 'en', label: 'English' },
] as const;

export function difficultyLabel(value?: string | null): string {
  return DIFFICULTY_OPTIONS.find((d) => d.value === value)?.label ?? 'Pemula';
}

export function languageLabel(value?: string | null): string {
  return LANGUAGE_OPTIONS.find((l) => l.value === value)?.label ?? 'Bahasa Indonesia';
}
