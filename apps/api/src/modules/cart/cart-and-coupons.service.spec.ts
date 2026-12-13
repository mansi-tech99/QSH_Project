import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { CartService, CouponsService } from './cart-and-coupons.service';

describe('CouponsService & CartService', () => {
  let couponsService: CouponsService;
  let cartService: CartService;
  let prisma: {
    coupon: { findFirst: jest.Mock };
    couponUsage: { count: jest.Mock };
    cart: { upsert: jest.Mock; findUnique: jest.Mock; update: jest.Mock };
    product: { findFirst: jest.Mock };
    cartItem: { findFirst: jest.Mock };
  };

  beforeEach(async () => {
    prisma = {
      coupon: { findFirst: jest.fn() },
      couponUsage: { count: jest.fn().mockResolvedValue(0) },
      cart: {
        upsert: jest.fn().mockResolvedValue({ id: 'c1', userId: 'u1', couponCode: null }),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      product: { findFirst: jest.fn() },
      cartItem: { findFirst: jest.fn() },
    };

    const mod = await Test.createTestingModule({
      providers: [
        CouponsService,
        CartService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: SettingsService,
          useValue: {
            getStorefrontData: jest.fn().mockResolvedValue({
              config: { freeShippingThreshold: 999, standardShippingCharge: 79 },
            }),
          },
        },
      ],
    }).compile();

    couponsService = mod.get(CouponsService);
    cartService = mod.get(CartService);
  });

  it('rejects expired coupon codes', async () => {
    prisma.coupon.findFirst.mockResolvedValue({
      id: 'cp1',
      code: 'OLD10',
      discountType: 'PERCENTAGE',
      discountValue: 10,
      maxDiscount: 500,
      minOrderValue: 500,
      startDate: new Date('2020-01-01'),
      expiryDate: new Date('2021-01-01'),
      usageLimit: 100,
      usedCount: 0,
      perUserLimit: 1,
      eligibleProducts: [],
      eligibleCategories: [],
    });

    await expect(
      couponsService.validateAndCalculate({
        code: 'OLD10',
        userId: 'u1',
        items: [{ productId: 'p1', categoryId: 'cat1', lineTotal: 1500 }],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('caps percentage coupon discount at maxDiscount', async () => {
    prisma.coupon.findFirst.mockResolvedValue({
      id: 'cp2',
      code: 'QSH20',
      discountType: 'PERCENTAGE',
      discountValue: 20,
      maxDiscount: 500,
      minOrderValue: 1000,
      startDate: new Date(Date.now() - 86400000),
      expiryDate: new Date(Date.now() + 86400000),
      usageLimit: 100,
      usedCount: 5,
      perUserLimit: 2,
      eligibleProducts: [],
      eligibleCategories: [],
    });

    const res = await couponsService.validateAndCalculate({
      code: 'QSH20',
      userId: 'u1',
      items: [{ productId: 'p1', categoryId: 'cat1', lineTotal: 5000 }],
    });

    expect(res.discountAmount).toBe(500);
  });

  it('prevents adding more than available stock to cart', async () => {
    prisma.product.findFirst.mockResolvedValue({
      id: 'p1',
      isPublished: true,
      deletedAt: null,
      variants: [],
      inventories: [{ availableQuantity: 2 }],
    });
    prisma.cartItem.findFirst.mockResolvedValue(null);

    await expect(
      cartService.addItem('u1', { productId: 'p1', quantity: 5 }),
    ).rejects.toThrow(BadRequestException);
  });
});
