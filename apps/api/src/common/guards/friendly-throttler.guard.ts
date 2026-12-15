import { HttpException, HttpStatus } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { ThrottlerLimitDetail } from '@nestjs/throttler';

/**
 * ThrottlerGuard dengan pesan 429 berbahasa Indonesia. Pesan bawaan NestJS
 * ("ThrottlerException: Too Many Requests") merender mentah di UI klien.
 */
export class FriendlyThrottlerGuard extends ThrottlerGuard {
  protected override async throwThrottlingException(
    _context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    // timeToBlockExpire dalam detik — lihat throttler.service.js (v6).
    const seconds = Math.max(1, detail.timeToBlockExpire || 1);
    throw new HttpException(
      `Terlalu banyak percobaan. Coba lagi dalam ${seconds} detik.`,
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
