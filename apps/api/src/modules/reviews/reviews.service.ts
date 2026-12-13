import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, ReviewModerationStatus } from '@prisma/client';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private async recalculateProductRating(productId: string) {
    const agg = await this.prisma.productReview.aggregate({
      where: { productId, moderationStatus: ReviewModerationStatus.APPROVED },
      _avg: { rating: true },
      _count: { rating: true },
    });

    await this.prisma.product.update({
      where: { id: productId },
      data: {
        averageRating: agg._avg.rating ? Number(agg._avg.rating.toFixed(2)) : 0,
        reviewCount: agg._count.rating,
      },
    });
  }

  async listForProduct(productId: string, page = 1, limit = 10) {
    const where = { productId, moderationStatus: ReviewModerationStatus.APPROVED };
    const [items, total] = await Promise.all([
      this.prisma.productReview.findMany({
        where,
        include: { user: { select: { id: true, fullName: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.productReview.count({ where }),
    ]);
    return { items, meta: buildPaginationMeta(page, limit, total) };
  }

  async listMyReviews(userId: string) {
    return this.prisma.productReview.findMany({
      where: { userId },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
            images: { take: 1, orderBy: { sortOrder: 'asc' } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async upsertVerifiedReview(
    userId: string,
    dto: { productId: string; rating: number; title?: string; comment: string },
  ) {
    if (dto.rating < 1 || dto.rating > 5) {
      throw new BadRequestException('Rating must be between 1 and 5');
    }

    // Enforce verified purchase eligibility (customer must have a DELIVERED order containing this product)
    const deliveredOrder = await this.prisma.order.findFirst({
      where: {
        userId,
        status: OrderStatus.DELIVERED,
        items: { some: { productId: dto.productId } },
      },
      orderBy: { deliveredAt: 'desc' },
    });

    if (!deliveredOrder) {
      throw new ForbiddenException(
        'Only customers with a delivered purchase of this product can submit a verified review',
      );
    }

    const review = await this.prisma.productReview.upsert({
      where: { productId_userId: { productId: dto.productId, userId } },
      create: {
        productId: dto.productId,
        userId,
        orderId: deliveredOrder.id,
        rating: dto.rating,
        title: dto.title,
        comment: dto.comment,
        isVerifiedPurchase: true,
        moderationStatus: ReviewModerationStatus.APPROVED,
      },
      update: {
        rating: dto.rating,
        title: dto.title,
        comment: dto.comment,
        moderationStatus: ReviewModerationStatus.APPROVED,
      },
    });

    await this.recalculateProductRating(dto.productId);
    return review;
  }

  async listAdmin(page = 1, limit = 20, status?: ReviewModerationStatus) {
    const where = status ? { moderationStatus: status } : {};
    const [items, total] = await Promise.all([
      this.prisma.productReview.findMany({
        where,
        include: {
          user: { select: { id: true, fullName: true, email: true } },
          product: { select: { id: true, name: true, sku: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.productReview.count({ where }),
    ]);
    return { items, meta: buildPaginationMeta(page, limit, total) };
  }

  async moderate(
    id: string,
    status: ReviewModerationStatus,
    note: string | undefined,
    actorAdminId: string,
    actorEmail: string,
  ) {
    const review = await this.prisma.productReview.findUnique({ where: { id } });
    if (!review) throw new NotFoundException('Review not found');

    const updated = await this.prisma.productReview.update({
      where: { id },
      data: { moderationStatus: status, moderationNote: note },
    });

    await this.recalculateProductRating(review.productId);
    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: 'REVIEW_MODERATED',
      targetType: 'ProductReview',
      targetId: id,
      metadata: { status, note },
    });

    return updated;
  }
}
