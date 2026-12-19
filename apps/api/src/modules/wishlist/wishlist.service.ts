import { Injectable, NotFoundException } from '@nestjs/common';
import {
  notDeletedProduct,
  notDeletedVariant,
} from '../../common/utils/mongo-null-filters';
import { PrismaService } from '../../prisma/prisma.service';
import { CartService } from '../cart/cart-and-coupons.service';

@Injectable()
export class WishlistService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cartService: CartService,
  ) {}

  private async ensureWishlist(userId: string) {
    return this.prisma.wishlist.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
  }

  async getWishlist(userId: string) {
    const wl = await this.ensureWishlist(userId);
    const items = await this.prisma.wishlistItem.findMany({
      where: { wishlistId: wl.id },
      include: {
        product: {
          include: {
            images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }], take: 1 },
            variants: { where: { AND: [notDeletedVariant], isActive: true }, include: { inventory: true } },
            inventories: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return items.map((item) => {
      const totalStock =
        item.product.variants.length > 0
          ? item.product.variants.reduce((s, v) => s + (v.inventory?.availableQuantity ?? 0), 0)
          : item.product.inventories.reduce((s, i) => s + i.availableQuantity, 0);

      return {
        id: item.id,
        productId: item.productId,
        addedAt: item.createdAt,
        isAvailable: item.product.isPublished && !item.product.deletedAt && totalStock > 0,
        totalStock,
        product: {
          id: item.product.id,
          name: item.product.name,
          slug: item.product.slug,
          brand: item.product.brand,
          mrp: Number(item.product.mrp),
          sellingPrice: Number(item.product.sellingPrice),
          discountPercent: item.product.discountPercent,
          imageUrl: item.product.images[0]?.url ?? null,
        },
      };
    });
  }

  async toggle(userId: string, productId: string) {
    const wl = await this.ensureWishlist(userId);
    const existing = await this.prisma.wishlistItem.findUnique({
      where: { wishlistId_productId: { wishlistId: wl.id, productId } },
    });

    if (existing) {
      await this.prisma.wishlistItem.delete({ where: { id: existing.id } });
      return { saved: false, items: await this.getWishlist(userId) };
    }

    const product = await this.prisma.product.findFirst({
      where: { id: productId, AND: [notDeletedProduct] },
    });
    if (!product) throw new NotFoundException('Product not found');

    await this.prisma.wishlistItem.create({
      data: { wishlistId: wl.id, productId },
    });
    return { saved: true, items: await this.getWishlist(userId) };
  }

  async moveToCart(userId: string, productId: string) {
    await this.cartService.addItem(userId, { productId, quantity: 1 });
    const wl = await this.ensureWishlist(userId);
    await this.prisma.wishlistItem.deleteMany({
      where: { wishlistId: wl.id, productId },
    });
    return { moved: true, items: await this.getWishlist(userId) };
  }

  async remove(userId: string, productId: string) {
    const wl = await this.ensureWishlist(userId);
    await this.prisma.wishlistItem.deleteMany({
      where: { wishlistId: wl.id, productId },
    });
    return this.getWishlist(userId);
  }
}
