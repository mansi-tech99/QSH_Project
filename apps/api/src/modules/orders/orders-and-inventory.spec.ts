import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { OrderStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { InventoryService } from '../inventory/inventory.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ShippingService } from '../shipping/shipping.service';
import { OrdersService } from './orders.service';

describe('OrdersService & InventoryService', () => {
  let ordersService: OrdersService;
  let inventoryService: InventoryService;
  let prisma: {
    order: { findUnique: jest.Mock };
    productInventory: { findFirst: jest.Mock; updateMany: jest.Mock };
    inventoryTransaction: { create: jest.Mock };
  };

  beforeEach(async () => {
    prisma = {
      order: { findUnique: jest.fn() },
      productInventory: { findFirst: jest.fn(), updateMany: jest.fn() },
      inventoryTransaction: { create: jest.fn() },
    };

    const mod = await Test.createTestingModule({
      providers: [
        OrdersService,
        InventoryService,
        { provide: PrismaService, useValue: prisma },
        { provide: ShippingService, useValue: { appendTrackingEvent: jest.fn() } },
        { provide: NotificationsService, useValue: { dispatch: jest.fn() } },
        { provide: AuditLogsService, useValue: { record: jest.fn() } },
      ],
    }).compile();

    ordersService = mod.get(OrdersService);
    inventoryService = mod.get(InventoryService);
  });

  it('rejects invalid order transition from DELIVERED to PACKED', async () => {
    prisma.order.findUnique.mockResolvedValue({
      id: 'o1',
      orderNumber: 'QSH-1',
      status: OrderStatus.DELIVERED,
      items: [],
    });

    await expect(
      ordersService.updateOrderStatus('o1', OrderStatus.PACKED, 'invalid', 'adm1', 'adm@qsh.in'),
    ).rejects.toThrow(BadRequestException);
  });

  it('prevents overselling when atomic conditional stock update returns 0 rows', async () => {
    const tx = {
      productInventory: {
        findFirst: jest.fn().mockResolvedValue({ id: 'inv1', sku: 'SKU-1', availableQuantity: 1 }),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      inventoryTransaction: { create: jest.fn() },
    } as never;

    await expect(
      inventoryService.deductForOrderTx(tx, {
        productId: 'p1',
        quantity: 2,
        orderId: 'o1',
        orderNumber: 'QSH-1',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
