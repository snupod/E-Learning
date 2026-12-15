import { createSsoToken, getAccessToken } from './api.js';
import { toast } from './toast.js';

/** URL `next` eksternal (http/https) menandakan alur SSO antar aplikasi ekosistem. */
export function isExternalUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return /^https?:\/\//i.test(url);
}

/** Login submission and the authenticated route effect share one token request. */
let redirectInFlight: Promise<void> | null = null;

/**
 * Membuka aplikasi ekosistem membawa token SSO bila user sudah masuk.
 * Kembalikan true bila redirect dimulai (pemanggil sebaiknya preventDefault
 * pada aksi klik). Bila belum masuk, biarkan perilaku default (tab baru).
 */
export async function openWithSso(url: string): Promise<boolean> {
  if (!isExternalUrl(url) || !getAccessToken()) return false;
  try {
    await redirectExternalNext(url);
  } catch {
    toast.error('Tidak dapat membuka AI Tools. Silakan coba lagi.');
  }
  // The click is handled even on failure; opening a bare callback restarts login.
  return true;
}

/** Setelah login di LMS, arahkan `next` eksternal dengan token SSO terlampir. */
export async function redirectExternalNext(next: string): Promise<void> {
  if (!isExternalUrl(next)) return;
  redirectInFlight ??= (async () => {
    const sso = await createSsoToken();
    if (typeof sso?.token !== 'string' || !/^[a-f\d]{48}$/i.test(sso.token))
      throw new Error('Token masuk AI Tools tidak valid. Silakan coba lagi.');
    const callback = new URL(sso.redirectUrl);
    if (!['http:', 'https:'].includes(callback.protocol) ||
        callback.searchParams.get('token') !== sso.token)
      throw new Error('Tautan masuk AI Tools tidak valid. Silakan coba lagi.');
    window.location.href = callback.toString();
  })().catch((error: unknown) => {
    redirectInFlight = null;
    throw error;
  });
  await redirectInFlight;
}
