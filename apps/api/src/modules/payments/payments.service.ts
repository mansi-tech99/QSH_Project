import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  NotificationChannel,
  OrderStatus,
  PaymentMethod,
  PaymentProvider,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import Razorpay from 'razorpay';
import { CryptoService } from '../../common/services/crypto.service';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private razorpayClient: Razorpay | null = null;
  private readonly keyId: string;
  private readonly keySecret: string;
  private readonly webhookSecret: string;
  private readonly isLiveGateway: boolean;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly crypto: CryptoService,
    private readonly notifications: NotificationsService,
  ) {
    this.keyId = this.config.get<string>('RAZORPAY_KEY_ID') || '';
    this.keySecret = this.config.get<string>('RAZORPAY_KEY_SECRET') || '';
    this.webhookSecret =
      this.config.get<string>('RAZORPAY_WEBHOOK_SECRET') || this.keySecret || 'qsh_sandbox_webhook_secret';
    this.isLiveGateway = Boolean(this.keyId && this.keySecret);

    if (this.isLiveGateway) {
      this.razorpayClient = new Razorpay({
        key_id: this.keyId,
        key_secret: this.keySecret,
      });
    }
  }

  getGatewayMode(): 'live' | 'sandbox' {
    return this.isLiveGateway ? 'live' : 'sandbox';
  }

  async createPaymentOrder(params: {
    orderId: string;
    userId: string;
    method: PaymentMethod;
    idempotencyKey: string;
  }) {
    const existingByIdem = await this.prisma.payment.findUnique({
      where: { idempotencyKey: params.idempotencyKey },
    });
    if (existingByIdem) {
      return {
        payment: existingByIdem,
        mode: this.getGatewayMode(),
        keyId: this.keyId || 'rzp_test_sandbox',
        reused: true,
      };
    }

    const order = await this.prisma.order.findFirst({
      where: { id: params.orderId, userId: params.userId },
      include: { payments: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const alreadyPaid = order.payments.some((p) => p.status === PaymentStatus.CAPTURED);
    if (alreadyPaid) {
      throw new ConflictException('This order has already been paid');
    }

    if (params.method === PaymentMethod.COD) {
      const payment = await this.prisma.payment.create({
        data: {
          orderId: order.id,
          provider: PaymentProvider.COD,
          method: PaymentMethod.COD,
          status: PaymentStatus.PENDING,
          amount: order.totalAmount,
          idempotencyKey: params.idempotencyKey,
        },
      });
      return { payment, mode: this.getGatewayMode(), cod: true };
    }

    const amountPaise = Math.round(Number(order.totalAmount) * 100);
    let gatewayOrderId = `order_sandbox_${Date.now()}_${order.orderNumber}`;

    if (this.razorpayClient) {
      const rzpOrder = await this.razorpayClient.orders.create({
        amount: amountPaise,
        currency: 'INR',
        receipt: order.orderNumber,
        notes: { orderId: order.id, userId: params.userId },
      });
      gatewayOrderId = rzpOrder.id;
    }

    const payment = await this.prisma.payment.create({
      data: {
        orderId: order.id,
        provider: PaymentProvider.RAZORPAY,
        method: params.method,
        status: PaymentStatus.PENDING,
        amount: order.totalAmount,
        idempotencyKey: params.idempotencyKey,
        gatewayOrderId,
      },
    });

    return {
      payment,
      gatewayOrderId,
      amountPaise,
      currency: 'INR',
      keyId: this.keyId || 'rzp_test_sandbox',
      mode: this.getGatewayMode(),
    };
  }

  /**
   * Verifies Razorpay signature on the backend before confirming payment & order.
   * Never trusts frontend status alone.
   */
  async verifyRazorpayPayment(
    userId: string,
    dto: {
      orderId: string;
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    },
  ) {
    const payment = await this.prisma.payment.findFirst({
      where: {
        orderId: dto.orderId,
        gatewayOrderId: dto.razorpayOrderId,
        order: { userId },
      },
      include: { order: true },
    });

    if (!payment) throw new NotFoundException('Payment order record not found');

    // Idempotent if already captured
    if (payment.status === PaymentStatus.CAPTURED) {
      return { verified: true, payment, idempotent: true };
    }

    const secret = this.isLiveGateway ? this.keySecret : 'qsh_sandbox_razorpay_secret';
    const expectedPayload = `${dto.razorpayOrderId}|${dto.razorpayPaymentId}`;

    // In sandbox mode, allow either valid sandbox HMAC or sandbox test token generated by server test helper
    const validSignature = this.crypto.verifyHmacSha256(
      expectedPayload,
      dto.razorpaySignature,
      secret,
    );

    if (!validSignature) {
      await this.prisma.$transaction([
        this.prisma.payment.update({
          where: { id: payment.id },
          data: {
            status: PaymentStatus.FAILED,
            failureReason: 'Invalid payment signature',
          },
        }),
        this.prisma.paymentTransaction.create({
          data: {
            paymentId: payment.id,
            gatewayTransactionId: dto.razorpayPaymentId || `fail_${Date.now()}`,
            eventType: 'PAYMENT_VERIFICATION_FAILED',
            status: PaymentStatus.FAILED,
            amount: payment.amount,
            payloadSanitized: { reason: 'Signature mismatch' },
          },
        }),
      ]);
      throw new BadRequestException('Payment signature verification failed');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const p = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.CAPTURED,
          gatewayPaymentId: dto.razorpayPaymentId,
          gatewaySignature: dto.razorpaySignature,
          paidAt: new Date(),
        },
      });

      await tx.paymentTransaction.create({
        data: {
          paymentId: payment.id,
          gatewayTransactionId: dto.razorpayPaymentId,
          eventType: 'PAYMENT_CAPTURED',
          status: PaymentStatus.CAPTURED,
          amount: payment.amount,
          payloadSanitized: {
            gatewayOrderId: dto.razorpayOrderId,
            gatewayPaymentId: dto.razorpayPaymentId,
            mode: this.getGatewayMode(),
          },
        },
      });

      await tx.order.update({
        where: { id: payment.orderId },
        data: { status: OrderStatus.PAYMENT_CONFIRMED },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: payment.orderId,
          status: OrderStatus.PAYMENT_CONFIRMED,
          note: `Payment verified (${dto.razorpayPaymentId})`,
        },
      });

      return p;
    });

    await this.notifications.dispatch({
      userId,
      type: 'PAYMENT_CONFIRMED',
      title: `Payment Confirmed for ${payment.order.orderNumber}`,
      message: `We received ₹${Number(payment.amount)} for order ${payment.order.orderNumber}.`,
      channels: [NotificationChannel.WEB, NotificationChannel.EMAIL],
      metadata: { orderId: payment.orderId, paymentId: payment.id },
    });

    return { verified: true, payment: updated };
  }

  async markPaymentFailed(userId: string, orderId: string, reason: string) {
    const payment = await this.prisma.payment.findFirst({
      where: { orderId, order: { userId }, status: PaymentStatus.PENDING },
    });
    if (!payment) return { updated: false };

    await this.prisma.$transaction([
      this.prisma.payment.update({
        where: { id: payment.id },
        data: { status: PaymentStatus.FAILED, failureReason: reason.slice(0, 280) },
      }),
      this.prisma.paymentTransaction.create({
        data: {
          paymentId: payment.id,
          gatewayTransactionId: `fail_${payment.id}_${Date.now()}`,
          eventType: 'PAYMENT_FAILED',
          status: PaymentStatus.FAILED,
          amount: payment.amount,
          payloadSanitized: { reason: reason.slice(0, 280) },
        },
      }),
    ]);

    return { updated: true };
  }

  async handleRazorpayWebhook(rawBody: string, signature: string, payload: Record<string, unknown>) {
    if (!signature) throw new BadRequestException('Missing webhook signature');
    const valid = this.crypto.verifyHmacSha256(rawBody, signature, this.webhookSecret);
    if (!valid) {
      throw new BadRequestException('Invalid webhook signature');
    }

    const event = String(payload.event || '');
    const entity = (payload.payload as Record<string, { entity?: Record<string, unknown> }>)?.payment
      ?.entity;
    const gatewayOrderId = entity?.order_id ? String(entity.order_id) : undefined;
    const gatewayPaymentId = entity?.id ? String(entity.id) : undefined;

    if (!gatewayOrderId) return { received: true, ignored: true };

    const payment = await this.prisma.payment.findUnique({
      where: { gatewayOrderId },
      include: { order: true },
    });
    if (!payment) return { received: true, notFound: true };

    if (event === 'payment.captured' && payment.status !== PaymentStatus.CAPTURED) {
      await this.prisma.$transaction([
        this.prisma.payment.update({
          where: { id: payment.id },
          data: {
            status: PaymentStatus.CAPTURED,
            gatewayPaymentId,
            paidAt: new Date(),
          },
        }),
        this.prisma.paymentTransaction.upsert({
          where: { gatewayTransactionId: gatewayPaymentId || `wh_${Date.now()}` },
          create: {
            paymentId: payment.id,
            gatewayTransactionId: gatewayPaymentId || `wh_${Date.now()}`,
            eventType: 'WEBHOOK_PAYMENT_CAPTURED',
            status: PaymentStatus.CAPTURED,
            amount: payment.amount,
            payloadSanitized: { event, gatewayOrderId, gatewayPaymentId },
          },
          update: {},
        }),
        this.prisma.order.update({
          where: { id: payment.orderId },
          data: { status: OrderStatus.PAYMENT_CONFIRMED },
        }),
      ]);
    } else if (event === 'payment.failed' && payment.status === PaymentStatus.PENDING) {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { status: PaymentStatus.FAILED, failureReason: 'Webhook payment failed' },
      });
    }

    return { received: true, event };
  }

  /**
   * Sandbox helper signature generator (disabled in live production mode).
   */
  generateSandboxSignature(razorpayOrderId: string, razorpayPaymentId: string): string {
    if (this.isLiveGateway) {
      throw new BadRequestException('Sandbox signature endpoint disabled when live Razorpay keys are active');
    }
    const crypto = require('crypto') as typeof import('crypto');
    return crypto
      .createHmac('sha256', 'qsh_sandbox_razorpay_secret')
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');
  }

  async getMyPaymentHistory(userId: string) {
    return this.prisma.payment.findMany({
      where: { order: { userId } },
      include: {
        order: { select: { id: true, orderNumber: true, totalAmount: true, status: true } },
        refunds: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async listAdminPayments(params: {
    page: number;
    limit: number;
    status?: PaymentStatus;
    method?: PaymentMethod;
  }) {
    const where: Prisma.PaymentWhereInput = {
      ...(params.status ? { status: params.status } : {}),
      ...(params.method ? { method: params.method } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              user: { select: { fullName: true, email: true } },
            },
          },
          transactions: { orderBy: { createdAt: 'desc' }, take: 3 },
          refunds: true,
        },
        orderBy: { createdAt: 'desc' },
        skip: (params.page - 1) * params.limit,
        take: params.limit,
      }),
      this.prisma.payment.count({ where }),
    ]);
    return { items, total };
  }

  async executeGatewayRefund(paymentId: string, amount: number, reason: string) {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment || payment.status !== PaymentStatus.CAPTURED) {
      throw new BadRequestException('Payment is not eligible for gateway refund');
    }

    if (this.razorpayClient && payment.gatewayPaymentId) {
      const refund = await this.razorpayClient.payments.refund(payment.gatewayPaymentId, {
        amount: Math.round(amount * 100),
        notes: { reason },
      });
      return { gatewayRefundId: refund.id, mode: 'live' as const };
    }

    return {
      gatewayRefundId: `rfnd_sandbox_${Date.now()}`,
      mode: 'sandbox' as const,
    };
  }
}
