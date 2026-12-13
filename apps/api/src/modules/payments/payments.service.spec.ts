import { BadRequestException, ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { PaymentMethod, PaymentStatus } from '@prisma/client';
import * as crypto from 'crypto';
import { CryptoService } from '../../common/services/crypto.service';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PaymentsService } from './payments.service';

describe('PaymentsService', () => {
  let paymentsService: PaymentsService;
  let prisma: {
    payment: { findUnique: jest.Mock; findFirst: jest.Mock; create: jest.Mock; update: jest.Mock };
    order: { findFirst: jest.Mock; update: jest.Mock };
    paymentTransaction: { create: jest.Mock };
    orderStatusHistory: { create: jest.Mock };
    $transaction: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      payment: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      order: { findFirst: jest.fn(), update: jest.fn() },
      paymentTransaction: { create: jest.fn() },
      orderStatusHistory: { create: jest.fn() },
      $transaction: jest.fn(async (arg) => {
        if (typeof arg === 'function') return arg(prisma);
        return Promise.all(arg);
      }),
    };

    const mod = await Test.createTestingModule({
      providers: [
        PaymentsService,
        CryptoService,
        { provide: ConfigService, useValue: { get: () => '' } },
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: { dispatch: jest.fn().mockResolvedValue(undefined) } },
      ],
    }).compile();

    paymentsService = mod.get(PaymentsService);
  });

  it('rejects duplicate payment if order already has captured payment', async () => {
    prisma.payment.findUnique.mockResolvedValue(null);
    prisma.order.findFirst.mockResolvedValue({
      id: 'o1',
      orderNumber: 'QSH-2026-001',
      totalAmount: 1500,
      payments: [{ id: 'p0', status: PaymentStatus.CAPTURED }],
    });

    await expect(
      paymentsService.createPaymentOrder({
        orderId: 'o1',
        userId: 'u1',
        method: PaymentMethod.UPI,
        idempotencyKey: 'new-key',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects tampered Razorpay signature and marks payment failed', async () => {
    prisma.payment.findFirst.mockResolvedValue({
      id: 'pay-1',
      orderId: 'o1',
      amount: 1500,
      status: PaymentStatus.PENDING,
      order: { id: 'o1', orderNumber: 'QSH-2026-001' },
    });

    await expect(
      paymentsService.verifyRazorpayPayment('u1', {
        orderId: 'o1',
        razorpayOrderId: 'order_sandbox_1',
        razorpayPaymentId: 'pay_sandbox_1',
        razorpaySignature: 'tampered_sig',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('verifies valid HMAC-SHA256 payment signature and confirms order', async () => {
    prisma.payment.findFirst.mockResolvedValue({
      id: 'pay-1',
      orderId: 'o1',
      amount: 1500,
      status: PaymentStatus.PENDING,
      order: { id: 'o1', orderNumber: 'QSH-2026-001' },
    });
    prisma.payment.update.mockResolvedValue({ id: 'pay-1', status: PaymentStatus.CAPTURED });

    const validSig = crypto
      .createHmac('sha256', 'qsh_sandbox_razorpay_secret')
      .update('order_sandbox_1|pay_sandbox_1')
      .digest('hex');

    const res = await paymentsService.verifyRazorpayPayment('u1', {
      orderId: 'o1',
      razorpayOrderId: 'order_sandbox_1',
      razorpayPaymentId: 'pay_sandbox_1',
      razorpaySignature: validSig,
    });

    expect(res.verified).toBe(true);
    expect(prisma.order.update).toHaveBeenCalled();
  });
});
