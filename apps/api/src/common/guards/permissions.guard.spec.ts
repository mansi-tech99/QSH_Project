import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS } from '@qsh/shared';
import { PermissionsGuard } from './permissions.guard';

describe('PermissionsGuard', () => {
  const createContext = (user: unknown) =>
    ({
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    }) as unknown as ExecutionContext;

  it('denies customer accessing admin-permissioned route', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockImplementation((key: string) =>
        key === 'requiredPermissions' ? [PERMISSIONS.PRODUCTS_WRITE] : false,
      ),
    } as unknown as Reflector;

    const guard = new PermissionsGuard(reflector);
    expect(() =>
      guard.canActivate(
        createContext({ userId: 'u1', userType: 'CUSTOMER', email: 'c@test.com', sessionId: 's1' }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('denies admin lacking required permission', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockImplementation((key: string) =>
        key === 'requiredPermissions' ? [PERMISSIONS.ADMIN_USERS_MANAGE] : false,
      ),
    } as unknown as Reflector;

    const guard = new PermissionsGuard(reflector);
    expect(() =>
      guard.canActivate(
        createContext({
          userId: 'u2',
          adminId: 'a1',
          userType: 'ADMIN',
          mfaVerified: true,
          permissions: [PERMISSIONS.PRODUCTS_READ],
        }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('allows MFA-verified admin with matching permission', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockImplementation((key: string) =>
        key === 'requiredPermissions' ? [PERMISSIONS.PRODUCTS_WRITE] : false,
      ),
    } as unknown as Reflector;

    const guard = new PermissionsGuard(reflector);
    expect(
      guard.canActivate(
        createContext({
          userId: 'u2',
          adminId: 'a1',
          userType: 'ADMIN',
          mfaVerified: true,
          permissions: [PERMISSIONS.PRODUCTS_WRITE],
        }),
      ),
    ).toBe(true);
  });
});
