import { UnauthorizedException } from '@nestjs/common';
import {
  Body,
  Controller,
  Cookies,
  Get,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { Throttle } from '@nestjs/throttler';
import { UseGuards } from '@nestjs/common';
import { FriendlyThrottlerGuard } from '../../common/guards/friendly-throttler.guard.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { ZBody } from '../../common/decorators/z-params.decorator.js';
import { AuthService, type AuthTokensResult } from './auth.service.js';
import {
  changePasswordSchema,
  resetPasswordSchema,
  verifyResetCodeSchema,
  loginSchema,
  registerSchema,
  sendOtpSchema,
  emailChallengeSchema,
  verifyEmailSchema,
  googleLoginSchema,
  type ChangePasswordInput,
  type LoginInput,
  type RegisterInput,
  type SendOtpInput,
} from './auth.schemas.js';
import { ssoExchangeSchema, type SsoExchangeInput } from './sso.schemas.js';
import { toSafeUser } from '../users/users.schema.js';
import { UsersService } from '../users/users.service.js';

export const REFRESH_COOKIE = 'lms_rt';
const GOOGLE_NONCE_COOKIE = 'lms_google_nonce';

export interface RefreshCookieAttrs {
  httpOnly: true;
  sameSite: 'lax';
  secure: boolean;
  path: string;
  maxAge?: number;
}

@Controller('auth')
@UseGuards(FriendlyThrottlerGuard)
// Limit bisa dinaikkan untuk lingkungan uji via env (default produksi 30/menit).
@Throttle({ default: { limit: Number(process.env.THROTTLE_AUTH_LIMIT ?? 30), ttl: 60_000 } })
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly usersService: UsersService,
  ) {}

  private cookieAttrs(tokenExpiresAt: Date): RefreshCookieAttrs {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/api/auth',
      maxAge: Math.max(1000, tokenExpiresAt.getTime() - Date.now()),
    };
  }

  @Public()
  @Post('password/forgot')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async forgotPassword(@ZBody(sendOtpSchema) body: SendOtpInput) {
    return this.authService.requestPasswordReset(body.email);
  }

  @Public()
  @Post('password/reset')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async resetPassword(
    @ZBody(resetPasswordSchema) body: z.infer<typeof resetPasswordSchema>,
  ) {
    await this.authService.resetPassword(body);
    return { success: true };
  }

  /** Verifikasi kode pemulihan sebelum form kata sandi baru dibuka. */
  @Public()
  @Post('password/reset/verify')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async verifyResetCode(
    @ZBody(verifyResetCodeSchema) body: z.infer<typeof verifyResetCodeSchema>,
  ) {
    return this.authService.verifyResetCode(body);
  }

  @Public()
  @Post('register/send-otp')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async sendRegisterOtp(@ZBody(sendOtpSchema) body: SendOtpInput) {
    return this.authService.sendRegisterOtp(body.email, body.name);
  }

  @Public()
  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async register(
    @ZBody(registerSchema) body: RegisterInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.register({
      name: body.name,
      email: body.email,
      password: body.password,
      role: body.role,
      otp: body.otp,
      userAgent: req.headers['user-agent'] ?? '',
    });
    return 'tokens' in result ? this.authResponse(result, res) : result;
  }

  private authResponse({ user, tokens }: AuthTokensResult, res: Response) {
    res.cookie(
      REFRESH_COOKIE,
      tokens.refreshToken,
      this.cookieAttrs(tokens.refreshExpiresAt),
    );
    return {
      user,
      accessToken: tokens.accessToken,
      accessTokenExpiresIn: tokens.accessExpiresIn,
    };
  }

  @Public()
  @Post('email/verify')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async verifyEmail(
    @ZBody(verifyEmailSchema) body: z.infer<typeof verifyEmailSchema>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authResponse(
      await this.authService.verifyEmail(
        body.challengeId,
        body.code,
        req.headers['user-agent'] ?? '',
      ),
      res,
    );
  }

  @Public()
  @Post('email/resend')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async resendEmail(
    @ZBody(emailChallengeSchema) body: z.infer<typeof emailChallengeSchema>,
  ) {
    return this.authService.resendEmailCode(body.challengeId);
  }

  @Public()
  @Get('google')
  googleConfig(@Res({ passthrough: true }) res: Response) {
    const clientId = this.authService.googleClientId;
    if (!clientId) return { clientId: null, nonce: null };
    const nonce = randomBytes(32).toString('hex');
    res.cookie(GOOGLE_NONCE_COOKIE, nonce, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/api/auth',
      maxAge: 10 * 60_000,
    });
    return { clientId, nonce };
  }

  @Public()
  @Post('google')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async googleLogin(
    @ZBody(googleLoginSchema) body: z.infer<typeof googleLoginSchema>,
    @Cookies(GOOGLE_NONCE_COOKIE) nonce: string | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!nonce)
      throw new UnauthorizedException(
        'Sesi Google berakhir. Muat ulang halaman.',
      );
    const result = await this.authService.loginWithGoogle(
      body.credential,
      nonce,
      req.headers['user-agent'] ?? '',
      body.mode,
    );
    res.clearCookie(GOOGLE_NONCE_COOKIE, {
      path: '/api/auth',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    });
    return 'tokens' in result ? this.authResponse(result, res) : result;
  }

  @Public()
  // Limit bisa dinaikkan untuk lingkungan uji via env (default produksi 5/menit).
  @Throttle({ default: { limit: Number(process.env.THROTTLE_LOGIN_LIMIT ?? 5), ttl: 60_000 } })
  @Post('login')
  async login(
    @ZBody(loginSchema) body: LoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { user, tokens } = await this.authService.login({
      email: body.email,
      password: body.password,
      userAgent: req.headers['user-agent'] ?? '',
    });
    res.cookie(
      REFRESH_COOKIE,
      tokens.refreshToken,
      this.cookieAttrs(tokens.refreshExpiresAt),
    );
    return {
      user,
      accessToken: tokens.accessToken,
      accessTokenExpiresIn: tokens.accessExpiresIn,
    };
  }

  @Public()
  @Post('refresh')
  async refresh(
    @Cookies(REFRESH_COOKIE) refreshToken: string | undefined,
    @Body() body: { refreshToken?: string } | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    // Klien ekosistem lintas domain (mis. AI Tools) mengirim refresh token
    // lewat body karena cookie LMS tidak ikut terkirim lintas situs.
    const bodyToken =
      typeof body?.refreshToken === 'string' && body.refreshToken.length >= 10
        ? body.refreshToken
        : undefined;
    const token = bodyToken ?? refreshToken;
    if (!token) throw new UnauthorizedException('Refresh token tidak ada');
    const { user, tokens } = await this.authService.refresh(
      token,
      req.headers['user-agent'] ?? '',
      Boolean(bodyToken) || req.headers['x-session-activity'] === '1',
    );
    res.cookie(
      REFRESH_COOKIE,
      tokens.refreshToken,
      this.cookieAttrs(tokens.refreshExpiresAt),
    );
    return {
      user,
      accessToken: tokens.accessToken,
      accessTokenExpiresIn: tokens.accessExpiresIn,
      // Hanya dikirim untuk alur body (AI Tools) — bentuk respons web LMS tetap sama.
      ...(bodyToken ? { refreshToken: tokens.refreshToken } : {}),
    };
  }

  @Public()
  @Post('logout')
  async logout(
    @Cookies(REFRESH_COOKIE) refreshToken: string | undefined,
    @Body() body: { refreshToken?: string } | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    // Klien ekosistem lintas domain mengirim refresh token lewat body
    // agar sesi AI Tools-nya ikut dicabut saat keluar.
    const bodyToken =
      typeof body?.refreshToken === 'string' && body.refreshToken.length >= 10
        ? body.refreshToken
        : undefined;
    res.clearCookie(REFRESH_COOKIE, {
      path: '/api/auth',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    });
    await this.authService.logout(refreshToken);
    if (bodyToken) await this.authService.logout(bodyToken);
    return { success: true };
  }

  @Get('me')
  async me(@CurrentUser() user: AuthenticatedUser) {
    const record = await this.usersService.findById(user.id);
    if (!record) throw new UnauthorizedException('Sesi tidak valid');
    return toSafeUser(record);
  }

  @Patch('password')
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @ZBody(changePasswordSchema) body: ChangePasswordInput,
  ) {
    await this.authService.changePassword(user.id, body);
    return { success: true };
  }

  /**
   * Membuat token SSO sekali-pakai untuk membawa sesi yang sedang aktif
   * ke aplikasi ekosistem (domain berbeda), mis. AI Tools.
   */
  @Post('sso/token')
  async createSsoToken(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const sso = await this.authService.createSsoToken(
      user.id,
      'ai-tools',
      req.headers['user-agent'] ?? '',
    );
    const appUrl = process.env.AI_APP_URL ?? 'http://localhost:5174';
    return {
      token: sso.token,
      expiresAt: sso.expiresAt,
      appId: sso.appId,
      // URL API bukan string concat — tahan terhadap trailing slash di
      // AI_APP_URL (mencegah //callback yang bercampur di history/routing).
      redirectUrl: `${appUrl.replace(/\/+$/, '')}/callback?token=${encodeURIComponent(sso.token)}`,
    };
  }

  /** Menukar token SSO menjadi sesi baru untuk klien di domain ekosistem. */
  @Public()
  @Post('sso/exchange')
  async exchangeSsoToken(
    @ZBody(ssoExchangeSchema) body: SsoExchangeInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { user, tokens, appId } = await this.authService.exchangeSsoToken(
      body.token,
      req.headers['user-agent'] ?? '',
    );
    res.cookie(
      REFRESH_COOKIE,
      tokens.refreshToken,
      this.cookieAttrs(tokens.refreshExpiresAt),
    );
    return {
      user,
      appId,
      accessToken: tokens.accessToken,
      accessTokenExpiresIn: tokens.accessExpiresIn,
      // Dikirim karena cookie lintas domain tidak bisa diandalkan;
      // klien ekosistem menyimpannya dan memakainya lewat body saat refresh.
      refreshToken: tokens.refreshToken,
    };
  }
}
