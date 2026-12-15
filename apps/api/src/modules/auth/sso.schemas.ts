import { z } from 'zod';

/** Body POST /auth/sso/exchange — menukar token sekali-pakai menjadi sesi. */
export const ssoExchangeSchema = z.object({
  token: z.string().trim().min(16, 'Token SSO tidak valid').max(200),
});

export type SsoExchangeInput = z.infer<typeof ssoExchangeSchema>;
