import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  NotificationChannel,
  OrderStatus,
  Prisma,
  ShipmentPartner,
  ShipmentStatus,
  StockMovementType,
} from '@prisma/client';
import { OrderStatus as SharedOrderStatus, VALID_ORDER_TRANSITIONS } from '@qsh/shared';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { InventoryService } from '../inventory/inventory.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ShippingService } from '../shipping/shipping.service';

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryService,
    private readonly shipping: ShippingService,
    private readonly notifications: NotificationsService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async listCustomerOrders(userId: string, page = 1, limit = 15) {
    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where: { userId },
        include: {
          items: true,
          payments: { select: { id: true, method: true, status: true, paidAt: true } },
          shipment: true,
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.order.count({ where: { userId } }),
    ]);

    return { items, meta: buildPaginationMeta(page, limit, total) };
  }

  async getOrderDetail(idOrNumber: string, userId?: string) {
    const order = await this.prisma.order.findFirst({
      where: {
        OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
        ...(userId ? { userId } : {}),
      },
      include: {
        user: { select: { id: true, fullName: true, email: true, mobile: true } },
        items: {
          include: {
            product: { select: { id: true, slug: true, images: { take: 1 } } },
          },
        },
        statusHistory: { orderBy: { createdAt: 'asc' } },
        payments: { include: { transactions: true, refunds: true } },
        shipment: true,
        returnRequests: true,
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  async cancelCustomerOrder(userId: string, orderId: string, reason: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, userId },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const cancellable: OrderStatus[] = [
      OrderStatus.ORDER_PLACED,
      OrderStatus.PAYMENT_CONFIRMED,
      OrderStatus.PROCESSING,
    ];
    if (!cancellable.includes(order.status)) {
      throw new BadRequestException(
        'Order cannot be cancelled after it has been packed or shipped',
      );
    }

    const cfgRow = await this.prisma.storeSetting.findUnique({ where: { key: 'store_config' } });
    const autoRestore =
      ((cfgRow?.value as Record<string, unknown>)?.autoRestoreStockOnCancel as boolean) ?? true;

    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.CANCELLED,
          cancellationReason: reason,
          cancelledAt: new Date(),
        },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: OrderStatus.CANCELLED,
          note: `Cancelled by customer: ${reason}`,
          actorId: userId,
        },
      });

      if (autoRestore) {
        for (const item of order.items) {
          await this.inventory.restoreStockTx(tx, {
            productId: item.productId,
            variantId: item.variantId,
            quantity: item.quantity,
            movementType: StockMovementType.ORDER_RELEASE,
            referenceType: 'ORDER_CANCEL',
            referenceId: order.id,
            reason: `Stock restored on order ${order.orderNumber} cancellation`,
          });
        }
      }
    });

    await this.notifications.dispatch({
      userId,
      type: 'ORDER_CANCELLED',
      title: `Order Cancelled: ${order.orderNumber}`,
      message: `Your order ${order.orderNumber} has been cancelled.`,
      channels: [NotificationChannel.WEB, NotificationChannel.EMAIL],
    });

    return this.getOrderDetail(order.id, userId);
  }

  // ==================== ADMIN ORDER MANAGEMENT ====================

  async listAdminOrders(params: {
    page: number;
    limit: number;
    search?: string;
    status?: OrderStatus;
  }) {
    const where: Prisma.OrderWhereInput = {
      ...(params.status ? { status: params.status } : {}),
      ...(params.search
        ? {
            OR: [
              { orderNumber: { contains: params.search, mode: 'insensitive' } },
              { user: { fullName: { contains: params.search, mode: 'insensitive' } } },
              { user: { email: { contains: params.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: {
          user: { select: { id: true, fullName: true, email: true, mobile: true } },
          items: { select: { id: true, productNameSnap: true, quantity: true, lineTotal: true } },
          payments: { select: { id: true, method: true, status: true } },
          shipment: { select: { id: true, partner: true, trackingNumber: true, status: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (params.page - 1) * params.limit,
        take: params.limit,
      }),
      this.prisma.order.count({ where }),
    ]);

    return { items, meta: buildPaginationMeta(params.page, params.limit, total) };
  }

  async updateOrderStatus(
    orderId: string,
    nextStatus: OrderStatus,
    note: string | undefined,
    actorAdminId: string,
    actorEmail: string,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const allowedNext =
      VALID_ORDER_TRANSITIONS[order.status as unknown as SharedOrderStatus] ?? [];
    if (!allowedNext.includes(nextStatus as unknown as SharedOrderStatus)) {
      throw new BadRequestException(
        `Invalid order status transition from ${order.status} to ${nextStatus}`,
      );
    }

    const cfgRow = await this.prisma.storeSetting.findUnique({ where: { key: 'store_config' } });
    const autoRestore =
      ((cfgRow?.value as Record<string, unknown>)?.autoRestoreStockOnCancel as boolean) ?? true;

    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: {
          status: nextStatus,
          ...(nextStatus === OrderStatus.DELIVERED ? { deliveredAt: new Date() } : {}),
          ...(nextStatus === OrderStatus.CANCELLED
            ? { cancelledAt: new Date(), cancellationReason: note || 'Cancelled by admin' }
            : {}),
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          status: nextStatus,
          note: note || `Status updated to ${nextStatus}`,
          actorId: actorAdminId,
        },
      });

      if (nextStatus === OrderStatus.CANCELLED && autoRestore) {
        for (const item of order.items) {
          await this.inventory.restoreStockTx(tx, {
            productId: item.productId,
            variantId: item.variantId,
            quantity: item.quantity,
            movementType: StockMovementType.ORDER_RELEASE,
            referenceType: 'ADMIN_ORDER_CANCEL',
            referenceId: orderId,
            reason: `Admin cancelled order ${order.orderNumber}`,
            actorAdminId,
          });
        }
      }
    });

    if (nextStatus === OrderStatus.SHIPPED) {
      await this.shipping.appendTrackingEvent(
        orderId,
        ShipmentStatus.PICKED_UP,
        'Origin Hub',
        'Package handed over to courier partner',
      );
    } else if (nextStatus === OrderStatus.OUT_FOR_DELIVERY) {
      await this.shipping.appendTrackingEvent(
        orderId,
        ShipmentStatus.OUT_FOR_DELIVERY,
        'Destination Hub',
        'Out for delivery to customer address',
      );
    } else if (nextStatus === OrderStatus.DELIVERED) {
      await this.shipping.appendTrackingEvent(
        orderId,
        ShipmentStatus.DELIVERED,
        'Customer Address',
        'Package delivered successfully',
      );
    }

    await this.notifications.dispatch({
      userId: order.userId,
      type: `ORDER_${nextStatus}`,
      title: `Order ${order.orderNumber} Update: ${nextStatus.replace(/_/g, ' ')}`,
      message: note || `Your order ${order.orderNumber} status is now ${nextStatus.replace(/_/g, ' ')}.`,
      channels: [NotificationChannel.WEB, NotificationChannel.EMAIL, NotificationChannel.SMS],
    });

    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: 'ORDER_STATUS_UPDATED',
      targetType: 'Order',
      targetId: orderId,
      metadata: { previousStatus: order.status, nextStatus, note },
    });

    return this.getOrderDetail(orderId);
  }

  async assignShipping(
    orderId: string,
    dto: {
      partner?: ShipmentPartner;
      courierName?: string;
      trackingNumber?: string;
      estimatedDeliveryDate?: string;
    },
    actorAdminId: string,
    actorEmail: string,
  ) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status === OrderStatus.CANCELLED || order.status === OrderStatus.REFUNDED) {
      throw new ForbiddenException('Cannot assign shipping to cancelled/refunded order');
    }

    const shipment = await this.shipping.createOrAssignShipment({
      orderId: order.id,
      orderNumber: order.orderNumber,
      ...dto,
    });

    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: 'SHIPPING_ASSIGNED',
      targetType: 'Order',
      targetId: orderId,
      metadata: { partner: shipment.partner, trackingNumber: shipment.trackingNumber },
    });

    return shipment;
  }
}
