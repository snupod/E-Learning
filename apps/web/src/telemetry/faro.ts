import { initializeFaro, getWebInstrumentations } from '@grafana/faro-web-sdk';

/**
 * Grafana Faro — observability frontend (Real User Monitoring).
 * Aktif hanya bila VITE_FARO_URL diset (Grafana Cloud / Faro Collector sendiri).
 * Default instrumentasi sudah mencakup: error JS, user action (klik),
 * navigasi halaman, web vitals, sesi user, dan frustration signal.
 */
export function startFaro(): void {
  const url = import.meta.env.VITE_FARO_URL as string | undefined;
  if (!url) return; // Observability dimatikan — no-op.

  initializeFaro({
    url,
    app: {
      name: 'lms-web',
      version: (import.meta.env.VITE_APP_VERSION as string | undefined) ?? '0.0.0',
      environment: (import.meta.env.MODE as string | undefined) ?? 'development',
    },
    instrumentations: getWebInstrumentations(),
  });
  console.log('[faro] aktif →', url);
}
