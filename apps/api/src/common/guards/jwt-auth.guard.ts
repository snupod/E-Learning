import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import type { AuthenticatedUser } from '../decorators/current-user.decorator.js';

interface AccessPayload {
  sub: string;
  email: string;
  role: string;
  idleExpiresAt?: number;
}

type AuthedRequest = Request & { user?: AuthenticatedUser };

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const header = request.headers.authorization ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException('Token akses hilang');
    }
    try {
      const payload = await this.jwtService.verifyAsync<AccessPayload>(token);
      if (
        !Number.isFinite(payload.idleExpiresAt) ||
        payload.idleExpiresAt! <= Date.now() / 1000
      ) {
        throw new Error('Sesi berakhir setelah 24 jam tidak aktif');
      }
      // Never allow a missing owner to become an unscoped database filter.
      if (
        typeof payload.sub !== 'string' ||
        !/^[a-f\d]{24}$/i.test(payload.sub) ||
        typeof payload.email !== 'string' ||
        !['student', 'mentor', 'admin'].includes(payload.role)
      )
        throw new Error('Invalid access claims');
      request.user = {
        id: payload.sub,
        email: payload.email,
        role: payload.role,
      };
    } catch {
      throw new UnauthorizedException(
        'Token akses tidak valid atau kadaluarsa',
      );
    }
    return true;
  }
}
