import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../common/services/redis.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CreateCategoryDto, UpdateCategoryDto } from './categories.dto';

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private toSlug(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  }

  async listPublicTree() {
    const cacheKey = 'categories:public';
    const cached = await this.redis.get(cacheKey);
    if (cached) return JSON.parse(cached);

    const categories = await this.prisma.category.findMany({
      where: { deletedAt: null, isActive: true, parentId: null },
      include: {
        children: {
          where: { deletedAt: null, isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          include: { _count: { select: { products: { where: { isPublished: true, deletedAt: null } } } } },
        },
        _count: { select: { products: { where: { isPublished: true, deletedAt: null } } } },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });

    await this.redis.set(cacheKey, JSON.stringify(categories), 180);
    return categories;
  }

  async getBySlug(slug: string) {
    const category = await this.prisma.category.findFirst({
      where: { slug, deletedAt: null, isActive: true },
      include: {
        parent: true,
        children: { where: { deletedAt: null, isActive: true } },
      },
    });
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  async listAdmin() {
    return this.prisma.category.findMany({
      where: { deletedAt: null },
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

    await this.redis.del('categories:public');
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
    const existing = await this.prisma.category.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundException('Category not found');

    const updated = await this.prisma.category.update({
      where: { id },
      data: dto,
    });

    await this.redis.del('categories:public');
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
    const existing = await this.prisma.category.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundException('Category not found');

    await this.prisma.category.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });

    await this.redis.del('categories:public');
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
