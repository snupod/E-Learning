import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { OAuth2Client, type TokenPayload } from 'google-auth-library';

@Injectable()
export class GoogleIdentityService {
  private readonly client = new OAuth2Client();

  get clientId(): string {
    return process.env.GOOGLE_CLIENT_ID?.trim() ?? '';
  }

  async verify(credential: string, nonce: string): Promise<TokenPayload> {
    if (!this.clientId)
      throw new ServiceUnavailableException('Login Google belum tersedia');
    try {
      const ticket = await this.client.verifyIdToken({
        idToken: credential,
        audience: this.clientId,
      });
      const payload = ticket.getPayload();
      if (
        !payload?.sub ||
        !payload.email ||
        !payload.email_verified ||
        (payload as TokenPayload & { nonce?: string }).nonce !== nonce
      ) {
        throw new Error('Invalid Google identity');
      }
      return payload;
    } catch {
      throw new UnauthorizedException(
        'Login Google tidak valid. Silakan coba lagi.',
      );
    }
  }
}
