import { z } from 'zod';

export const indianMobileRegex = /^(\+91)?[6-9]\d{9}$/;

export function normalizeIndianMobile(mobile: string): string {
  const digits = mobile.replace(/\s+/g, '');
  if (digits.startsWith('+91')) return digits;
  if (digits.length === 10) return `+91${digits}`;
  return digits;
}

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  mobile: z
    .string()
    .trim()
    .regex(indianMobileRegex, 'Enter a valid 10-digit Indian mobile number'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72)
    .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
    .regex(/[a-z]/, 'Password must include at least one lowercase letter')
    .regex(/[0-9]/, 'Password must include at least one number')
    .regex(/[^A-Za-z0-9]/, 'Password must include at least one special character'),
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Email or mobile number is required'),
  password: z.string().min(1, 'Password is required'),
});

export const sendOtpSchema = z.object({
  identifier: z.string().trim().min(5, 'Mobile number or email is required'),
  purpose: z.enum([
    'MOBILE_VERIFICATION',
    'EMAIL_VERIFICATION',
    'PASSWORD_RESET',
    'ADMIN_MFA',
    'LOGIN',
  ]),
});

export const verifyOtpSchema = z.object({
  identifier: z.string().trim().min(5),
  code: z.string().trim().length(6, 'OTP must be 6 digits'),
  purpose: z.enum([
    'MOBILE_VERIFICATION',
    'EMAIL_VERIFICATION',
    'PASSWORD_RESET',
    'ADMIN_MFA',
    'LOGIN',
  ]),
});

export const forgotPasswordSchema = z.object({
  identifier: z.string().trim().min(3, 'Registered email or mobile number is required'),
});

export const resetPasswordSchema = z.object({
  identifier: z.string().trim().min(3),
  code: z.string().trim().length(6, 'Reset OTP must be 6 digits'),
  newPassword: registerSchema.shape.password,
});

export const adminLoginSchema = z.object({
  email: z.string().trim().email('Valid admin email required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
  mfaCode: z.string().trim().length(6).optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type AdminLoginInput = z.infer<typeof adminLoginSchema>;
