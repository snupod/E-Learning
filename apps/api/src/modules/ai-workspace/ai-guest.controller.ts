import { Controller, Post, Req, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { ZBody } from '../../common/decorators/z-params.decorator.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { z } from 'zod';
import { askExternalAi } from './ai-service-client.js';

/**
 * Endpoint TAMU (publik): biarkan calon pengguna mencoba AI Tools beberapa
 * kali sebelum diminta masuk. Koneksi ke LLM eksternal tetap server-side —
 * API key tidak pernah tampil di browser.
 *
 * Kuota tamu: per-IP, di memori (per pod). Frontend juga membatasi 3 pesan
 * per browser; batas server ini sebagai pengaman penyalahgunaan.
 */
const GUEST_MAX_PER_IP_PER_DAY = 5;
const GUEST_WINDOW_MS = 24 * 60 * 60 * 1000;

const guestMessageSchema = z.object({
  text: z.string().trim().min(3, 'Pertanyaan terlalu pendek').max(2000),
});
type GuestMessageInput = z.infer<typeof guestMessageSchema>;

const hits = new Map<string, number[]>();

function ipOf(req: Request): string {
  // JANGAN baca X-Forwarded-For mentah — klien bisa memalsukannya sehingga
  // kuota tamu per-IP terlewati (temuan review 26 Nov, PoC 7/7 lolos).
  // Dengan `trust proxy` aktif (main.ts), req.ip = IP klien asli yang
  // dihitung Express dari hop proxy tepercaya; entri spoof di kiri diabaikan.
  return req.ip ?? 'unknown';
}

function underQuota(ip: string): boolean {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < GUEST_WINDOW_MS);
  if (list.length >= GUEST_MAX_PER_IP_PER_DAY) return false;
  list.push(now);
  hits.set(ip, list);
  // bersihkan IP yang sudah lama tidak aktif agar Map tidak membengkak
  if (hits.size > 5000) {
    for (const [k, v] of hits) {
      if (v.every((t) => now - t >= GUEST_WINDOW_MS)) hits.delete(k);
    }
  }
  return true;
}

@Controller('ai/guest')
export class AiGuestController {
  @Public()
  @Post('message')
  async message(@Req() req: Request, @ZBody(guestMessageSchema) body: GuestMessageInput) {
    const ip = ipOf(req);
    if (!underQuota(ip)) {
      throw new UnauthorizedException(
        'Kuota percobaan tamu untuk perangkat ini sudah habis. Silakan masuk dengan akun Arjuna Insight.',
      );
    }
    const reply = await askExternalAi(body.text, 'documents');
    if (!reply) {
      throw new ServiceUnavailableException(
        'Layanan AI sedang tidak tersedia. Silakan coba lagi beberapa saat.',
      );
    }
    return { reply, guest: true };
  }
}
