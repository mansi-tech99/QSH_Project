import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { NotificationChannel, OrderStatus, PaymentMethod, Prisma } from '@prisma/client';
import { calculateGstInclusiveBreakdown, fromPaise, toPaise } from '@qsh/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { CartService, CouponsService } from '../cart/cart-and-coupons.service';
import { InventoryService } from '../inventory/inventory.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PaymentsService } from '../payments/payments.service';

@Injectable()
export class CheckoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cartService: CartService,
    private readonly couponsService: CouponsService,
    private readonly inventoryService: InventoryService,
    private readonly paymentsService: PaymentsService,
    private readonly notifications: NotificationsService,
  ) {}

  async getCheckoutPreview(userId: string, addressId?: string) {
    const [summary, addresses, user] = await Promise.all([
      this.cartService.getCartSummary(userId),
      this.prisma.address.findMany({
        where: { userId, deletedAt: null },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
      }),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, fullName: true, email: true, mobile: true },
      }),
    ]);

    const selectedAddress =
      (addressId ? addresses.find((a) => a.id === addressId) : undefined) ||
      addresses.find((a) => a.isDefault) ||
      addresses[0] ||
      null;

    return {
      customer: user,
      addresses,
      selectedAddress,
      summary,
      supportedPaymentMethods: [
        { id: PaymentMethod.UPI, label: 'UPI (GPay, PhonePe, Paytm)', type: 'online' },
        { id: PaymentMethod.CREDIT_CARD, label: 'Credit Card', type: 'online' },
        { id: PaymentMethod.DEBIT_CARD, label: 'Debit Card', type: 'online' },
        { id: PaymentMethod.NET_BANKING, label: 'Net Banking', type: 'online' },
        { id: PaymentMethod.WALLET, label: 'Digital Wallets', type: 'online' },
        { id: PaymentMethod.COD, label: 'Cash on Delivery (COD)', type: 'cod' },
      ],
    };
  }

  /**
   * Revalidates stock, prices, coupons, tax, and shipping atomically on the backend,
   * creates Order + OrderItems + deducts inventory, clears cart, and creates Payment order.
   */
  async placeOrder(
    userId: string,
    dto: {
      addressId: string;
      paymentMethod: PaymentMethod;
      couponCode?: string;
      notes?: string;
      idempotencyKey?: string;
    },
  ) {
    const address = await this.prisma.address.findFirst({
      where: { id: dto.addressId, userId, deletedAt: null },
    });
    if (!address) throw new NotFoundException('Selected delivery address not found');

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, fullName: true, email: true, mobile: true },
    });
    if (!user) throw new NotFoundException('Customer not found');

    const cart = await this.prisma.cart.findUnique({
      where: { userId },
      include: {
        items: {
          include: {
            product: true,
            variant: true,
          },
        },
      },
    });
    if (!cart || cart.items.length === 0) {
      throw new BadRequestException('Your shopping cart is empty');
    }

    const storeConfigRow = await this.prisma.storeSetting.findUnique({
      where: { key: 'store_config' },
    });
    const cfg = (storeConfigRow?.value ?? {}) as {
      freeShippingThreshold?: number;
      standardShippingCharge?: number;
    };
    const freeThreshold = cfg.freeShippingThreshold ?? 999;
    const baseShipping = cfg.standardShippingCharge ?? 79;

    let subtotalPaise = 0;
    let taxPaise = 0;

    const preparedItems = cart.items.map((item) => {
      if (!item.product.isPublished || item.product.deletedAt) {
        throw new BadRequestException(`${item.product.name} is currently unavailable`);
      }
      const unitMrp = Number(item.variant?.mrpOverride ?? item.product.mrp);
      const unitPrice = Number(item.variant?.priceOverride ?? item.product.sellingPrice);
      const lineTotal = fromPaise(toPaise(unitPrice) * item.quantity);
      const gst = calculateGstInclusiveBreakdown(lineTotal, Number(item.product.gstRate));

      subtotalPaise += toPaise(lineTotal);
      taxPaise += toPaise(gst.gstAmount);

      return {
        productId: item.productId,
        variantId: item.variantId,
        categoryId: item.product.categoryId,
        productNameSnap: item.product.name,
        skuSnap: item.variant?.sku ?? item.product.sku,
        variantSnap: item.variant?.name ?? null,
        quantity: item.quantity,
        unitMrp,
        unitSellingPrice: unitPrice,
        unitCostPrice: Number(item.product.costPrice),
        taxRate: Number(item.product.gstRate),
        taxAmount: gst.gstAmount,
        lineTotal,
      };
    });

    const activeCouponCode = dto.couponCode || cart.couponCode || undefined;
    let discountAmount = 0;
    let appliedCouponId: string | null = null;

    if (activeCouponCode) {
      const couponResult = await this.couponsService.validateAndCalculate({
        code: activeCouponCode,
        userId,
        items: preparedItems.map((i) => ({
          productId: i.productId,
          categoryId: i.categoryId,
          lineTotal: i.lineTotal,
        })),
      });
      discountAmount = couponResult.discountAmount;
      appliedCouponId = couponResult.couponId;
    }

    const subtotal = fromPaise(subtotalPaise);
    const netAfterDiscount = Math.max(0, fromPaise(subtotalPaise - toPaise(discountAmount)));
    const shippingCharge = netAfterDiscount >= freeThreshold ? 0 : baseShipping;
    const totalAmount = fromPaise(toPaise(netAfterDiscount) + toPaise(shippingCharge));
    const orderNumber = `QSH-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;

    const order = await this.prisma.$transaction(async (tx) => {
      // 1. Create Order
      const createdOrder = await tx.order.create({
        data: {
          orderNumber,
          userId,
          addressId: address.id,
          shippingAddressSnap: {
            fullName: address.fullName,
            mobile: address.mobile,
            addressLine1: address.addressLine1,
            addressLine2: address.addressLine2,
            landmark: address.landmark,
            city: address.city,
            state: address.state,
            postalCode: address.postalCode,
            country: address.country,
          } as Prisma.InputJsonValue,
          customerSnap: user as Prisma.InputJsonValue,
          status: OrderStatus.ORDER_PLACED,
          subtotalAmount: subtotal,
          discountAmount,
          couponCode: activeCouponCode ? activeCouponCode.toUpperCase() : null,
          taxAmount: fromPaise(taxPaise),
          shippingCharge,
          totalAmount,
          paymentMethod: dto.paymentMethod,
          notes: dto.notes,
          items: {
            create: preparedItems.map((i) => ({
              productId: i.productId,
              variantId: i.variantId,
              productNameSnap: i.productNameSnap,
              skuSnap: i.skuSnap,
              variantSnap: i.variantSnap,
              quantity: i.quantity,
              unitMrp: i.unitMrp,
              unitSellingPrice: i.unitSellingPrice,
              unitCostPrice: i.unitCostPrice,
              taxRate: i.taxRate,
              taxAmount: i.taxAmount,
              lineTotal: i.lineTotal,
            })),
          },
          statusHistory: {
            create: {
              status: OrderStatus.ORDER_PLACED,
              note:
                dto.paymentMethod === PaymentMethod.COD
                  ? 'Order placed with Cash on Delivery'
                  : 'Order placed, awaiting online payment verification',
            },
          },
        },
      });

      // 2. Atomically deduct inventory & record product sales count
      for (const item of preparedItems) {
        await this.inventoryService.deductForOrderTx(tx, {
          productId: item.productId,
          variantId: item.variantId,
          quantity: item.quantity,
          orderId: createdOrder.id,
          orderNumber,
        });
        await tx.product.update({
          where: { id: item.productId },
          data: { salesCount: { increment: item.quantity } },
        });
      }

      // 3. Record coupon usage if applied
      if (appliedCouponId && discountAmount > 0) {
        await tx.couponUsage.create({
          data: {
            couponId: appliedCouponId,
            userId,
            orderId: createdOrder.id,
            discountAmount,
          },
        });
        await tx.coupon.update({
          where: { id: appliedCouponId },
          data: { usedCount: { increment: 1 } },
        });
      }

      // 4. Clear cart
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      await tx.cart.update({ where: { id: cart.id }, data: { couponCode: null } });

      return createdOrder;
    });

    const paymentSession = await this.paymentsService.createPaymentOrder({
      orderId: order.id,
      userId,
      method: dto.paymentMethod,
      idempotencyKey: dto.idempotencyKey || `checkout_${order.id}`,
    });

    await this.notifications.dispatch({
      userId,
      type: 'ORDER_PLACED',
      title: `Order Placed: ${order.orderNumber}`,
      message: `Thank you for shopping with QSH Store! Your order ${order.orderNumber} of ₹${Number(order.totalAmount)} has been placed.`,
      channels: [NotificationChannel.WEB, NotificationChannel.EMAIL],
      metadata: { orderId: order.id, orderNumber: order.orderNumber },
    });

    return {
      order,
      paymentSession,
    };
  }
}
