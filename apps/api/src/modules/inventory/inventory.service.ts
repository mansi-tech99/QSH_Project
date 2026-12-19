import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, StockMovementType } from '@prisma/client';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { notDeletedProduct } from '../../common/utils/mongo-null-filters';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AdjustInventoryDto } from './inventory.dto';

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async listInventory(params: {
    page: number;
    limit: number;
    search?: string;
    filter?: 'all' | 'low_stock' | 'out_of_stock';
  }) {
    const where: Prisma.ProductInventoryWhereInput = {
      product: { AND: [notDeletedProduct] },
      ...(params.search
        ? {
            OR: [
              { sku: { contains: params.search, mode: 'insensitive' } },
              { product: { name: { contains: params.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
      ...(params.filter === 'out_of_stock' ? { availableQuantity: { lte: 0 } } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.productInventory.findMany({
        where,
        include: {
          product: { select: { id: true, name: true, slug: true, brand: true, isPublished: true } },
          variant: { select: { id: true, name: true, size: true, color: true } },
        },
        orderBy: [{ availableQuantity: 'asc' }, { updatedAt: 'desc' }],
        skip: (params.page - 1) * params.limit,
        take: params.limit,
      }),
      this.prisma.productInventory.count({ where }),
    ]);

    const filteredRows =
      params.filter === 'low_stock'
        ? rows.filter((r) => r.availableQuantity > 0 && r.availableQuantity <= r.lowStockThreshold)
        : rows;

    return {
      items: filteredRows,
      meta: buildPaginationMeta(params.page, params.limit, total),
    };
  }

  async getAlertsSummary() {
    const all = await this.prisma.productInventory.findMany({
      where: { product: { AND: [notDeletedProduct] } },
      select: { id: true, sku: true, availableQuantity: true, lowStockThreshold: true },
    });

    const outOfStock = all.filter((i) => i.availableQuantity <= 0);
    const lowStock = all.filter(
      (i) => i.availableQuantity > 0 && i.availableQuantity <= i.lowStockThreshold,
    );

    return {
      totalTrackedSkus: all.length,
      outOfStockCount: outOfStock.length,
      lowStockCount: lowStock.length,
    };
  }

  async getTransactions(inventoryId: string, page = 1, limit = 30) {
    const [items, total] = await Promise.all([
      this.prisma.inventoryTransaction.findMany({
        where: { inventoryId },
        include: {
          actorAdmin: { select: { user: { select: { fullName: true, email: true } } } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.inventoryTransaction.count({ where: { inventoryId } }),
    ]);
    return { items, meta: buildPaginationMeta(page, limit, total) };
  }

  async adjustStock(
    inventoryId: string,
    dto: AdjustInventoryDto,
    actorAdminId: string,
    actorEmail: string,
  ) {
    const inv = await this.prisma.productInventory.findUnique({ where: { id: inventoryId } });
    if (!inv) throw new NotFoundException('Inventory record not found');

    let newQty = inv.availableQuantity;
    let delta = 0;

    if (dto.movementType === StockMovementType.STOCK_IN) {
      delta = dto.quantity;
      newQty = inv.availableQuantity + dto.quantity;
    } else if (dto.movementType === StockMovementType.STOCK_OUT) {
      if (dto.quantity > inv.availableQuantity) {
        throw new BadRequestException('Cannot stock out more than available quantity');
      }
      delta = -dto.quantity;
      newQty = inv.availableQuantity - dto.quantity;
    } else if (dto.movementType === StockMovementType.ADJUSTMENT) {
      delta = dto.quantity - inv.availableQuantity;
      newQty = dto.quantity;
    } else {
      throw new BadRequestException('Unsupported manual movement type');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const record = await tx.productInventory.update({
        where: { id: inventoryId },
        data: {
          availableQuantity: newQty,
          ...(dto.lowStockThreshold !== undefined
            ? { lowStockThreshold: dto.lowStockThreshold }
            : {}),
        },
      });

      await tx.inventoryTransaction.create({
        data: {
          inventoryId,
          movementType: dto.movementType,
          quantityDelta: delta,
          previousQty: inv.availableQuantity,
          newQty,
          referenceType: 'MANUAL_ADMIN',
          reason: dto.reason || `Admin ${dto.movementType}`,
          actorAdminId,
        },
      });

      return record;
    });

    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: 'INVENTORY_ADJUSTED',
      targetType: 'ProductInventory',
      targetId: inventoryId,
      metadata: {
        sku: inv.sku,
        movementType: dto.movementType,
        previousQty: inv.availableQuantity,
        newQty,
        reason: dto.reason,
      },
    });

    return updated;
  }

  /**
   * Atomic stock deduction inside an active Prisma transaction to prevent overselling.
   */
  async deductForOrderTx(
    tx: Prisma.TransactionClient,
    params: {
      productId: string;
      variantId?: string | null;
      quantity: number;
      orderId: string;
      orderNumber: string;
    },
  ) {
    const inv = await tx.productInventory.findFirst({
      where: {
        productId: params.productId,
        variantId: params.variantId ?? null,
      },
    });
    if (!inv) {
      throw new BadRequestException('Inventory record missing for selected product');
    }

    // Conditional atomic update prevents race-condition overselling
    const updateRes = await tx.productInventory.updateMany({
      where: {
        id: inv.id,
        availableQuantity: { gte: params.quantity },
      },
      data: {
        availableQuantity: { decrement: params.quantity },
      },
    });

    if (updateRes.count === 0) {
      throw new BadRequestException(`Insufficient stock for SKU ${inv.sku}`);
    }

    await tx.inventoryTransaction.create({
      data: {
        inventoryId: inv.id,
        movementType: StockMovementType.ORDER_COMMIT,
        quantityDelta: -params.quantity,
        previousQty: inv.availableQuantity,
        newQty: inv.availableQuantity - params.quantity,
        referenceType: 'ORDER',
        referenceId: params.orderId,
        reason: `Order ${params.orderNumber} placed`,
      },
    });
  }

  /**
   * Restores stock inside an active transaction on cancellation or approved return.
   */
  async restoreStockTx(
    tx: Prisma.TransactionClient,
    params: {
      productId: string;
      variantId?: string | null;
      quantity: number;
      movementType: StockMovementType;
      referenceType: string;
      referenceId: string;
      reason: string;
      actorAdminId?: string;
    },
  ) {
    const inv = await tx.productInventory.findFirst({
      where: {
        productId: params.productId,
        variantId: params.variantId ?? null,
      },
    });
    if (!inv) return;

    await tx.productInventory.update({
      where: { id: inv.id },
      data: { availableQuantity: { increment: params.quantity } },
    });

    await tx.inventoryTransaction.create({
      data: {
        inventoryId: inv.id,
        movementType: params.movementType,
        quantityDelta: params.quantity,
        previousQty: inv.availableQuantity,
        newQty: inv.availableQuantity + params.quantity,
        referenceType: params.referenceType,
        referenceId: params.referenceId,
        reason: params.reason,
        actorAdminId: params.actorAdminId,
      },
    });
  }
}
