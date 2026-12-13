import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  NotificationChannel,
  OrderStatus,
  PaymentStatus,
  Prisma,
  RefundStatus,
  ReturnStatus,
  StockMovementType,
} from '@prisma/client';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { InventoryService } from '../inventory/inventory.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PaymentsService } from '../payments/payments.service';

@Injectable()
export class RefundsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly inventory: InventoryService,
    private readonly notifications: NotificationsService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async requestReturn(
    userId: string,
    dto: {
      orderId: string;
      orderItemId?: string;
      reason: string;
      description?: string;
      evidenceImages?: string[];
    },
  ) {
    const order = await this.prisma.order.findFirst({
      where: { id: dto.orderId, userId },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status !== OrderStatus.DELIVERED) {
      throw new BadRequestException('Returns can only be requested for delivered orders');
    }

    const cfgRow = await this.prisma.storeSetting.findUnique({ where: { key: 'store_config' } });
    const returnDays =
      ((cfgRow?.value as Record<string, unknown>)?.returnEligibilityDays as number) ?? 7;
    if (order.deliveredAt) {
      const deadline = new Date(order.deliveredAt.getTime() + returnDays * 24 * 60 * 60 * 1000);
      if (new Date() > deadline) {
        throw new BadRequestException(
          `Return eligibility period (${returnDays} days from delivery) has expired`,
        );
      }
    }

    const returnNumber = `RET-${Date.now().toString().slice(-6)}`;
    const req = await this.prisma.$transaction(async (tx) => {
      const created = await tx.returnRequest.create({
        data: {
          returnNumber,
          orderId: order.id,
          orderItemId: dto.orderItemId,
          userId,
          reason: dto.reason,
          description: dto.description,
          evidenceImages: (dto.evidenceImages ?? []) as Prisma.InputJsonValue,
          status: ReturnStatus.REQUESTED,
        },
      });
      await tx.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.RETURN_REQUESTED },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: OrderStatus.RETURN_REQUESTED,
          note: `Return requested (${returnNumber}): ${dto.reason}`,
          actorId: userId,
        },
      });
      return created;
    });

    return req;
  }

  async listCustomerReturnsAndRefunds(userId: string) {
    const [returns, refunds] = await Promise.all([
      this.prisma.returnRequest.findMany({
        where: { userId },
        include: {
          order: { select: { id: true, orderNumber: true, totalAmount: true } },
          orderItem: true,
          refund: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.refund.findMany({
        where: { order: { userId } },
        include: { order: { select: { orderNumber: true } } },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return { returns, refunds };
  }

  async listAdminReturns(page = 1, limit = 20, status?: ReturnStatus) {
    const where = status ? { status } : {};
    const [items, total] = await Promise.all([
      this.prisma.returnRequest.findMany({
        where,
        include: {
          user: { select: { id: true, fullName: true, email: true } },
          order: { select: { id: true, orderNumber: true, totalAmount: true, paymentMethod: true } },
          orderItem: true,
          refund: true,
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.returnRequest.count({ where }),
    ]);

    return { items, meta: buildPaginationMeta(page, limit, total) };
  }

  async listAdminRefunds(page = 1, limit = 20) {
    const [items, total] = await Promise.all([
      this.prisma.refund.findMany({
        include: {
          order: { select: { orderNumber: true, user: { select: { fullName: true, email: true } } } },
          payment: { select: { method: true, provider: true, gatewayPaymentId: true } },
          processedBy: { select: { user: { select: { fullName: true } } } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.refund.count(),
    ]);
    return { items, meta: buildPaginationMeta(page, limit, total) };
  }

  async updateReturnStatus(
    returnId: string,
    dto: { status: ReturnStatus; adminNotes?: string; restoreStock?: boolean },
    actorAdminId: string,
    actorEmail: string,
  ) {
    const ret = await this.prisma.returnRequest.findUnique({
      where: { id: returnId },
      include: { order: { include: { items: true, payments: true } }, orderItem: true },
    });
    if (!ret) throw new NotFoundException('Return request not found');

    const cfgRow = await this.prisma.storeSetting.findUnique({ where: { key: 'store_config' } });
    const defaultRestore =
      ((cfgRow?.value as Record<string, unknown>)?.autoRestoreStockOnReturn as boolean) ?? true;
    const shouldRestore =
      (dto.restoreStock ?? defaultRestore) &&
      !ret.stockRestored &&
      (dto.status === ReturnStatus.RECEIVED || dto.status === ReturnStatus.REFUNDED);

    await this.prisma.$transaction(async (tx) => {
      await tx.returnRequest.update({
        where: { id: returnId },
        data: {
          status: dto.status,
          adminNotes: dto.adminNotes,
          ...(shouldRestore ? { stockRestored: true } : {}),
        },
      });

      if (shouldRestore) {
        const itemsToRestore = ret.orderItem ? [ret.orderItem] : ret.order.items;
        for (const item of itemsToRestore) {
          await this.inventory.restoreStockTx(tx, {
            productId: item.productId,
            variantId: item.variantId,
            quantity: item.quantity,
            movementType: StockMovementType.RETURN_RESTOCK,
            referenceType: 'RETURN',
            referenceId: ret.id,
            reason: `Return ${ret.returnNumber} restocked`,
            actorAdminId,
          });
        }
      }
    });

    await this.notifications.dispatch({
      userId: ret.userId,
      type: 'RETURN_UPDATED',
      title: `Return ${ret.returnNumber} Update`,
      message: `Your return request ${ret.returnNumber} is now ${dto.status}.`,
      channels: [NotificationChannel.WEB, NotificationChannel.EMAIL],
    });

    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: 'RETURN_STATUS_UPDATED',
      targetType: 'ReturnRequest',
      targetId: returnId,
      metadata: { status: dto.status, restoredStock: shouldRestore },
    });

    return this.prisma.returnRequest.findUnique({ where: { id: returnId }, include: { refund: true } });
  }

  async processRefund(
    dto: { orderId: string; returnRequestId?: string; amount?: number; reason: string },
    actorAdminId: string,
    actorEmail: string,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: { payments: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const capturedPayment = order.payments.find((p) => p.status === PaymentStatus.CAPTURED);
    if (!capturedPayment) {
      throw new BadRequestException('No captured online payment found for this order');
    }

    const refundAmount = dto.amount ?? Number(capturedPayment.amount);
    if (refundAmount <= 0 || refundAmount > Number(capturedPayment.amount)) {
      throw new BadRequestException('Invalid refund amount');
    }

    const gwRes = await this.payments.executeGatewayRefund(
      capturedPayment.id,
      refundAmount,
      dto.reason,
    );

    const refund = await this.prisma.$transaction(async (tx) => {
      const created = await tx.refund.create({
        data: {
          paymentId: capturedPayment.id,
          orderId: order.id,
          returnRequestId: dto.returnRequestId,
          amount: refundAmount,
          reason: dto.reason,
          status: RefundStatus.COMPLETED,
          gatewayRefundId: gwRes.gatewayRefundId,
          processedById: actorAdminId,
          processedAt: new Date(),
        },
      });

      const isFull = refundAmount >= Number(capturedPayment.amount);
      await tx.payment.update({
        where: { id: capturedPayment.id },
        data: { status: isFull ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED },
      });

      await tx.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.REFUNDED },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: OrderStatus.REFUNDED,
          note: `Refund of ₹${refundAmount} processed (${gwRes.gatewayRefundId})`,
          actorId: actorAdminId,
        },
      });

      if (dto.returnRequestId) {
        await tx.returnRequest.update({
          where: { id: dto.returnRequestId },
          data: { status: ReturnStatus.REFUNDED },
        });
      }

      return created;
    });

    await this.notifications.dispatch({
      userId: order.userId,
      type: 'REFUND_PROCESSED',
      title: `Refund Processed: ${order.orderNumber}`,
      message: `A refund of ₹${refundAmount} for order ${order.orderNumber} has been initiated (${gwRes.gatewayRefundId}).`,
      channels: [NotificationChannel.WEB, NotificationChannel.EMAIL],
    });

    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: 'REFUND_PROCESSED',
      targetType: 'Refund',
      targetId: refund.id,
      metadata: { orderId: order.id, amount: refundAmount, gatewayRefundId: gwRes.gatewayRefundId },
    });

    return refund;
  }
}
