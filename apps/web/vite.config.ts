import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Target API bisa digeser lewat env (mis. VITE_API_TARGET=http://localhost:3001
// saat port 3000 dipakai proses lain) tanpa mengubah file ini.
const apiTarget = process.env.VITE_API_TARGET ?? process.env.API_URL ?? 'http://localhost:3000';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Listen di semua interface (0.0.0.0) — browser yang resolve localhost ke
    // IPv4 tidak lagi ditolak (Vite default hanya [::1]).
    host: true,
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
        // Intersepsi error proxy sebelum handler bawaan vite: cukup satu baris
        // pesan ramah di terminal (bukan stack trace) dan respons 503 JSON
        // agar UI menangani kondisi API mati dengan anggun.
        configure: (proxy) => {
          const emit = proxy.emit.bind(proxy) as typeof proxy.emit;
          proxy.emit = function (event: string, ...args: unknown[]) {
            if (event !== 'error') return Reflect.apply(emit, proxy, [event, ...args]) as boolean;
            const err = args[0] as Error & { code?: string };
            const res = args[2] as
              { writeHead?: Function; end?: Function; headersSent?: boolean } | undefined;
            console.warn(
              `[proxy] API tidak terjangkau di ${apiTarget} (${err?.code ?? err?.message}). Jalankan API: npm run dev:api`,
            );
            // Panggil lewat objeknya (bukan destrukturisasi) agar `this` tetap terikat.
            if (
              res &&
              !res.headersSent &&
              typeof res.writeHead === 'function' &&
              typeof res.end === 'function'
            ) {
              res.writeHead(503, { 'Content-Type': 'application/json' });
              res.end(
                JSON.stringify({ message: 'API tidak tersedia — jalankan npm run dev:api.' }),
              );
            } else if (res && typeof res.end === 'function') {
              res.end();
            }
            return true;
          } as typeof proxy.emit;
        },
      },
    },
  },
});
