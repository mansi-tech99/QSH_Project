import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { notDeletedCategory, notDeletedProduct } from '../../common/utils/mongo-null-filters';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CreateCategoryDto, UpdateCategoryDto } from './categories.dto';

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private toSlug(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  }

  async listPublicTree() {
    return this.prisma.category.findMany({
      where: {
        AND: [
          notDeletedCategory,
          { OR: [{ parentId: null }, { parentId: { isSet: false } }] },
        ],
        isActive: true,
      },
      include: {
        children: {
          where: { AND: [notDeletedCategory], isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          include: {
            _count: {
              select: {
                products: { where: { AND: [notDeletedProduct], isPublished: true } },
              },
            },
          },
        },
        _count: {
          select: {
            products: { where: { AND: [notDeletedProduct], isPublished: true } },
          },
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async getBySlug(slug: string) {
    const category = await this.prisma.category.findFirst({
      where: { slug, AND: [notDeletedCategory], isActive: true },
      include: {
        parent: true,
        children: { where: { AND: [notDeletedCategory], isActive: true } },
      },
    });
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  async listAdmin() {
    return this.prisma.category.findMany({
      where: { AND: [notDeletedCategory] },
      include: {
        parent: { select: { id: true, name: true } },
        _count: { select: { products: true, children: true } },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async create(dto: CreateCategoryDto, actorAdminId: string, actorEmail: string) {
    const slug = dto.slug ? this.toSlug(dto.slug) : this.toSlug(dto.name);
    const existing = await this.prisma.category.findUnique({ where: { slug } });
    if (existing) throw new ConflictException('Category slug already exists');

    const category = await this.prisma.category.create({
      data: {
        name: dto.name,
        slug,
        description: dto.description,
        imageUrl: dto.imageUrl,
        parentId: dto.parentId || null,
        isActive: dto.isActive ?? true,
        sortOrder: dto.sortOrder ?? 0,
      },
    });

    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: 'CATEGORY_CREATED',
      targetType: 'Category',
      targetId: category.id,
      metadata: { name: category.name, slug: category.slug },
    });
    return category;
  }

  async update(id: string, dto: UpdateCategoryDto, actorAdminId: string, actorEmail: string) {
    const existing = await this.prisma.category.findFirst({ where: { id, AND: [notDeletedCategory] } });
    if (!existing) throw new NotFoundException('Category not found');

    const updated = await this.prisma.category.update({
      where: { id },
      data: dto,
    });

    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: 'CATEGORY_UPDATED',
      targetType: 'Category',
      targetId: id,
      metadata: dto as unknown as Record<string, unknown>,
    });
    return updated;
  }

  async remove(id: string, actorAdminId: string, actorEmail: string) {
    const existing = await this.prisma.category.findFirst({ where: { id, AND: [notDeletedCategory] } });
    if (!existing) throw new NotFoundException('Category not found');

    await this.prisma.category.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });

    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: 'CATEGORY_DELETED',
      targetType: 'Category',
      targetId: id,
    });
    return { message: 'Category removed' };
  }
}
