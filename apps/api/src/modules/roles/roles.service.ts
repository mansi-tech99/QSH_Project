import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async listRoles() {
    return this.prisma.role.findMany({
      include: {
        rolePermissions: { include: { permission: true } },
        _count: { select: { adminUsers: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async listPermissions() {
    return this.prisma.permission.findMany({
      orderBy: [{ module: 'asc' }, { key: 'asc' }],
    });
  }

  async createRole(
    dto: { name: string; description?: string; permissionKeys: string[] },
    actorAdminId: string,
    actorEmail: string,
  ) {
    const slug = dto.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    const existing = await this.prisma.role.findFirst({
      where: { OR: [{ name: dto.name }, { slug }] },
    });
    if (existing) throw new ConflictException('Role with this name already exists');

    const perms = await this.prisma.permission.findMany({
      where: { key: { in: dto.permissionKeys } },
    });

    const role = await this.prisma.role.create({
      data: {
        name: dto.name,
        slug,
        description: dto.description,
        rolePermissions: {
          create: perms.map((p) => ({ permissionId: p.id })),
        },
      },
      include: { rolePermissions: { include: { permission: true } } },
    });

    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: 'ROLE_CREATED',
      targetType: 'Role',
      targetId: role.id,
      metadata: { name: role.name, permissionKeys: dto.permissionKeys },
    });

    return role;
  }

  async updateRolePermissions(
    roleId: string,
    permissionKeys: string[],
    actorAdminId: string,
    actorEmail: string,
  ) {
    const role = await this.prisma.role.findUnique({ where: { id: roleId } });
    if (!role) throw new NotFoundException('Role not found');
    if (role.slug === 'super-admin') {
      throw new BadRequestException('Super Admin permissions cannot be restricted');
    }

    const perms = await this.prisma.permission.findMany({
      where: { key: { in: permissionKeys } },
    });

    await this.prisma.$transaction([
      this.prisma.rolePermission.deleteMany({ where: { roleId } }),
      this.prisma.rolePermission.createMany({
        data: perms.map((p) => ({ roleId, permissionId: p.id })),
      }),
    ]);

    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: 'ROLE_PERMISSIONS_UPDATED',
      targetType: 'Role',
      targetId: roleId,
      metadata: { permissionKeys },
    });

    return this.prisma.role.findUnique({
      where: { id: roleId },
      include: { rolePermissions: { include: { permission: true } } },
    });
  }
}
