import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  HttpException,
  HttpStatus,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { JwtService } from '@nestjs/jwt';
import { Model } from 'mongoose';
import { randomBytes, randomInt, createHash, createHmac } from 'node:crypto';
import { compare, hash as bcryptHash } from 'bcryptjs';
import type {} from '../../shared/index.js';
import { parseDurationMs } from '../../common/utils/duration.utils.js';

import { UsersService } from '../users/users.service.js';
import type { ReadDocument } from '../../common/utils/read-document.js';
import { SafeUser, toSafeUser } from '../users/users.schema.js';
import type { UserDocument } from '../users/users.schema.js';
import {
  RefreshSession,
  RefreshSessionDocument,
} from '../users/refresh-sessions.schema.js';
import { SsoToken, SsoTokenDocument } from './sso-token.schema.js';
import { AuthOtp, AuthOtpDocument } from './otp.schema.js';
import {
  EmailChallenge,
  EmailChallengeDocument,
} from './email-challenge.schema.js';
import { MailerService } from '../../common/mail/mailer.service.js';
import { GoogleIdentityService } from './google-identity.service.js';

const BCRYPT_ROUNDS = 10;
const SSO_TOKEN_TTL_MS = 60_000;
const EMAIL_CODE_TTL_MS = 10 * 60_000;
const RESEND_DELAY_MS = 60_000;
const MAX_CODE_ATTEMPTS = 5;

const sha256Hex = (value: string): string =>
  createHash('sha256').update(value).digest('hex');

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  accessExpiresIn: number;
  refreshExpiresAt: Date;
}

export interface AuthTokensResult {
  user: SafeUser;
  tokens: TokenPair;
}

export interface EmailVerificationResult {
  requiresEmailVerification: true;
  challengeId: string;
  email: string;
  expiresAt: Date;
  resendAvailableAt: Date;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    @InjectModel(RefreshSession.name)
    private readonly sessionsModel: Model<RefreshSessionDocument>,
    @InjectModel(SsoToken.name)
    private readonly ssoTokenModel: Model<SsoTokenDocument>,
    @InjectModel(EmailChallenge.name)
    private readonly challengesModel: Model<EmailChallengeDocument>,
    private readonly mailer: MailerService,
    private readonly googleIdentity: GoogleIdentityService,
    @InjectModel(AuthOtp.name)
    private readonly otpModel: Model<AuthOtpDocument>,
  ) {}

  async sendRegisterOtp(
    rawEmail: string,
    name?: string,
  ): Promise<{ success: boolean; message: string }> {
    const email = rawEmail.toLowerCase().trim();
    if (await this.usersService.existsByEmail(email)) {
      throw new ConflictException('Email sudah terdaftar');
    }
    const code = randomInt(100_000, 1_000_000).toString();
    const codeHash = sha256Hex(code);
    const record = await this.otpModel
      .findOneAndUpdate(
        { email, purpose: 'register' },
        {
          email,
          codeHash,
          purpose: 'register',
          expiresAt: new Date(Date.now() + EMAIL_CODE_TTL_MS),
          attempts: 0,
        },
        { upsert: true, new: true },
      )
      .exec();
    try {
      await this.sendEmailCode(email, code, name);
    } catch (error) {
      await this.otpModel.deleteOne({ _id: record!._id, codeHash }).exec();
      throw error;
    }
    return {
      success: true,
      message: 'Kode OTP verifikasi telah dikirim ke email Anda',
    };
  }

  async verifyOtp(
    email: string,
    otp: string,
    purpose = 'register',
  ): Promise<void> {
    const now = new Date();
    const attempt = await this.otpModel
      .findOneAndUpdate(
        {
          email: email.toLowerCase().trim(),
          purpose,
          expiresAt: { $gt: now },
          attempts: { $lt: MAX_CODE_ATTEMPTS },
        },
        { $inc: { attempts: 1 } },
        { new: true },
      )
      .exec();
    if (!attempt) {
      throw new BadRequestException(
        'Kode OTP tidak ditemukan, kedaluwarsa, atau batas percobaan habis. Silakan kirim ulang kode.',
      );
    }
    const claimed = await this.otpModel
      .findOneAndDelete({
        _id: attempt._id,
        codeHash: sha256Hex(otp.trim()),
        expiresAt: { $gt: now },
        attempts: { $lte: MAX_CODE_ATTEMPTS },
      })
      .exec();
    if (!claimed) {
      throw new BadRequestException(
        'Kode OTP yang Anda masukkan salah atau sudah digunakan',
      );
    }
  }

  async register(input: {
    name: string;
    email: string;
    password: string;
    role: 'student';
    userAgent?: string;
    otp?: string;
  }): Promise<AuthTokensResult | EmailVerificationResult> {
    const email = input.email.toLowerCase().trim();
    if (await this.usersService.existsByEmail(email)) {
      throw new ConflictException('Email sudah terdaftar');
    }
    // Older clients request the OTP before submitting registration details.
    if (input.otp) {
      await this.verifyOtp(email, input.otp);
      const user = await this.createVerifiedUser({
        name: input.name,
        email,
        passwordHash: await bcryptHash(input.password, BCRYPT_ROUNDS),
        passwordSet: true,
      });
      return this.issueTokens(user, input.userAgent ?? '');
    }
    const passwordHash = await bcryptHash(input.password, BCRYPT_ROUNDS);
    return this.createEmailChallenge({
      name: input.name,
      email,
      passwordHash,
    });
  }

  get googleClientId(): string {
    return this.googleIdentity.clientId;
  }

  async loginWithGoogle(
    credential: string,
    nonce: string,
    userAgent = '',
    mode: 'login' | 'register' = 'login',
  ): Promise<AuthTokensResult | EmailVerificationResult> {
    const profile = await this.googleIdentity.verify(credential, nonce);
    const linked = await this.usersService.findByGoogleSubject(profile.sub);
    if (linked) {
      if (!linked.isActive) throw new ForbiddenException('Akun dinonaktifkan');
      return this.issueTokens(linked, userAgent);
    }
    const email = profile.email!.toLowerCase();
    const existing = await this.usersService.findByEmailWithHash(email);
    if (existing) {
      if (!existing.isActive)
        throw new ForbiddenException('Akun dinonaktifkan');
      if (existing.googleSubject && existing.googleSubject !== profile.sub) {
        throw new ConflictException(
          'Email sudah terhubung ke akun Google lain',
        );
      }
      // Linking an existing local account always requires access to its mailbox.
      return this.createEmailChallenge({
        email,
        userId: String(existing._id),
        googleSubject: profile.sub,
      });
    }
    if (mode !== 'register') {
      // Kebijakan: login Google TIDAK membuat akun baru. Pendaftaran via
      // Google hanya lewat tombol Google di halaman /register (mode register).
      throw new ForbiddenException(
        'Email Google ini belum terdaftar. Buka halaman Daftar lalu klik "Daftar dengan Google" untuk membuat akun, atau daftar dengan email & password.',
      );
    }
    // Pendaftaran via Google: email sudah diverifikasi Google (diecek di
    // GoogleIdentityService) → langsung buat akun student terverifikasi.
    const fallbackName = (email.split('@')[0] || '').trim();
    const candidateName = (profile.name?.trim() || fallbackName).slice(0, 80);
    return this.issueTokens(
      await this.createVerifiedUser({
        name: candidateName.length >= 2 ? candidateName : 'Pengguna Google',
        email,
        // Akun Google murni: hash acak yang tak akan cocok dengan password
        // mana pun (passwordSet false → user dapat mengatur password lewat
        // changePassword tanpa password lama).
        passwordHash: await bcryptHash(
          randomBytes(32).toString('hex'),
          BCRYPT_ROUNDS,
        ),
        googleSubject: profile.sub,
        passwordSet: false,
      }),
      userAgent,
    );
  }

  async verifyEmail(
    challengeId: string,
    code: string,
    userAgent = '',
  ): Promise<AuthTokensResult> {
    const now = new Date();
    // Reserve an attempt atomically, including successful attempts.
    const attempt = await this.challengesModel
      .findOneAndUpdate(
        {
          tokenHash: sha256Hex(challengeId),
          expiresAt: { $gt: now },
          codeExpiresAt: { $gt: now },
          attempts: { $lt: MAX_CODE_ATTEMPTS },
        },
        { $inc: { attempts: 1 } },
        { new: true },
      )
      .exec();
    if (!attempt)
      throw new UnauthorizedException(
        'Kode kedaluwarsa atau batas percobaan habis. Mulai lagi.',
      );
    // Delete is the one-time claim: only one concurrent request can obtain the challenge.
    const claimed = await this.challengesModel
      .findOneAndDelete({
        _id: attempt._id,
        codeHash: this.codeHash(challengeId, code),
        attempts: { $lte: MAX_CODE_ATTEMPTS },
        codeExpiresAt: { $gt: now },
      })
      .exec();
    if (!claimed)
      throw new UnauthorizedException(
        'Kode verifikasi salah atau sudah digunakan',
      );
    let user;
    if (claimed.userId && claimed.googleSubject) {
      const existing = await this.usersService.findById(claimed.userId);
      if (!existing || existing.email !== claimed.email)
        throw new UnauthorizedException('Akun tidak valid');
      if (!existing.isActive)
        throw new ForbiddenException('Akun dinonaktifkan');
      user = await this.usersService.linkGoogle(
        claimed.userId,
        claimed.googleSubject,
      );
      if (!user)
        throw new ConflictException(
          'Akun tidak dapat dihubungkan dengan Google',
        );
    } else {
      user = await this.createVerifiedUser({
        email: claimed.email,
        name: claimed.name!,
        passwordHash: claimed.passwordHash!,
        passwordSet: !claimed.googleSubject,
        ...(claimed.googleSubject
          ? { googleSubject: claimed.googleSubject }
          : {}),
      });
    }
    if (!user.isActive) throw new ForbiddenException('Akun dinonaktifkan');
    return this.issueTokens(user, userAgent);
  }

  async resendEmailCode(challengeId: string): Promise<EmailVerificationResult> {
    const now = new Date();
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const challenge = await this.challengesModel
      .findOneAndUpdate(
        {
          tokenHash: sha256Hex(challengeId),
          expiresAt: { $gt: new Date(Date.now() + EMAIL_CODE_TTL_MS) },
          attempts: { $lt: MAX_CODE_ATTEMPTS },
          sendCount: { $lt: 5 },
          resendAvailableAt: { $lte: now },
        },
        {
          $set: {
            codeHash: this.codeHash(challengeId, code),
            codeExpiresAt: new Date(Date.now() + EMAIL_CODE_TTL_MS),
            resendAvailableAt: new Date(Date.now() + RESEND_DELAY_MS),
          },
          $inc: { sendCount: 1 },
        },
        { new: true },
      )
      .exec();
    if (!challenge)
      throw new HttpException(
        'Tunggu sebelum mengirim ulang, atau mulai pendaftaran lagi jika sesi berakhir.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    try {
      await this.sendEmailCode(challenge.email, code);
    } catch (error) {
      await this.challengesModel
        .updateOne(
          { _id: challenge._id, codeHash: challenge.codeHash },
          { $set: { resendAvailableAt: new Date() }, $inc: { sendCount: -1 } },
        )
        .exec();
      throw error;
    }
    return this.verificationResult(challengeId, challenge);
  }

  private codeHash(challengeId: string, code: string): string {
    const secret = process.env.JWT_ACCESS_SECRET;
    if (!secret)
      throw new ServiceUnavailableException(
        'Konfigurasi autentikasi belum lengkap',
      );
    return createHmac('sha256', secret)
      .update(`${challengeId}:${code}`)
      .digest('hex');
  }

  private async createEmailChallenge(input: {
    email: string;
    name?: string;
    passwordHash?: string;
    googleSubject?: string;
    userId?: string;
  }): Promise<EmailVerificationResult> {
    // Per-address delivery limit is shared across registrations and Google linking.
    const recent = await this.challengesModel
      .countDocuments({ email: input.email, expiresAt: { $gt: new Date() } })
      .exec();
    if (recent >= 3)
      throw new HttpException(
        'Terlalu banyak permintaan kode. Coba lagi nanti.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    const challengeId = randomBytes(32).toString('hex');
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const challenge = await this.challengesModel.create({
      ...input,
      tokenHash: sha256Hex(challengeId),
      codeHash: this.codeHash(challengeId, code),
      attempts: 0,
      sendCount: 1,
      codeExpiresAt: new Date(Date.now() + EMAIL_CODE_TTL_MS),
      resendAvailableAt: new Date(Date.now() + RESEND_DELAY_MS),
      expiresAt: new Date(Date.now() + 30 * 60_000),
    });
    try {
      await this.sendEmailCode(input.email, code, input.name);
    } catch (error) {
      await this.challengesModel.deleteOne({ _id: challenge._id }).exec();
      throw error;
    }
    return this.verificationResult(challengeId, challenge);
  }

  private verificationResult(
    challengeId: string,
    challenge: EmailChallenge,
  ): EmailVerificationResult {
    return {
      requiresEmailVerification: true,
      challengeId,
      email: challenge.email,
      expiresAt: challenge.codeExpiresAt,
      resendAvailableAt: challenge.resendAvailableAt,
    };
  }

  /**
   * Template email kode OTP — dipakai verifikasi registrasi dan pemulihan
   * kata sandi agar tampilan keduanya konsisten.
   */
  private emailCodeHtml(
    code: string,
    name?: string,
    intro = 'Gunakan kode OTP di bawah ini untuk memverifikasi alamat email Anda di Arjuna Insight:',
    footerNote = 'Jika Anda tidak meminta kode verifikasi, silakan abaikan email ini. Jangan berikan kode ini kepada siapa pun.',
  ): string {
    const recipientName = (name?.trim() || 'Pengguna Arjuna Insight')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
    return `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b;">
          <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
            <div style="background: #0f172a; padding: 24px; text-align: center;">
              <h1 style="margin: 0; font-size: 20px; font-weight: 700; color: #ffffff; letter-spacing: 0.5px;">Arjuna Insight</h1>
            </div>
            <div style="padding: 32px 24px;">
              <div style="font-size: 16px; font-weight: 600; margin-bottom: 12px; color: #0f172a;">Halo ${recipientName},</div>
              <p style="font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 24px;">
                ${intro}
              </p>
              <div style="background: #f1f5f9; border: 2px dashed #cbd5e1; border-radius: 10px; padding: 20px; text-align: center; margin: 24px 0;">
                <span style="font-family: 'Courier New', Courier, monospace; font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #0284c7;">${code}</span>
                <div style="font-size: 12px; color: #64748b; margin-top: 8px;">Kode berlaku selama 10 menit</div>
              </div>
              <p style="font-size: 13px; color: #64748b; margin-bottom: 0;">
                ${footerNote}
              </p>
            </div>
            <div style="border-top: 1px solid #f1f5f9; padding: 16px 24px; font-size: 12px; color: #94a3b8; text-align: center;">
              &copy; ${new Date().getFullYear()} Arjuna Insight. Semua hak dilindungi.
            </div>
          </div>
        </div>
      `;
  }

  private async sendEmailCode(
    email: string,
    code: string,
    name?: string,
  ): Promise<void> {
    try {
      await this.mailer.send(
        email,
        'Kode verifikasi email Arjuna Insight',
        this.emailCodeHtml(code, name),
        true,
      );
    } catch {
      throw new ServiceUnavailableException(
        'Email verifikasi gagal dikirim. Silakan coba lagi.',
      );
    }
  }

  private async createVerifiedUser(input: {
    name: string;
    email: string;
    passwordHash: string;
    googleSubject?: string;
    passwordSet?: boolean;
  }) {
    try {
      return await this.usersService.createUser({
        ...input,
        role: 'student',
        emailVerifiedAt: new Date(),
      });
    } catch (error) {
      if ((error as { code?: number }).code === 11000)
        throw new ConflictException('Email sudah terdaftar. Silakan masuk.');
      throw error;
    }
  }

  async login(input: {
    email: string;
    password: string;
    userAgent?: string;
  }): Promise<AuthTokensResult> {
    const user = await this.usersService.findByEmailWithHash(
      input.email.toLowerCase(),
    );
    if (!user) throw new UnauthorizedException('Email atau password salah');
    const match = await compare(input.password, user.passwordHash);
    if (!match) throw new UnauthorizedException('Email atau password salah');
    if (!user.isActive) throw new ForbiddenException('Akun dinonaktifkan');
    return this.issueTokens(user, input.userAgent ?? '');
  }

  async changePassword(
    userId: string,
    input: { currentPassword?: string; newPassword: string },
  ): Promise<void> {
    const user = await this.usersService.findByIdWithHash(userId);
    if (!user) throw new UnauthorizedException('Sesi tidak valid');
    // Akun Google murni (belum pernah set password sendiri) boleh set langsung.
    if (user.passwordSet) {
      const match = await compare(
        input.currentPassword ?? '',
        user.passwordHash,
      );
      if (!match) throw new UnauthorizedException('Password saat ini salah');
    }
    user.passwordHash = await bcryptHash(input.newPassword, BCRYPT_ROUNDS);
    user.passwordSet = true;
    await user.save();
  }

  async requestPasswordReset(rawEmail: string) {
    const email = rawEmail.toLowerCase().trim();
    const challengeId = randomBytes(32).toString('hex');
    const response = {
      challengeId,
      message:
        'Jika email terdaftar, kode pemulihan akan dikirim. Periksa juga folder spam.',
    };
    const recent = await this.otpModel
      .countDocuments({
        email,
        purpose: /^reset:/,
        expiresAt: { $gt: new Date() },
      })
      .exec();
    if (recent >= 3) return response;
    const user = await this.usersService.findByEmailWithHash(email);
    if (!user || !user.isActive) return response;
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const record = await this.otpModel.create({
      email,
      purpose: `reset:${sha256Hex(challengeId)}`,
      codeHash: sha256Hex(code),
      expiresAt: new Date(Date.now() + EMAIL_CODE_TTL_MS),
      attempts: 0,
    });
    try {
      await this.mailer.send(
        email,
        'Kode pemulihan kata sandi',
        this.emailCodeHtml(
          code,
          user.name,
          'Gunakan kode di bawah ini untuk mengatur ulang kata sandi Anda di Arjuna Insight:',
          'Jika Anda tidak meminta pengaturan ulang kata sandi, silakan abaikan email ini. Jangan berikan kode ini kepada siapa pun.',
        ),
        true,
      );
    } catch {
      await this.otpModel.deleteOne({ _id: record._id }).exec();
      throw new ServiceUnavailableException(
        'Email pemulihan belum dapat dikirim. Silakan coba lagi.',
      );
    }
    return response;
  }

  /**
   * Memeriksa kode pemulihan tanpa mengonsumsinya: percobaan tetap dihitung
   * (anti brute-force), tapi record OTP dipertahankan agar `resetPassword`
   * masih dapat mengklaim kode yang sama setelah kata sandi diisi.
   */
  async verifyResetCode(input: {
    email: string;
    challengeId: string;
    code: string;
  }) {
    const email = input.email.toLowerCase().trim();
    const now = new Date();
    const attempt = await this.otpModel
      .findOneAndUpdate(
        {
          email,
          purpose: `reset:${sha256Hex(input.challengeId)}`,
          expiresAt: { $gt: now },
          attempts: { $lt: MAX_CODE_ATTEMPTS },
        },
        { $inc: { attempts: 1 } },
        { new: true },
      )
      .exec();
    if (!attempt) {
      throw new BadRequestException(
        'Kode pemulihan kedaluwarsa atau batas percobaan habis. Silakan kirim ulang kode.',
      );
    }
    const matched = await this.otpModel
      .countDocuments({
        _id: attempt._id,
        codeHash: sha256Hex(input.code.trim()),
      })
      .exec();
    if (!matched) {
      throw new BadRequestException('Kode pemulihan yang Anda masukkan salah');
    }
    return { valid: true };
  }

  async resetPassword(input: {
    email: string;
    challengeId: string;
    code: string;
    newPassword: string;
  }) {
    const email = input.email.toLowerCase().trim();
    await this.verifyOtp(
      email,
      input.code,
      `reset:${sha256Hex(input.challengeId)}`,
    );
    const user = await this.usersService.findByEmailWithHash(email);
    if (!user || !user.isActive)
      throw new BadRequestException('Permintaan pemulihan tidak valid');
    user.passwordHash = await bcryptHash(input.newPassword, BCRYPT_ROUNDS);
    user.passwordSet = true;
    await user.save();
    await this.sessionsModel.deleteMany({ userId: String(user._id) }).exec();
    await this.otpModel.deleteMany({ email, purpose: /^reset:/ }).exec();
  }

  async refresh(
    rawToken: string,
    userAgent = '',
    active = true,
  ): Promise<AuthTokensResult> {
    if (!rawToken) throw new UnauthorizedException('Sesi refresh tidak valid');
    const tokenHash = sha256Hex(rawToken);
    const session = await this.sessionsModel.findOne({ tokenHash }).exec();
    if (!session) throw new UnauthorizedException('Sesi refresh tidak valid');
    if (session.expiresAt.getTime() <= Date.now()) {
      await session.deleteOne();
      throw new UnauthorizedException('Sesi refresh kadaluarsa');
    }
    const user = await this.usersService.findById(session.userId);
    if (!user) {
      await session.deleteOne();
      throw new UnauthorizedException('Sesi refresh tidak valid');
    }
    if (!user.isActive) {
      await session.deleteOne();
      throw new ForbiddenException('Akun dinonaktifkan');
    }
    await session.deleteOne();
    return this.issueTokens(
      user,
      userAgent,
      active ? Date.now() + 86_400_000 : session.expiresAt.getTime(),
    );
  }

  /**
   * Single logout: mencabut SELURUH sesi milik user (LMS + aplikasi
   * ekosistem seperti AI Tools). Tanpa ini, logout di LMS membiarkan sesi
   * AI Tools tetap hidup hingga refresh token-nya kadaluarsa.
   */
  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    const session = await this.sessionsModel
      .findOne({ tokenHash: sha256Hex(rawToken) })
      .exec();
    if (!session) return;
    await this.sessionsModel.deleteMany({ userId: session.userId }).exec();
  }

  /**
   * Membuat token SSO sekali-pakai (berlaku 60 detik) untuk memindahkan
   * sesi user ke aplikasi ekosistem di domain lain (mis. AI Tools).
   */
  async createSsoToken(
    userId: string,
    appId = 'ai-tools',
    userAgent = '',
  ): Promise<{ token: string; expiresAt: Date; appId: string }> {
    const token = randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + SSO_TOKEN_TTL_MS);
    await this.ssoTokenModel.create({
      tokenHash: sha256Hex(token),
      userId,
      appId,
      expiresAt,
      userAgent,
    } satisfies Partial<SsoToken>);
    return { token, expiresAt, appId };
  }

  /** Menukar token SSO menjadi pasangan token normal (sama seperti login). */
  async exchangeSsoToken(
    rawToken: string,
    userAgent = '',
  ): Promise<AuthTokensResult & { appId: string }> {
    const claimed = await this.ssoTokenModel
      .findOneAndUpdate(
        { tokenHash: sha256Hex(rawToken), usedAt: { $eq: null } },
        { $set: { usedAt: new Date() } },
        { new: true },
      )
      .exec();
    if (!claimed)
      throw new UnauthorizedException(
        'Token SSO tidak valid atau sudah dipakai',
      );
    if (claimed.expiresAt.getTime() <= Date.now())
      throw new UnauthorizedException(
        'Token SSO kadaluarsa, silakan masuk ulang dari LMS',
      );
    const user = await this.usersService.findById(claimed.userId);
    if (!user) throw new UnauthorizedException('Sesi tidak valid');
    if (!user.isActive) throw new ForbiddenException('Akun dinonaktifkan');
    return {
      ...(await this.issueTokens(user, userAgent)),
      appId: claimed.appId,
    };
  }

  private async issueTokens(
    user:
      | ReadDocument<UserDocument>
      | Awaited<ReturnType<UsersService['createUser']>>,
    userAgent: string,
    idleExpiresAt = Date.now() + 86_400_000,
  ): Promise<AuthTokensResult> {
    const payload = {
      sub: String(user._id),
      email: user.email,
      role: user.role,
      idleExpiresAt: Math.floor(idleExpiresAt / 1000),
    };
    const refreshToken = randomBytes(32).toString('hex');
    const accessTtl = parseDurationMs(process.env.JWT_ACCESS_TTL ?? '15m');
    const expiresAt = new Date(idleExpiresAt);
    const accessExpiresIn = Math.max(
      1,
      Math.min(
        Math.floor(accessTtl / 1000),
        Math.floor((idleExpiresAt - Date.now()) / 1000),
      ),
    );
    const accessToken = await this.jwtService.signAsync(payload, {
      expiresIn: accessExpiresIn,
    });
    await this.sessionsModel.create({
      userId: String(user._id),
      tokenHash: sha256Hex(refreshToken),
      expiresAt,
      userAgent,
    } satisfies Partial<RefreshSession>);
    return {
      user: toSafeUser(user),
      tokens: {
        accessToken,
        refreshToken,
        accessExpiresIn,
        refreshExpiresAt: expiresAt,
      },
    };
  }
}
