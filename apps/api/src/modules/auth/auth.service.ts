import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { OtpPurpose, User, UserType } from '@prisma/client';
import { normalizeIndianMobile } from '@qsh/shared';
import { CryptoService } from '../../common/services/crypto.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import {
  AdminLoginDto,
  ForgotPasswordDto,
  GoogleAuthDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  SendOtpDto,
  VerifyAdminMfaDto,
  VerifyOtpDto,
} from './auth.dto';

export interface SessionMeta {
  ipAddress?: string;
  userAgent?: string;
  deviceName?: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private getAccessSecret(): string {
    return (
      this.config.get<string>('JWT_ACCESS_SECRET') ||
      'dev-access-secret-change-in-production-min-32-chars'
    );
  }

  private getRefreshSecret(): string {
    return (
      this.config.get<string>('JWT_REFRESH_SECRET') ||
      'dev-refresh-secret-change-in-production-min-32-chars'
    );
  }

  private sanitizeUser(user: User, extra?: Record<string, unknown>) {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      mobile: user.mobile,
      userType: user.userType,
      status: user.status,
      emailVerifiedAt: user.emailVerifiedAt,
      mobileVerifiedAt: user.mobileVerifiedAt,
      ...extra,
    };
  }

  private async createOtpRecord(identifier: string, purpose: OtpPurpose) {
    const code = this.crypto.generateNumericOtp(6);
    const codeHash = this.crypto.sha256(`${identifier}:${purpose}:${code}`);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // Invalidate previous unused OTPs for same identifier & purpose
    await this.prisma.otpVerification.updateMany({
      where: { identifier, purpose, consumedAt: null },
      data: { consumedAt: new Date() },
    });

    await this.prisma.otpVerification.create({
      data: { identifier, purpose, codeHash, expiresAt },
    });

    const smsConfigured = Boolean(this.config.get<string>('SMS_API_KEY'));
    const smtpConfigured = Boolean(this.config.get<string>('SMTP_HOST'));

    if (!smsConfigured && !smtpConfigured) {
      this.logger.warn(`[SANDBOX OTP] ${purpose} for ${identifier}: ${code}`);
    }

    return {
      mode: smsConfigured || smtpConfigured ? ('live' as const) : ('sandbox' as const),
      expiresAt,
      // Only exposed in non-production sandbox mode so local QA can test OTP flows without paid SMS gateway
      ...(process.env.NODE_ENV !== 'production' && !smsConfigured ? { sandboxOtp: code } : {}),
    };
  }

  private async verifyOtpCode(identifier: string, purpose: OtpPurpose, code: string) {
    const record = await this.prisma.otpVerification.findFirst({
      where: { identifier, purpose, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });

    if (!record) {
      throw new BadRequestException('No active OTP found. Please request a new code.');
    }
    if (record.expiresAt < new Date()) {
      throw new BadRequestException('OTP has expired. Please request a new code.');
    }
    if (record.attempts >= 5) {
      throw new BadRequestException('Too many invalid OTP attempts. Request a new code.');
    }

    const expectedHash = this.crypto.sha256(`${identifier}:${purpose}:${code}`);
    if (expectedHash !== record.codeHash) {
      await this.prisma.otpVerification.update({
        where: { id: record.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('Invalid verification code');
    }

    await this.prisma.otpVerification.update({
      where: { id: record.id },
      data: { consumedAt: new Date() },
    });
  }

  private async issueSessionTokens(
    user: User,
    meta: SessionMeta,
    mfaVerified = true,
  ) {
    const rawRefreshToken = this.crypto.generateRandomToken(48);
    const refreshTokenHash = this.crypto.sha256(rawRefreshToken);
    const refreshExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const session = await this.prisma.authSession.create({
      data: {
        userId: user.id,
        refreshTokenHash,
        deviceName: meta.deviceName ?? 'Web Browser',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent?.slice(0, 480),
        mfaVerified,
        expiresAt: refreshExpiresAt,
      },
    });

    const accessToken = await this.jwt.signAsync(
      {
        sub: user.id,
        email: user.email,
        userType: user.userType,
        sessionId: session.id,
        mfaVerified,
      },
      {
        secret: this.getAccessSecret(),
        expiresIn: '15m',
      },
    );

    const signedRefreshToken = await this.jwt.signAsync(
      {
        sub: user.id,
        sessionId: session.id,
        token: rawRefreshToken,
      },
      {
        secret: this.getRefreshSecret(),
        expiresIn: '7d',
      },
    );

    const csrfToken = this.crypto.generateRandomToken(24);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    return {
      accessToken,
      refreshToken: signedRefreshToken,
      csrfToken,
      sessionId: session.id,
      expiresAt: refreshExpiresAt,
    };
  }

  async registerCustomer(dto: RegisterDto, meta: SessionMeta) {
    const email = dto.email.trim().toLowerCase();
    const mobile = normalizeIndianMobile(dto.mobile);

    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email }, { mobile }] },
    });
    if (existing) {
      throw new ConflictException(
        existing.email === email
          ? 'An account with this email already exists'
          : 'An account with this mobile number already exists',
      );
    }

    const passwordHash = await this.crypto.hashPassword(dto.password);

    const user = await this.prisma.user.create({
      data: {
        fullName: dto.fullName.trim(),
        email,
        mobile,
        passwordHash,
        userType: UserType.CUSTOMER,
        customerProfile: { create: {} },
      },
    });

    const otpMeta = await this.createOtpRecord(mobile, OtpPurpose.MOBILE_VERIFICATION);
    const tokens = await this.issueSessionTokens(user, meta, true);

    return {
      user: this.sanitizeUser(user),
      otpDelivery: otpMeta,
      tokens,
    };
  }

  async loginCustomer(dto: LoginDto, meta: SessionMeta) {
    const raw = dto.identifier.trim();
    const isEmail = raw.includes('@');
    const identifier = isEmail ? raw.toLowerCase() : normalizeIndianMobile(raw);

    const user = await this.prisma.user.findFirst({
      where: {
        deletedAt: null,
        ...(isEmail ? { email: identifier } : { mobile: identifier }),
      },
    });

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Invalid email/mobile or password');
    }

    if (user.status === 'BLOCKED' || user.status === 'INACTIVE') {
      throw new ForbiddenException('Your account has been suspended. Please contact support.');
    }

    const valid = await this.crypto.verifyPassword(user.passwordHash, dto.password);
    if (!valid) {
      throw new UnauthorizedException('Invalid email/mobile or password');
    }

    const tokens = await this.issueSessionTokens(
      user,
      { ...meta, deviceName: dto.deviceName },
      true,
    );

    return {
      user: this.sanitizeUser(user),
      tokens,
    };
  }

  async sendOtp(dto: SendOtpDto) {
    const raw = dto.identifier.trim();
    const identifier = raw.includes('@') ? raw.toLowerCase() : normalizeIndianMobile(raw);
    const delivery = await this.createOtpRecord(identifier, dto.purpose);
    return {
      identifier,
      purpose: dto.purpose,
      ...delivery,
      message: 'Verification code dispatched',
    };
  }

  async verifyOtp(dto: VerifyOtpDto) {
    const raw = dto.identifier.trim();
    const identifier = raw.includes('@') ? raw.toLowerCase() : normalizeIndianMobile(raw);

    await this.verifyOtpCode(identifier, dto.purpose, dto.code);

    if (dto.purpose === OtpPurpose.MOBILE_VERIFICATION) {
      const user = await this.prisma.user.findFirst({ where: { mobile: identifier } });
      if (user) {
        await this.prisma.user.update({
          where: { id: user.id },
          data: { mobileVerifiedAt: new Date() },
        });
      }
    }

    return { verified: true, identifier, purpose: dto.purpose };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const raw = dto.identifier.trim();
    const isEmail = raw.includes('@');
    const identifier = isEmail ? raw.toLowerCase() : normalizeIndianMobile(raw);

    const user = await this.prisma.user.findFirst({
      where: {
        deletedAt: null,
        ...(isEmail ? { email: identifier } : { mobile: identifier }),
      },
    });

    // Always return consistent response to prevent account enumeration
    if (!user) {
      return {
        sent: true,
        message: 'If an account matches this identifier, a reset code has been sent.',
      };
    }

    const delivery = await this.createOtpRecord(identifier, OtpPurpose.PASSWORD_RESET);
    return {
      sent: true,
      message: 'If an account matches this identifier, a reset code has been sent.',
      ...delivery,
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const raw = dto.identifier.trim();
    const isEmail = raw.includes('@');
    const identifier = isEmail ? raw.toLowerCase() : normalizeIndianMobile(raw);

    await this.verifyOtpCode(identifier, OtpPurpose.PASSWORD_RESET, dto.code);

    const user = await this.prisma.user.findFirst({
      where: {
        deletedAt: null,
        ...(isEmail ? { email: identifier } : { mobile: identifier }),
      },
    });

    if (!user) throw new BadRequestException('Account not found');

    const newHash = await this.crypto.hashPassword(dto.newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: newHash },
      }),
      // Revoke all active sessions after password reset
      this.prisma.authSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return { message: 'Password reset successful. Please sign in with your new password.' };
  }

  async googleLogin(dto: GoogleAuthDto, meta: SessionMeta) {
    const googleClientId = this.config.get<string>('GOOGLE_CLIENT_ID');
    if (!googleClientId) {
      throw new BadRequestException(
        'Google Sign-In requires GOOGLE_CLIENT_ID to be configured on the server.',
      );
    }

    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(dto.idToken)}`,
    );
    if (!res.ok) {
      throw new UnauthorizedException('Invalid Google ID token');
    }
    const payload = (await res.json()) as {
      aud?: string;
      sub?: string;
      email?: string;
      name?: string;
      email_verified?: string;
    };

    if (payload.aud !== googleClientId || !payload.email || !payload.sub) {
      throw new UnauthorizedException('Google token audience mismatch');
    }

    let user = await this.prisma.user.findFirst({
      where: { OR: [{ googleId: payload.sub }, { email: payload.email.toLowerCase() }] },
    });

    if (!user) {
      user = await this.prisma.user.create({
        data: {
          fullName: payload.name || payload.email.split('@')[0],
          email: payload.email.toLowerCase(),
          googleId: payload.sub,
          userType: UserType.CUSTOMER,
          emailVerifiedAt: payload.email_verified === 'true' ? new Date() : null,
          customerProfile: { create: {} },
        },
      });
    } else if (!user.googleId) {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: { googleId: payload.sub, emailVerifiedAt: user.emailVerifiedAt ?? new Date() },
      });
    }

    const tokens = await this.issueSessionTokens(user, meta, true);
    return { user: this.sanitizeUser(user), tokens };
  }

  async adminLogin(dto: AdminLoginDto, meta: SessionMeta) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        adminUser: {
          include: {
            role: {
              include: { rolePermissions: { include: { permission: true } } },
            },
          },
        },
      },
    });

    if (!user || user.userType !== UserType.ADMIN || !user.passwordHash || !user.adminUser) {
      throw new UnauthorizedException('Invalid administrator credentials');
    }

    if (user.status !== 'ACTIVE' || !user.adminUser.isActive) {
      throw new ForbiddenException('Administrator account is disabled');
    }

    const valid = await this.crypto.verifyPassword(user.passwordHash, dto.password);
    if (!valid) {
      throw new UnauthorizedException('Invalid administrator credentials');
    }

    const permissions = user.adminUser.role.rolePermissions.map((rp) => rp.permission.key);

    // If MFA is enabled and code provided directly, verify TOTP or OTP
    if (user.adminUser.mfaEnabled) {
      if (dto.mfaCode) {
        const totpOk =
          user.adminUser.mfaSecretEnc &&
          this.crypto.verifyTotp(dto.mfaCode, user.adminUser.mfaSecretEnc);
        if (!totpOk) {
          await this.verifyOtpCode(email, OtpPurpose.ADMIN_MFA, dto.mfaCode);
        }
      } else {
        // Issue short-lived MFA challenge + send fallback 6-digit MFA OTP
        const otpMeta = await this.createOtpRecord(email, OtpPurpose.ADMIN_MFA);
        const mfaChallengeToken = await this.jwt.signAsync(
          { sub: user.id, email, purpose: 'ADMIN_MFA_CHALLENGE' },
          { secret: this.getAccessSecret(), expiresIn: '5m' },
        );
        return {
          mfaRequired: true,
          mfaChallengeToken,
          otpDelivery: otpMeta,
        };
      }
    }

    const tokens = await this.issueSessionTokens(user, meta, true);

    await this.auditLogs.record({
      actorAdminId: user.adminUser.id,
      actorEmail: user.email,
      action: 'ADMIN_LOGIN',
      targetType: 'AdminUser',
      targetId: user.adminUser.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      mfaRequired: false,
      user: this.sanitizeUser(user, {
        adminId: user.adminUser.id,
        role: user.adminUser.role.name,
        roleSlug: user.adminUser.role.slug,
        permissions,
      }),
      tokens,
    };
  }

  async verifyAdminMfa(dto: VerifyAdminMfaDto, meta: SessionMeta) {
    let decoded: { sub: string; email: string; purpose: string };
    try {
      decoded = await this.jwt.verifyAsync(dto.mfaChallengeToken, {
        secret: this.getAccessSecret(),
      });
    } catch {
      throw new UnauthorizedException('MFA challenge expired. Please log in again.');
    }

    if (decoded.purpose !== 'ADMIN_MFA_CHALLENGE') {
      throw new UnauthorizedException('Invalid MFA challenge token');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: decoded.sub },
      include: {
        adminUser: {
          include: {
            role: { include: { rolePermissions: { include: { permission: true } } } },
          },
        },
      },
    });

    if (!user || !user.adminUser || !user.adminUser.isActive) {
      throw new UnauthorizedException('Administrator account not found');
    }

    const totpOk =
      user.adminUser.mfaSecretEnc && this.crypto.verifyTotp(dto.code, user.adminUser.mfaSecretEnc);
    if (!totpOk) {
      await this.verifyOtpCode(user.email, OtpPurpose.ADMIN_MFA, dto.code);
    }

    const tokens = await this.issueSessionTokens(user, meta, true);
    const permissions = user.adminUser.role.rolePermissions.map((rp) => rp.permission.key);

    await this.auditLogs.record({
      actorAdminId: user.adminUser.id,
      actorEmail: user.email,
      action: 'ADMIN_MFA_LOGIN',
      targetType: 'AdminUser',
      targetId: user.adminUser.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      user: this.sanitizeUser(user, {
        adminId: user.adminUser.id,
        role: user.adminUser.role.name,
        roleSlug: user.adminUser.role.slug,
        permissions,
      }),
      tokens,
    };
  }

  async refreshSession(rawSignedRefreshToken: string, meta: SessionMeta) {
    if (!rawSignedRefreshToken) {
      throw new UnauthorizedException('Refresh token is missing');
    }

    let decoded: { sub: string; sessionId: string; token: string };
    try {
      decoded = await this.jwt.verifyAsync(rawSignedRefreshToken, {
        secret: this.getRefreshSecret(),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const existing = await this.prisma.authSession.findUnique({
      where: { id: decoded.sessionId },
      include: { user: true },
    });

    const tokenHash = this.crypto.sha256(decoded.token);
    if (
      !existing ||
      existing.revokedAt ||
      existing.expiresAt < new Date() ||
      existing.refreshTokenHash !== tokenHash
    ) {
      throw new UnauthorizedException('Refresh session is invalid or revoked');
    }

    // Rotate refresh token: revoke old session and issue a fresh one
    await this.prisma.authSession.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    });

    const tokens = await this.issueSessionTokens(existing.user, meta, existing.mfaVerified);
    return {
      user: this.sanitizeUser(existing.user),
      tokens,
    };
  }

  async listActiveSessions(userId: string) {
    return this.prisma.authSession.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: {
        id: true,
        deviceName: true,
        ipAddress: true,
        userAgent: true,
        createdAt: true,
        expiresAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async revokeSession(userId: string, sessionId: string) {
    await this.prisma.authSession.updateMany({
      where: { id: sessionId, userId },
      data: { revokedAt: new Date() },
    });
    return { message: 'Session revoked' };
  }

  async logout(sessionId: string) {
    if (sessionId) {
      await this.prisma.authSession.updateMany({
        where: { id: sessionId },
        data: { revokedAt: new Date() },
      });
    }
    return { message: 'Logged out successfully' };
  }
}
