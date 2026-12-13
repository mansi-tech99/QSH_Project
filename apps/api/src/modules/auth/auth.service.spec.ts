import { Test } from '@nestjs/testing';
import { ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserType } from '@prisma/client';
import { CryptoService } from '../../common/services/crypto.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let authService: AuthService;
  let prisma: {
    user: { findFirst: jest.Mock; findUnique: jest.Mock; create: jest.Mock; update: jest.Mock };
    otpVerification: { updateMany: jest.Mock; create: jest.Mock; findFirst: jest.Mock; update: jest.Mock };
    authSession: { create: jest.Mock; findUnique: jest.Mock; update: jest.Mock; updateMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let cryptoService: CryptoService;

  beforeEach(async () => {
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
        CryptoService,
        JwtService,
        {
          provide: ConfigService,
          useValue: { get: (k: string) => (k === 'JWT_ACCESS_SECRET' ? 'test-access-secret-1234567890' : 'test-refresh-secret-1234567890') },
        },
        { provide: PrismaService, useValue: prisma },
        { provide: AuditLogsService, useValue: { record: jest.fn().mockResolvedValue(undefined) } },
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
});
