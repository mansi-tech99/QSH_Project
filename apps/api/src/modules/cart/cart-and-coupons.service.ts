import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  calculateGstInclusiveBreakdown,
  CouponDiscountType,
  fromPaise,
  toPaise,
} from '@qsh/shared';
import {
  notDeletedCoupon,
  notDeletedProduct,
  notDeletedVariant,
} from '../../common/utils/mongo-null-filters';
import { PrismaService } from '../../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';

@Injectable()
export class CouponsService {
  constructor(private readonly prisma: PrismaService) {}

  async listAdmin() {
    return this.prisma.coupon.findMany({
      where: { AND: [notDeletedCoupon] },
      include: {
        eligibleProducts: { include: { product: { select: { id: true, name: true } } } },
        eligibleCategories: { include: { category: { select: { id: true, name: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(dto: {
    code: string;
    description?: string;
    discountType: CouponDiscountType;
    discountValue: number;
    maxDiscount?: number;
    minOrderValue?: number;
    startDate: string;
    expiryDate: string;
    usageLimit?: number;
    perUserLimit?: number;
    eligibleProductIds?: string[];
    eligibleCategoryIds?: string[];
  }) {
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.coupon.findUnique({ where: { code } });
    if (existing) throw new BadRequestException('Coupon code already exists');

    if (new Date(dto.expiryDate) <= new Date(dto.startDate)) {
      throw new BadRequestException('Expiry date must be after start date');
    }

    return this.prisma.coupon.create({
      data: {
        code,
        description: dto.description,
        discountType: dto.discountType,
        discountValue: dto.discountValue,
        maxDiscount: dto.maxDiscount,
        minOrderValue: dto.minOrderValue ?? 0,
        startDate: new Date(dto.startDate),
        expiryDate: new Date(dto.expiryDate),
        usageLimit: dto.usageLimit,
        perUserLimit: dto.perUserLimit ?? 1,
        eligibleProducts: dto.eligibleProductIds?.length
          ? { create: dto.eligibleProductIds.map((productId) => ({ productId })) }
          : undefined,
        eligibleCategories: dto.eligibleCategoryIds?.length
          ? { create: dto.eligibleCategoryIds.map((categoryId) => ({ categoryId })) }
          : undefined,
      },
    });
  }

  async toggleActive(id: string, isActive: boolean) {
    return this.prisma.coupon.update({ where: { id }, data: { isActive } });
  }

  async remove(id: string) {
    await this.prisma.coupon.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
    return { message: 'Coupon deleted' };
  }

  async validateAndCalculate(params: {
    code: string;
    userId: string;
    items: Array<{ productId: string; categoryId: string; lineTotal: number }>;
  }) {
    const cleanCode = params.code.trim().toUpperCase();
    const coupon = await this.prisma.coupon.findFirst({
      where: { AND: [notDeletedCoupon, { code: cleanCode, isActive: true }] },
      include: {
        eligibleProducts: true,
        eligibleCategories: true,
      },
    });

    if (!coupon) throw new BadRequestException('Invalid coupon code');

    const now = new Date();
    if (now < coupon.startDate) {
      throw new BadRequestException('This coupon is not active yet');
    }
    if (now > coupon.expiryDate) {
      throw new BadRequestException('This coupon has expired');
    }
    if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
      throw new BadRequestException('This coupon has reached its maximum usage limit');
    }

    const userUsageCount = await this.prisma.couponUsage.count({
      where: { couponId: coupon.id, userId: params.userId },
    });
    if (userUsageCount >= coupon.perUserLimit) {
      throw new BadRequestException('You have already used this coupon the maximum number of times');
    }

    const subtotalPaise = params.items.reduce((sum, i) => sum + toPaise(i.lineTotal), 0);
    const minOrderPaise = toPaise(Number(coupon.minOrderValue));
    if (subtotalPaise < minOrderPaise) {
      throw new BadRequestException(
        `Minimum order value of ₹${Number(coupon.minOrderValue)} is required for ${cleanCode}`,
      );
    }

    const prodIds = new Set(coupon.eligibleProducts.map((p) => p.productId));
    const catIds = new Set(coupon.eligibleCategories.map((c) => c.categoryId));
    const hasRestrictions = prodIds.size > 0 || catIds.size > 0;

    const eligibleItems = hasRestrictions
      ? params.items.filter((i) => prodIds.has(i.productId) || catIds.has(i.categoryId))
      : params.items;

    if (eligibleItems.length === 0) {
      throw new BadRequestException('This coupon is not applicable to the items in your cart');
    }

    const eligiblePaise = eligibleItems.reduce((sum, i) => sum + toPaise(i.lineTotal), 0);
    let discountPaise = 0;

    if (coupon.discountType === 'PERCENTAGE') {
      discountPaise = Math.round((eligiblePaise * Number(coupon.discountValue)) / 100);
      if (coupon.maxDiscount !== null) {
        discountPaise = Math.min(discountPaise, toPaise(Number(coupon.maxDiscount)));
      }
    } else {
      discountPaise = Math.min(eligiblePaise, toPaise(Number(coupon.discountValue)));
    }

    return {
      couponId: coupon.id,
      code: coupon.code,
      discountAmount: fromPaise(discountPaise),
    };
  }
}

@Injectable()
export class CartService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly couponsService: CouponsService,
    private readonly settingsService: SettingsService,
  ) {}

  private async ensureCart(userId: string) {
    return this.prisma.cart.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
  }

  async getCartSummary(userId: string) {
    const cart = await this.ensureCart(userId);
    const fullCart = await this.prisma.cart.findUnique({
      where: { id: cart.id },
      include: {
        items: {
          include: {
            product: {
              include: {
                images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }], take: 1 },
                inventories: true,
              },
            },
            variant: { include: { inventory: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    const storefront = await this.settingsService.getStorefrontData();
    const cfg = (storefront?.config ?? {}) as {
      freeShippingThreshold?: number;
      standardShippingCharge?: number;
    };
    const freeThreshold = cfg.freeShippingThreshold ?? 999;
    const baseShipping = cfg.standardShippingCharge ?? 79;

    let subtotalPaise = 0;
    let totalMrpPaise = 0;
    let taxPaise = 0;
    let hasStockIssues = false;

    const items = (fullCart?.items ?? []).map((item) => {
      const unitMrp = Number(item.variant?.mrpOverride ?? item.product.mrp);
      const unitPrice = Number(item.variant?.priceOverride ?? item.product.sellingPrice);
      const availableStock = item.variant
        ? (item.variant.inventory?.availableQuantity ?? 0)
        : item.product.inventories.reduce((s, i) => s + i.availableQuantity, 0);

      const lineTotal = fromPaise(toPaise(unitPrice) * item.quantity);
      const lineMrp = fromPaise(toPaise(unitMrp) * item.quantity);
      const gst = calculateGstInclusiveBreakdown(lineTotal, Number(item.product.gstRate));
      const inStock = availableStock >= item.quantity && item.product.isPublished && !item.product.deletedAt;

      if (!inStock) hasStockIssues = true;

      subtotalPaise += toPaise(lineTotal);
      totalMrpPaise += toPaise(lineMrp);
      taxPaise += toPaise(gst.gstAmount);

      return {
        id: item.id,
        productId: item.productId,
        variantId: item.variantId,
        slug: item.product.slug,
        name: item.product.name,
        brand: item.product.brand,
        categoryId: item.product.categoryId,
        variantName: item.variant?.name ?? null,
        sku: item.variant?.sku ?? item.product.sku,
        imageUrl: item.variant?.imageUrl || item.product.images[0]?.url || null,
        quantity: item.quantity,
        unitMrp,
        unitPrice,
        gstRate: Number(item.product.gstRate),
        lineTotal,
        availableStock,
        inStock,
      };
    });

    const subtotal = fromPaise(subtotalPaise);
    let discountAmount = 0;
    let appliedCoupon: string | null = fullCart?.couponCode ?? null;
    let couponError: string | null = null;

    if (appliedCoupon && items.length > 0) {
      try {
        const res = await this.couponsService.validateAndCalculate({
          code: appliedCoupon,
          userId,
          items: items.map((i) => ({
            productId: i.productId,
            categoryId: i.categoryId,
            lineTotal: i.lineTotal,
          })),
        });
        discountAmount = res.discountAmount;
      } catch (err) {
        couponError = err instanceof Error ? err.message : 'Coupon no longer valid';
        appliedCoupon = null;
        await this.prisma.cart.update({ where: { id: cart.id }, data: { couponCode: null } });
      }
    }

    const netAfterDiscount = Math.max(0, fromPaise(subtotalPaise - toPaise(discountAmount)));
    const shippingCharge =
      items.length === 0 || netAfterDiscount >= freeThreshold ? 0 : baseShipping;
    const totalPayable = fromPaise(toPaise(netAfterDiscount) + toPaise(shippingCharge));

    return {
      cartId: cart.id,
      items,
      itemCount: items.reduce((s, i) => s + i.quantity, 0),
      totalMrp: fromPaise(totalMrpPaise),
      totalSavingsOnMrp: fromPaise(Math.max(0, totalMrpPaise - subtotalPaise)),
      subtotal,
      couponCode: appliedCoupon,
      couponError,
      discountAmount,
      taxIncludedAmount: fromPaise(taxPaise),
      shippingCharge,
      freeShippingThreshold: freeThreshold,
      totalPayable,
      hasStockIssues,
    };
  }

  async addItem(userId: string, dto: { productId: string; variantId?: string; quantity?: number }) {
    const qty = Math.max(1, dto.quantity ?? 1);
    const product = await this.prisma.product.findFirst({
      where: { AND: [notDeletedProduct, { id: dto.productId, isPublished: true }] },
      include: {
        variants: { where: { AND: [notDeletedVariant], isActive: true }, include: { inventory: true } },
        inventories: true,
      },
    });
    if (!product) throw new NotFoundException('Product not found or unavailable');

    let targetVariantId = dto.variantId ?? null;
    if (!targetVariantId && product.variants.length > 0) {
      targetVariantId = product.variants[0].id;
    }

    const available = targetVariantId
      ? (product.variants.find((v) => v.id === targetVariantId)?.inventory?.availableQuantity ?? 0)
      : product.inventories.reduce((s, i) => s + i.availableQuantity, 0);

    const cart = await this.ensureCart(userId);
    const existing = await this.prisma.cartItem.findFirst({
      where: { cartId: cart.id, productId: dto.productId, variantId: targetVariantId },
    });

    const nextQty = (existing?.quantity ?? 0) + qty;
    if (nextQty > available) {
      throw new BadRequestException(`Only ${available} unit(s) available in stock`);
    }

    if (existing) {
      await this.prisma.cartItem.update({
        where: { id: existing.id },
        data: { quantity: nextQty },
      });
    } else {
      await this.prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId: dto.productId,
          variantId: targetVariantId,
          quantity: qty,
        },
      });
    }

    return this.getCartSummary(userId);
  }

  async updateItemQuantity(userId: string, itemId: string, quantity: number) {
    const cart = await this.ensureCart(userId);
    const item = await this.prisma.cartItem.findFirst({
      where: { id: itemId, cartId: cart.id },
      include: {
        product: { include: { inventories: true } },
        variant: { include: { inventory: true } },
      },
    });
    if (!item) throw new NotFoundException('Cart item not found');

    if (quantity <= 0) {
      await this.prisma.cartItem.delete({ where: { id: itemId } });
      return this.getCartSummary(userId);
    }

    const available = item.variant
      ? (item.variant.inventory?.availableQuantity ?? 0)
      : item.product.inventories.reduce((s, i) => s + i.availableQuantity, 0);

    if (quantity > available) {
      throw new BadRequestException(`Only ${available} unit(s) available in stock`);
    }

    await this.prisma.cartItem.update({ where: { id: itemId }, data: { quantity } });
    return this.getCartSummary(userId);
  }

  async removeItem(userId: string, itemId: string) {
    const cart = await this.ensureCart(userId);
    await this.prisma.cartItem.deleteMany({ where: { id: itemId, cartId: cart.id } });
    return this.getCartSummary(userId);
  }

  async applyCoupon(userId: string, code: string) {
    const cart = await this.ensureCart(userId);
    const summary = await this.getCartSummary(userId);
    if (summary.items.length === 0) {
      throw new BadRequestException('Add items to your cart before applying a coupon');
    }

    await this.couponsService.validateAndCalculate({
      code,
      userId,
      items: summary.items.map((i) => ({
        productId: i.productId,
        categoryId: i.categoryId,
        lineTotal: i.lineTotal,
      })),
    });

    await this.prisma.cart.update({
      where: { id: cart.id },
      data: { couponCode: code.trim().toUpperCase() },
    });

    return this.getCartSummary(userId);
  }

  async removeCoupon(userId: string) {
    const cart = await this.ensureCart(userId);
    await this.prisma.cart.update({ where: { id: cart.id }, data: { couponCode: null } });
    return this.getCartSummary(userId);
  }
}
