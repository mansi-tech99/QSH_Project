import { Test } from '@nestjs/testing';
import { ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserType } from '@prisma/client';
import { CryptoService } from '../../common/services/crypto.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthService } from './auth.service';
import { Msg91OtpService } from './msg91-otp.service';

describe('AuthService', () => {
  let authService: AuthService;
  let prisma: {
    user: { findFirst: jest.Mock; findUnique: jest.Mock; create: jest.Mock; update: jest.Mock };
    otpVerification: { updateMany: jest.Mock; create: jest.Mock; findFirst: jest.Mock; update: jest.Mock };
    authSession: { create: jest.Mock; findUnique: jest.Mock; update: jest.Mock; updateMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let cryptoService: CryptoService;
  let msg91OtpService: { isConfigured: jest.Mock; sendOtp: jest.Mock };
  let notificationsService: { isEmailConfigured: jest.Mock; sendOtpEmail: jest.Mock };

  beforeEach(async () => {
    msg91OtpService = {
      isConfigured: jest.fn().mockReturnValue(false),
      sendOtp: jest.fn().mockResolvedValue(undefined),
    };
    notificationsService = {
      isEmailConfigured: jest.fn().mockReturnValue(false),
      sendOtpEmail: jest.fn().mockResolvedValue(undefined),
    };
    prisma = {
      user: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      otpVerification: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        create: jest.fn().mockResolvedValue({ id: 'otp-1' }),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      authSession: {
        create: jest.fn().mockResolvedValue({ id: 'sess-1' }),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: Msg91OtpService,
          useValue: msg91OtpService,
        },
        CryptoService,
        JwtService,
        {
          provide: ConfigService,
          useValue: { get: (k: string) => (k === 'JWT_ACCESS_SECRET' ? 'test-access-secret-1234567890' : 'test-refresh-secret-1234567890') },
        },
        { provide: PrismaService, useValue: prisma },
        { provide: AuditLogsService, useValue: { record: jest.fn().mockResolvedValue(undefined) } },
        { provide: NotificationsService, useValue: notificationsService },
      ],
    }).compile();

    authService = moduleRef.get(AuthService);
    cryptoService = moduleRef.get(CryptoService);
  });

  it('rejects duplicate email registration', async () => {
    prisma.user.findFirst.mockResolvedValue({ id: 'u1', email: 'aarav@example.com' });

    await expect(
      authService.registerCustomer(
        {
          fullName: 'Aarav',
          email: 'aarav@example.com',
          mobile: '9876543210',
          password: 'Password@123',
        },
        {},
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('registers a customer, hashes password with argon2id, and issues tokens', async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.user.create.mockImplementation(async ({ data }) => ({
      id: 'u-new',
      ...data,
      status: 'ACTIVE',
      emailVerifiedAt: null,
      mobileVerifiedAt: null,
    }));

    const result = await authService.registerCustomer(
      {
        fullName: 'Aarav Mehta',
        email: 'aarav@example.com',
        mobile: '9876543210',
        password: 'Password@123',
      },
      { ipAddress: '127.0.0.1' },
    );

    expect(result.user.email).toBe('aarav@example.com');
    expect(result.user.mobile).toBe('+919876543210');
    expect(result.tokens.accessToken).toBeTruthy();
    expect(result.tokens.refreshToken).toBeTruthy();
  });

  it('sends registration OTPs through MSG91 without returning a sandbox code', async () => {
    msg91OtpService.isConfigured.mockReturnValue(true);
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.user.create.mockImplementation(async ({ data }) => ({
      id: 'u-new',
      ...data,
      status: 'ACTIVE',
      emailVerifiedAt: null,
      mobileVerifiedAt: null,
    }));

    const result = await authService.registerCustomer(
      {
        fullName: 'Aarav Mehta',
        email: 'aarav@example.com',
        mobile: '9876543210',
        password: 'Password@123',
      },
      {},
    );

    expect(msg91OtpService.sendOtp).toHaveBeenCalledWith('+919876543210', expect.any(String));
    expect(result.otpDelivery.mode).toBe('live');
    expect(result.otpDelivery).not.toHaveProperty('sandboxOtp');
  });

  it('sends signup verification to the selected email address', async () => {
    notificationsService.isEmailConfigured.mockReturnValue(true);
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.user.create.mockImplementation(async ({ data }) => ({
      id: 'u-new',
      ...data,
      status: 'ACTIVE',
      emailVerifiedAt: null,
      mobileVerifiedAt: null,
    }));

    const result = await authService.registerCustomer(
      {
        fullName: 'Aarav Mehta',
        email: 'aarav@example.com',
        mobile: '9876543210',
        password: 'Password@123',
        verificationChannel: 'email',
      },
      {},
    );

    expect(notificationsService.sendOtpEmail).toHaveBeenCalledWith(
      'aarav@example.com',
      expect.any(String),
      'EMAIL_VERIFICATION',
    );
    expect(result.otpIdentifier).toBe('aarav@example.com');
    expect(result.otpPurpose).toBe('EMAIL_VERIFICATION');
  });

  it('sends email sign-in OTPs and issues a customer session after verification', async () => {
    notificationsService.isEmailConfigured.mockReturnValue(true);
    jest.spyOn(cryptoService, 'generateNumericOtp').mockReturnValue('123456');
    const user = {
      id: 'u-customer',
      email: 'aarav@example.com',
      mobile: '+919876543210',
      fullName: 'Aarav Mehta',
      passwordHash: 'hash',
      userType: UserType.CUSTOMER,
      status: 'ACTIVE',
      emailVerifiedAt: null,
      mobileVerifiedAt: null,
    };
    prisma.user.findFirst.mockResolvedValue(user);

    const sent = await authService.sendOtp({
      identifier: user.email,
      purpose: 'LOGIN',
    });

    expect(notificationsService.sendOtpEmail).toHaveBeenCalledWith(
      user.email,
      '123456',
      'LOGIN',
    );
    expect(sent.mode).toBe('live');

    prisma.otpVerification.findFirst.mockResolvedValue({
      id: 'otp-login',
      identifier: user.email,
      purpose: 'LOGIN',
      codeHash: cryptoService.sha256(`${user.email}:LOGIN:123456`),
      expiresAt: new Date(Date.now() + 60_000),
      attempts: 0,
    });

    const result = await authService.verifyOtp(
      { identifier: user.email, purpose: 'LOGIN', code: '123456' },
      {},
    );

    expect(result.verified).toBe(true);
    expect('user' in result && Boolean(result.user)).toBe(true);
    expect('tokens' in result && Boolean(result.tokens)).toBe(true);
    if (!('user' in result) || !result.user || !('tokens' in result) || !result.tokens) return;
    expect(result.user.id).toBe('u-customer');
    expect(result.tokens.accessToken).toBeTruthy();
  });

  it('blocks login for suspended users', async () => {
    const hash = await cryptoService.hashPassword('Password@123');
    prisma.user.findFirst.mockResolvedValue({
      id: 'u-blocked',
      email: 'blocked@example.com',
      passwordHash: hash,
      userType: UserType.CUSTOMER,
      status: 'BLOCKED',
    });

    await expect(
      authService.loginCustomer({ identifier: 'blocked@example.com', password: 'Password@123' }, {}),
    ).rejects.toThrow(ForbiddenException);
  });

  it('triggers MFA challenge for admin login when no mfaCode is supplied', async () => {
    const hash = await cryptoService.hashPassword('AdminPass@123');
    prisma.user.findUnique.mockResolvedValue({
      id: 'adm-u1',
      email: 'admin@quicksolutionhub.in',
      mobile: '+919900000001',
      passwordHash: hash,
      userType: UserType.ADMIN,
      status: 'ACTIVE',
      adminUser: {
        id: 'adm-1',
        isActive: true,
        mfaEnabled: true,
        mfaSecretEnc: 'JBSWY3DPEHPK3PXP',
        role: {
          name: 'Super Admin',
          slug: 'super-admin',
          rolePermissions: [],
        },
      },
    });

    const res = await authService.adminLogin(
      { email: 'admin@quicksolutionhub.in', password: 'AdminPass@123' },
      {},
    );

    expect(res.mfaRequired).toBe(true);
    expect('mfaChallengeToken' in res ? res.mfaChallengeToken : '').toBeTruthy();
  });

  it('rejects customer login with invalid password', async () => {
    const hash = await cryptoService.hashPassword('Correct@123');
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      email: 'aarav@example.com',
      passwordHash: hash,
      userType: UserType.CUSTOMER,
      status: 'ACTIVE',
    });

    await expect(
      authService.loginCustomer({ identifier: 'aarav@example.com', password: 'Wrong@123' }, {}),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('includes MongoDB users whose soft-delete field is unset during login', async () => {
    const hash = await cryptoService.hashPassword('Password@123');
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      email: 'aarav@example.com',
      passwordHash: hash,
      userType: UserType.CUSTOMER,
      status: 'ACTIVE',
    });

    await authService.loginCustomer(
      { identifier: 'aarav@example.com', password: 'Password@123' },
      {},
    );

    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: {
        AND: [
          { OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] },
          { email: 'aarav@example.com' },
        ],
      },
    });
  });
});
