import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../prisma/prisma.service';

interface JwtPayload {
  sub: string;
  email: string;
  userType: 'CUSTOMER' | 'ADMIN';
  sessionId: string;
  mfaVerified?: boolean;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (req: Request) => req?.cookies?.qsh_access_token || null,
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      ignoreExpiration: false,
      secretOrKey: config.get<string>('JWT_ACCESS_SECRET') || 'dev-access-secret-change-in-production-min-32-chars',
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    const session = await this.prisma.authSession.findUnique({
      where: { id: payload.sessionId },
    });
    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new UnauthorizedException('Session expired or revoked');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        adminUser: {
          include: {
            role: {
              include: {
                rolePermissions: { include: { permission: true } },
              },
            },
          },
        },
      },
    });

    if (!user || user.deletedAt || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Account is inactive or blocked');
    }

    if (user.userType === 'ADMIN') {
      if (!user.adminUser || !user.adminUser.isActive) {
        throw new UnauthorizedException('Admin account disabled');
      }
      return {
        userId: user.id,
        email: user.email,
        userType: 'ADMIN',
        sessionId: session.id,
        adminId: user.adminUser.id,
        roleSlug: user.adminUser.role.slug,
        permissions: user.adminUser.role.rolePermissions.map((rp) => rp.permission.key),
        mfaVerified: session.mfaVerified,
      };
    }

    return {
      userId: user.id,
      email: user.email,
      userType: 'CUSTOMER',
      sessionId: session.id,
    };
  }
}
