import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, StockMovementType } from '@prisma/client';
import { calculateDiscountPercent } from '@qsh/shared';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import {
  notDeletedProduct,
  notDeletedVariant,
} from '../../common/utils/mongo-null-filters';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import {
  CreateProductDto,
  ProductImageInputDto,
  ProductQueryDto,
  ProductVariantInputDto,
  UpdateProductDto,
} from './products.dto';

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private toSlug(text: string): string {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  }

  private summarizeProduct<
    T extends {
      inventories?: Array<{ availableQuantity: number }>;
      variants?: Array<{ inventory?: { availableQuantity: number } | null }>;
    },
  >(product: T) {
    const totalStock =
      product.variants && product.variants.length > 0
        ? product.variants.reduce((sum, v) => sum + (v.inventory?.availableQuantity ?? 0), 0)
        : (product.inventories ?? []).reduce((sum, i) => sum + i.availableQuantity, 0);

    return {
      ...product,
      totalStock,
      inStock: totalStock > 0,
    };
  }

  async listPublic(query: ProductQueryDto) {
    const where: Prisma.ProductWhereInput = {
      AND: [notDeletedProduct],
      isPublished: true,
    };

    if (query.q) {
      const q = query.q.trim();
      where.OR = [
        { id: q },
        { sku: { contains: q, mode: 'insensitive' } },
        { name: { contains: q, mode: 'insensitive' } },
        { brand: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        { category: { name: { contains: q, mode: 'insensitive' } } },
        { keywords: { has: q.toLowerCase() } },
      ];
    }

    if (query.categorySlug) {
      where.category = {
        OR: [{ slug: query.categorySlug }, { parent: { slug: query.categorySlug } }],
      };
    }

    if (query.brand) {
      where.brand = { equals: query.brand, mode: 'insensitive' };
    }

    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      where.sellingPrice = {
        ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
        ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
      };
    }

    if (query.minRating !== undefined) {
      where.averageRating = { gte: query.minRating };
    }

    if (query.minDiscount !== undefined) {
      where.discountPercent = { gte: query.minDiscount };
    }

    if (query.featured) where.isFeatured = true;
    if (query.specialOffer) where.isSpecialOffer = true;
    if (query.newArrivals) {
      where.createdAt = { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) };
    }
    if (query.inStock) {
      where.inventories = { some: { availableQuantity: { gt: 0 } } };
    }

    const orderBy: Prisma.ProductOrderByWithRelationInput =
      query.sort === 'price_asc'
        ? { sellingPrice: 'asc' }
        : query.sort === 'price_desc'
          ? { sellingPrice: 'desc' }
          : query.sort === 'popularity'
            ? { salesCount: 'desc' }
            : query.sort === 'rating'
              ? { averageRating: 'desc' }
              : { createdAt: 'desc' };

    const [items, total, brandsAgg] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
          variants: {
            where: { AND: [notDeletedVariant], isActive: true },
            include: { inventory: true },
          },
          inventories: true,
        },
        orderBy,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where: { AND: [notDeletedProduct], isPublished: true },
        select: { brand: true },
        distinct: ['brand'],
        orderBy: { brand: 'asc' },
      }),
    ]);

    return {
      items: items.map((p) => this.summarizeProduct(p)),
      brands: brandsAgg.map((b) => b.brand),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getHomepageSections(userId?: string) {
    const baseInclude = {
      category: { select: { id: true, name: true, slug: true } },
      images: { orderBy: [{ isPrimary: 'desc' as const }, { sortOrder: 'asc' as const }] },
      variants: { where: { AND: [notDeletedVariant], isActive: true }, include: { inventory: true } },
      inventories: true,
    };

    const [featured, bestSelling, latest, specialOffers, discounted] = await Promise.all([
      this.prisma.product.findMany({
        where: { AND: [notDeletedProduct], isPublished: true, isFeatured: true },
        include: baseInclude,
        orderBy: { salesCount: 'desc' },
        take: 8,
      }),
      this.prisma.product.findMany({
        where: { AND: [notDeletedProduct], isPublished: true },
        include: baseInclude,
        orderBy: { salesCount: 'desc' },
        take: 8,
      }),
      this.prisma.product.findMany({
        where: { AND: [notDeletedProduct], isPublished: true },
        include: baseInclude,
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
      this.prisma.product.findMany({
        where: { AND: [notDeletedProduct], isPublished: true, isSpecialOffer: true },
        include: baseInclude,
        orderBy: { discountPercent: 'desc' },
        take: 8,
      }),
      this.prisma.product.findMany({
        where: { AND: [notDeletedProduct], isPublished: true, discountPercent: { gte: 15 } },
        include: baseInclude,
        orderBy: { discountPercent: 'desc' },
        take: 8,
      }),
    ]);

    let recentlyViewed: unknown[] = [];
    let recommended = bestSelling.slice(0, 6);

    if (userId) {
      const views = await this.prisma.recentlyViewed.findMany({
        where: { userId },
        include: { product: { include: baseInclude } },
        orderBy: { viewedAt: 'desc' },
        take: 8,
      });
      recentlyViewed = views
        .filter((v) => v.product && v.product.isPublished && !v.product.deletedAt)
        .map((v) => this.summarizeProduct(v.product));

      const viewedCatIds = views.map((v) => v.product.categoryId);
      const viewedProdIds = views.map((v) => v.productId);
      if (viewedCatIds.length > 0) {
        const personalized = await this.prisma.product.findMany({
          where: {
            AND: [notDeletedProduct],
            isPublished: true,
            categoryId: { in: viewedCatIds },
            id: { notIn: viewedProdIds },
          },
          include: baseInclude,
          orderBy: { averageRating: 'desc' },
          take: 6,
        });
        if (personalized.length > 0) {
          recommended = personalized;
        }
      }
    }

    return {
      featured: featured.map((p) => this.summarizeProduct(p)),
      bestSelling: bestSelling.map((p) => this.summarizeProduct(p)),
      latest: latest.map((p) => this.summarizeProduct(p)),
      specialOffers: specialOffers.map((p) => this.summarizeProduct(p)),
      discounted: discounted.map((p) => this.summarizeProduct(p)),
      recommended: recommended.map((p) => this.summarizeProduct(p)),
      recentlyViewed,
    };
  }

  async getPublicDetail(slugOrId: string, userId?: string) {
    const product = await this.prisma.product.findFirst({
      where: {
        AND: [notDeletedProduct],
        isPublished: true,
        OR: [{ slug: slugOrId }, { id: slugOrId }],
      },
      include: {
        category: { include: { parent: true } },
        images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
        variants: {
          where: { AND: [notDeletedVariant], isActive: true },
          include: { inventory: true },
          orderBy: { createdAt: 'asc' },
        },
        inventories: true,
        reviews: {
          where: { moderationStatus: 'APPROVED' },
          include: { user: { select: { id: true, fullName: true } } },
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });

    if (!product) throw new NotFoundException('Product not found');

    if (userId) {
      await this.prisma.recentlyViewed
        .upsert({
          where: { userId_productId: { userId, productId: product.id } },
          create: { userId, productId: product.id, viewedAt: new Date() },
          update: { viewedAt: new Date() },
        })
        .catch(() => undefined);
    }

    // Related products in same category
    const related = await this.prisma.product.findMany({
      where: {
        AND: [notDeletedProduct],
        isPublished: true,
        categoryId: product.categoryId,
        id: { not: product.id },
      },
      include: {
        images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }], take: 1 },
        variants: { include: { inventory: true } },
        inventories: true,
      },
      orderBy: { salesCount: 'desc' },
      take: 4,
    });

    // Frequently bought together from real order co-occurrence, falling back to complementary featured items
    const coOrders = await this.prisma.orderItem.findMany({
      where: { productId: product.id },
      select: { orderId: true },
      take: 50,
    });
    const orderIds = coOrders.map((o) => o.orderId);
    let fbtProducts =
      orderIds.length > 0
        ? await this.prisma.product.findMany({
            where: {
              id: { not: product.id },
              AND: [notDeletedProduct],
              isPublished: true,
              orderItems: { some: { orderId: { in: orderIds } } },
            },
            include: {
              images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }], take: 1 },
              variants: { include: { inventory: true } },
              inventories: true,
            },
            take: 3,
          })
        : [];

    if (fbtProducts.length === 0) {
      fbtProducts = await this.prisma.product.findMany({
        where: {
          id: { not: product.id },
          AND: [notDeletedProduct],
          isPublished: true,
          categoryId: { not: product.categoryId },
        },
        include: {
          images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }], take: 1 },
          variants: { include: { inventory: true } },
          inventories: true,
        },
        orderBy: { salesCount: 'desc' },
        take: 3,
      });
    }

    return {
      ...this.summarizeProduct(product),
      relatedProducts: related.map((p) => this.summarizeProduct(p)),
      frequentlyBoughtTogether: fbtProducts.map((p) => this.summarizeProduct(p)),
    };
  }

  async listRecentlyViewed(userId: string) {
    const rows = await this.prisma.recentlyViewed.findMany({
      where: { userId },
      include: {
        product: {
          include: {
            images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
            variants: { include: { inventory: true } },
            inventories: true,
          },
        },
      },
      orderBy: { viewedAt: 'desc' },
      take: 12,
    });
    return rows
      .filter((r) => r.product && r.product.isPublished && !r.product.deletedAt)
      .map((r) => this.summarizeProduct(r.product));
  }

  // ==================== ADMIN CONTROLS ====================

  async listAdmin(query: ProductQueryDto) {
    const where: Prisma.ProductWhereInput = {
      AND: [notDeletedProduct],
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' } },
              { sku: { contains: query.q, mode: 'insensitive' } },
              { brand: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: {
          category: { select: { id: true, name: true } },
          images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }], take: 1 },
          variants: { where: { AND: [notDeletedVariant] }, include: { inventory: true } },
          inventories: true,
        },
        orderBy: { updatedAt: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      items: items.map((p) => this.summarizeProduct(p)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getAdminById(id: string) {
    const product = await this.prisma.product.findFirst({
      where: { id, AND: [notDeletedProduct] },
      include: {
        category: true,
        images: { orderBy: { sortOrder: 'asc' } },
        variants: { where: { AND: [notDeletedVariant] }, include: { inventory: true } },
        inventories: true,
      },
    });
    if (!product) throw new NotFoundException('Product not found');
    return this.summarizeProduct(product);
  }

  async create(dto: CreateProductDto, actorAdminId: string, actorEmail: string) {
    if (dto.sellingPrice > dto.mrp) {
      throw new BadRequestException('Selling price cannot exceed MRP');
    }

    const baseSlug = this.toSlug(dto.name);
    const slugConflict = await this.prisma.product.findUnique({ where: { slug: baseSlug } });
    const slug = slugConflict ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

    const skuConflict = await this.prisma.product.findUnique({ where: { sku: dto.sku } });
    if (skuConflict) throw new ConflictException('Product SKU already exists');

    const discountPercent = calculateDiscountPercent(dto.mrp, dto.sellingPrice);

    const product = await this.prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          sku: dto.sku,
          name: dto.name,
          slug,
          brand: dto.brand,
          categoryId: dto.categoryId,
          shortDescription: dto.shortDescription,
          description: dto.description,
          specifications: (dto.specifications ?? {}) as Prisma.InputJsonValue,
          mrp: dto.mrp,
          sellingPrice: dto.sellingPrice,
          costPrice: dto.costPrice ?? 0,
          discountPercent,
          gstRate: dto.gstRate ?? 18,
          weightGrams: dto.weightGrams ?? 500,
          shippingInfo: (dto.shippingInfo ?? {}) as Prisma.InputJsonValue,
          keywords: (dto.keywords ?? []).map((k) => k.toLowerCase()),
          isPublished: dto.isPublished ?? true,
          isFeatured: dto.isFeatured ?? false,
          isSpecialOffer: dto.isSpecialOffer ?? false,
          images: dto.images?.length
            ? {
                create: dto.images.map((img, idx) => ({
                  url: img.url,
                  cloudinaryPublicId: img.cloudinaryPublicId,
                  altText: img.altText ?? dto.name,
                  isPrimary: img.isPrimary ?? idx === 0,
                  sortOrder: idx,
                })),
              }
            : undefined,
        },
      });

      if (dto.variants && dto.variants.length > 0) {
        for (const v of dto.variants) {
          const variant = await tx.productVariant.create({
            data: {
              productId: created.id,
              sku: v.sku,
              name: v.name,
              size: v.size,
              color: v.color,
              modelName: v.modelName,
              mrpOverride: v.mrpOverride,
              priceOverride: v.priceOverride,
            },
          });
          const qty = v.initialStock ?? 0;
          const inv = await tx.productInventory.create({
            data: {
              productId: created.id,
              variantId: variant.id,
              sku: v.sku,
              availableQuantity: qty,
            },
          });
          if (qty > 0) {
            await tx.inventoryTransaction.create({
              data: {
                inventoryId: inv.id,
                movementType: StockMovementType.STOCK_IN,
                quantityDelta: qty,
                previousQty: 0,
                newQty: qty,
                reason: 'Initial stock on product creation',
                actorAdminId,
              },
            });
          }
        }
      } else {
        const qty = dto.initialStock ?? 0;
        const inv = await tx.productInventory.create({
          data: {
            productId: created.id,
            sku: created.sku,
            availableQuantity: qty,
          },
        });
        if (qty > 0) {
          await tx.inventoryTransaction.create({
            data: {
              inventoryId: inv.id,
              movementType: StockMovementType.STOCK_IN,
              quantityDelta: qty,
              previousQty: 0,
              newQty: qty,
              reason: 'Initial stock on product creation',
              actorAdminId,
            },
          });
        }
      }

      return created;
    });

    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: 'PRODUCT_CREATED',
      targetType: 'Product',
      targetId: product.id,
      metadata: { sku: product.sku, name: product.name, sellingPrice: dto.sellingPrice },
    });

    return this.getAdminById(product.id);
  }

  async update(id: string, dto: UpdateProductDto, actorAdminId: string, actorEmail: string) {
    const existing = await this.prisma.product.findFirst({ where: { id, AND: [notDeletedProduct] } });
    if (!existing) throw new NotFoundException('Product not found');

    const nextMrp = dto.mrp ?? Number(existing.mrp);
    const nextSell = dto.sellingPrice ?? Number(existing.sellingPrice);
    if (nextSell > nextMrp) {
      throw new BadRequestException('Selling price cannot exceed MRP');
    }

    const discountPercent = calculateDiscountPercent(nextMrp, nextSell);
    const priceChanged =
      dto.mrp !== undefined || dto.sellingPrice !== undefined;

    await this.prisma.product.update({
      where: { id },
      data: {
        ...dto,
        specifications: dto.specifications
          ? (dto.specifications as Prisma.InputJsonValue)
          : undefined,
        shippingInfo: dto.shippingInfo ? (dto.shippingInfo as Prisma.InputJsonValue) : undefined,
        keywords: dto.keywords ? dto.keywords.map((k) => k.toLowerCase()) : undefined,
        discountPercent,
      },
    });

    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: priceChanged ? 'PRODUCT_PRICE_UPDATED' : 'PRODUCT_UPDATED',
      targetType: 'Product',
      targetId: id,
      metadata: { mrp: nextMrp, sellingPrice: nextSell },
    });

    return this.getAdminById(id);
  }

  async setPublished(id: string, isPublished: boolean, actorAdminId: string, actorEmail: string) {
    const existing = await this.prisma.product.findFirst({ where: { id, AND: [notDeletedProduct] } });
    if (!existing) throw new NotFoundException('Product not found');

    const updated = await this.prisma.product.update({
      where: { id },
      data: { isPublished },
    });

    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: isPublished ? 'PRODUCT_PUBLISHED' : 'PRODUCT_UNPUBLISHED',
      targetType: 'Product',
      targetId: id,
    });

    return updated;
  }

  async addImage(productId: string, dto: ProductImageInputDto) {
    const product = await this.prisma.product.findFirst({ where: { id: productId, AND: [notDeletedProduct] } });
    if (!product) throw new NotFoundException('Product not found');

    const count = await this.prisma.productImage.count({ where: { productId } });
    if (dto.isPrimary) {
      await this.prisma.productImage.updateMany({
        where: { productId },
        data: { isPrimary: false },
      });
    }

    return this.prisma.productImage.create({
      data: {
        productId,
        url: dto.url,
        cloudinaryPublicId: dto.cloudinaryPublicId,
        altText: dto.altText ?? product.name,
        isPrimary: dto.isPrimary ?? count === 0,
        sortOrder: count,
      },
    });
  }

  async addVariant(
    productId: string,
    dto: ProductVariantInputDto,
    actorAdminId: string,
  ) {
    const product = await this.prisma.product.findFirst({ where: { id: productId, AND: [notDeletedProduct] } });
    if (!product) throw new NotFoundException('Product not found');

    return this.prisma.$transaction(async (tx) => {
      const variant = await tx.productVariant.create({
        data: {
          productId,
          sku: dto.sku,
          name: dto.name,
          size: dto.size,
          color: dto.color,
          modelName: dto.modelName,
          mrpOverride: dto.mrpOverride,
          priceOverride: dto.priceOverride,
        },
      });
      const qty = dto.initialStock ?? 0;
      const inv = await tx.productInventory.create({
        data: {
          productId,
          variantId: variant.id,
          sku: dto.sku,
          availableQuantity: qty,
        },
      });
      if (qty > 0) {
        await tx.inventoryTransaction.create({
          data: {
            inventoryId: inv.id,
            movementType: StockMovementType.STOCK_IN,
            quantityDelta: qty,
            previousQty: 0,
            newQty: qty,
            reason: 'Variant added',
            actorAdminId,
          },
        });
      }
      return variant;
    });
  }

  async remove(id: string, actorAdminId: string, actorEmail: string) {
    const existing = await this.prisma.product.findFirst({ where: { id, AND: [notDeletedProduct] } });
    if (!existing) throw new NotFoundException('Product not found');

    await this.prisma.product.update({
      where: { id },
      data: { deletedAt: new Date(), isPublished: false },
    });

    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: 'PRODUCT_DELETED',
      targetType: 'Product',
      targetId: id,
    });

    return { message: 'Product deleted' };
  }
}
