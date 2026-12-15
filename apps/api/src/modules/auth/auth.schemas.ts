import { z } from 'zod';
import { USER_ROLES } from '../../shared/index.js';

/** Registrasi publik hanya untuk siswa — akun mentor dibuat oleh admin. */
export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(80),
  email: z.email().max(160),
  password: z.string().min(8, 'Password minimal 8 karakter').max(72),
  role: z.literal('student').default('student'),
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Kode OTP harus 6 digit')
    .optional(),
});

export const sendOtpSchema = z.object({
  email: z.string().email('Format email tidak valid').max(160),
  name: z.string().trim().min(2).max(80).optional(),
});

export const adminCreateUserSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(80),
  email: z.email().max(160),
  password: z.string().min(8, 'Password minimal 8 karakter').max(72),
  role: z.enum(['student', 'mentor']).default('mentor'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().max(72).optional(),
  newPassword: z.string().min(8, 'Password baru minimal 8 karakter').max(72),
});

export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

export const emailChallengeSchema = z.object({
  challengeId: z.string().regex(/^[a-f0-9]{64}$/),
});

export const verifyEmailSchema = emailChallengeSchema.extend({
  code: z.string().regex(/^\d{6}$/, 'Kode harus berisi 6 angka'),
});

export const verifyResetCodeSchema = verifyEmailSchema.extend({
  email: z.email().max(160),
});

export const resetPasswordSchema = verifyResetCodeSchema.extend({
  newPassword: z.string().min(8, 'Kata sandi minimal 8 karakter').max(72),
});

export const googleLoginSchema = z.object({
  credential: z.string().min(1).max(10000),
  // 'register': tombol Google di halaman pendaftaran — buat akun baru bila
  // email Google belum terdaftar. 'login' (default) hanya masuk/link akun ada.
  mode: z.enum(['login', 'register']).default('login'),
});

export const updateMeSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    bio: z.string().trim().max(400).optional(),
    avatarUrl: z
      .union([
        z.literal(''),
        // Key media S3 (frontend mengirim `avatar/<uuid>.<ext>` dari presigned
        // upload) — di-resolve jadi URL presigned saat dibutuhkan.
        z
          .string()
          .regex(
            /^[a-z][a-z0-9-]*\/[A-Za-z0-9._/-]+$/,
            'Key media tidak valid',
          ),
        z.url('URL avatar tidak valid').startsWith('https://'),
        z.string().startsWith('http://'),
      ])
      .optional(),
  })
  .refine((v) => Object.keys(v).length > 0, {
    message: 'Minimal satu field diisi',
  });

export const adminUpdateUserSchema = z
  .object({
    role: z.enum(USER_ROLES).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => v.role !== undefined || v.isActive !== undefined, {
    message: 'Minimal satu field diisi',
  });

export const listUsersQuerySchema = z.object({
  role: z.enum(USER_ROLES).optional(),
  q: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const objectIdsSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'ID tidak valid');

export type RegisterInput = z.infer<typeof registerSchema>;
export type SendOtpInput = z.infer<typeof sendOtpSchema>;
export type AdminCreateUserInput = z.infer<typeof adminCreateUserSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateMeInput = z.infer<typeof updateMeSchema>;
export type AdminUpdateUserInput = z.infer<typeof adminUpdateUserSchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
