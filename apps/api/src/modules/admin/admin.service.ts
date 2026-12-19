import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, Prisma, UserStatus, UserType } from '@prisma/client';
import { fromPaise, toPaise } from '@qsh/shared';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { CryptoService } from '../../common/services/crypto.service';
import {
  activeAuthSession,
  notDeletedAddress,
  notDeletedProduct,
  notDeletedUser,
} from '../../common/utils/mongo-null-filters';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async getDashboardOverview() {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [
      totalOrders,
      pendingOrders,
      completedOrders,
      cancelledOrders,
      totalCustomers,
      totalProducts,
      revenueAgg,
      todayAgg,
      monthAgg,
      recentOrders,
      recentCustomers,
      topSellingProducts,
      inventories,
      recentActivities,
      chartOrders,
      statusDistribution,
    ] = await Promise.all([
      this.prisma.order.count(),
      this.prisma.order.count({
        where: {
          status: {
            in: [
              OrderStatus.ORDER_PLACED,
              OrderStatus.PAYMENT_CONFIRMED,
              OrderStatus.PROCESSING,
              OrderStatus.PACKED,
              OrderStatus.SHIPPED,
              OrderStatus.OUT_FOR_DELIVERY,
            ],
          },
        },
      }),
      this.prisma.order.count({ where: { status: OrderStatus.DELIVERED } }),
      this.prisma.order.count({ where: { status: OrderStatus.CANCELLED } }),
      this.prisma.user.count({
        where: { AND: [notDeletedUser, { userType: UserType.CUSTOMER }] },
      }),
      this.prisma.product.count({ where: notDeletedProduct }),
      this.prisma.order.aggregate({
        where: { status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REFUNDED] } },
        _sum: { totalAmount: true },
        _count: { id: true },
      }),
      this.prisma.order.aggregate({
        where: {
          placedAt: { gte: startOfToday },
          status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REFUNDED] },
        },
        _sum: { totalAmount: true },
        _count: { id: true },
      }),
      this.prisma.order.aggregate({
        where: {
          placedAt: { gte: startOfMonth },
          status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REFUNDED] },
        },
        _sum: { totalAmount: true },
        _count: { id: true },
      }),
      this.prisma.order.findMany({
        include: { user: { select: { fullName: true, email: true } } },
        orderBy: { placedAt: 'desc' },
        take: 6,
      }),
      this.prisma.user.findMany({
        where: { AND: [notDeletedUser, { userType: UserType.CUSTOMER }] },
        select: { id: true, fullName: true, email: true, mobile: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 6,
      }),
      this.prisma.product.findMany({
        where: notDeletedProduct,
        select: {
          id: true,
          name: true,
          sku: true,
          sellingPrice: true,
          salesCount: true,
          images: { take: 1, orderBy: { sortOrder: 'asc' } },
        },
        orderBy: { salesCount: 'desc' },
        take: 6,
      }),
      this.prisma.productInventory.findMany({
        where: { product: { AND: [notDeletedProduct] } },
        include: { product: { select: { name: true } }, variant: { select: { name: true } } },
      }),
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
      this.prisma.order.findMany({
        where: {
          placedAt: { gte: thirtyDaysAgo },
          status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REFUNDED] },
        },
        select: { placedAt: true, totalAmount: true },
        orderBy: { placedAt: 'asc' },
      }),
      this.prisma.order.groupBy({
        by: ['status'],
        _count: { id: true },
      }),
    ]);

    const lowStockProducts = inventories.filter(
      (i) => i.availableQuantity <= i.lowStockThreshold,
    );

    const dailyMap = new Map<string, { date: string; revenue: number; orders: number }>();
    for (const o of chartOrders) {
      const key = o.placedAt.toISOString().slice(0, 10);
      const curr = dailyMap.get(key) ?? { date: key, revenue: 0, orders: 0 };
      curr.revenue += Number(o.totalAmount);
      curr.orders += 1;
      dailyMap.set(key, curr);
    }

    return {
      kpis: {
        totalSales: revenueAgg._count.id,
        totalRevenue: fromPaise(toPaise(Number(revenueAgg._sum.totalAmount ?? 0))),
        totalOrders,
        pendingOrders,
        completedOrders,
        cancelledOrders,
        totalCustomers,
        totalProducts,
        lowStockProductsCount: lowStockProducts.length,
        todaySales: fromPaise(toPaise(Number(todayAgg._sum.totalAmount ?? 0))),
        todayOrdersCount: todayAgg._count.id,
        monthlySales: fromPaise(toPaise(Number(monthAgg._sum.totalAmount ?? 0))),
        monthlyOrdersCount: monthAgg._count.id,
      },
      salesChart: Array.from(dailyMap.values()),
      orderStatusChart: statusDistribution.map((s) => ({
        status: s.status,
        count: s._count.id,
      })),
      recentOrders,
      recentCustomers,
      topSellingProducts,
      lowStockAlerts: lowStockProducts.slice(0, 8),
      recentActivities,
    };
  }

  // ==================== CUSTOMER MANAGEMENT ====================

  async listCustomers(page = 1, limit = 20, search?: string) {
    const where: Prisma.UserWhereInput = {
      AND: [notDeletedUser, { userType: UserType.CUSTOMER }],
      ...(search
        ? {
            OR: [
              { fullName: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
              { mobile: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          fullName: true,
          email: true,
          mobile: true,
          status: true,
          lastLoginAt: true,
          createdAt: true,
          _count: { select: { orders: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return { items, meta: buildPaginationMeta(page, limit, total) };
  }

  async getCustomerDetail(id: string) {
    const customer = await this.prisma.user.findFirst({
      where: { id, userType: UserType.CUSTOMER, AND: [notDeletedUser] },
      select: {
        id: true,
        fullName: true,
        email: true,
        mobile: true,
        status: true,
        createdAt: true,
        lastLoginAt: true,
        customerProfile: true,
        addresses: { where: { AND: [notDeletedAddress] } },
        orders: { orderBy: { createdAt: 'desc' }, take: 20 },
      },
    });
    if (!customer) throw new NotFoundException('Customer not found');
    return customer;
  }

  async updateCustomerStatus(
    id: string,
    status: UserStatus,
    actorAdminId: string,
    actorEmail: string,
  ) {
    const customer = await this.prisma.user.findFirst({
      where: { id, userType: UserType.CUSTOMER },
    });
    if (!customer) throw new NotFoundException('Customer not found');

    const updated = await this.prisma.user.update({
      where: { id },
      data: { status },
      select: { id: true, fullName: true, email: true, status: true },
    });

    if (status !== UserStatus.ACTIVE) {
      await this.prisma.authSession.updateMany({
        where: { AND: [{ userId: id }, activeAuthSession] },
        data: { revokedAt: new Date() },
      });
    }

    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: 'CUSTOMER_STATUS_UPDATED',
      targetType: 'User',
      targetId: id,
      metadata: { previousStatus: customer.status, newStatus: status },
    });

    return updated;
  }

  // ==================== ADMIN USERS MANAGEMENT ====================

  async listAdminUsers() {
    return this.prisma.adminUser.findMany({
      include: {
        user: { select: { id: true, fullName: true, email: true, mobile: true, status: true, lastLoginAt: true } },
        role: { select: { id: true, name: true, slug: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createAdminUser(
    dto: {
      fullName: string;
      email: string;
      mobile?: string;
      password: string;
      roleId: string;
      department?: string;
      employeeCode?: string;
    },
    actorAdminId: string,
    actorEmail: string,
  ) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('Email is already registered');

    const passwordHash = await this.crypto.hashPassword(dto.password);
    const mfaSecretEnc = this.crypto.generateTotpSecret();

    const admin = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          fullName: dto.fullName,
          email,
          mobile: dto.mobile,
          passwordHash,
          userType: UserType.ADMIN,
          emailVerifiedAt: new Date(),
        },
      });
      return tx.adminUser.create({
        data: {
          userId: user.id,
          roleId: dto.roleId,
          department: dto.department,
          employeeCode: dto.employeeCode,
          mfaEnabled: true,
          mfaSecretEnc,
        },
        include: {
          user: { select: { id: true, fullName: true, email: true } },
          role: true,
        },
      });
    });

    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: 'ADMIN_USER_CREATED',
      targetType: 'AdminUser',
      targetId: admin.id,
      metadata: { email, roleId: dto.roleId },
    });

    return admin;
  }

  async updateAdminUser(
    adminId: string,
    dto: { roleId?: string; isActive?: boolean; department?: string },
    actorAdminId: string,
    actorEmail: string,
  ) {
    const existing = await this.prisma.adminUser.findUnique({ where: { id: adminId } });
    if (!existing) throw new NotFoundException('Admin user not found');

    const updated = await this.prisma.adminUser.update({
      where: { id: adminId },
      data: dto,
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        role: true,
      },
    });

    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: 'ADMIN_USER_UPDATED',
      targetType: 'AdminUser',
      targetId: adminId,
      metadata: dto as unknown as Record<string, unknown>,
    });

    return updated;
  }
}
