import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../common/services/redis.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async getStorefrontData() {
    const cacheKey = 'storefront:config';
    const cached = await this.redis.get(cacheKey);
    if (cached) return JSON.parse(cached);

    const [configRow, policiesRow, banners, faqs] = await Promise.all([
      this.prisma.storeSetting.findUnique({ where: { key: 'store_config' } }),
      this.prisma.storeSetting.findUnique({ where: { key: 'store_policies' } }),
      this.prisma.promotionalBanner.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      }),
      this.prisma.faq.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
    ]);

    const result = {
      config: configRow?.value ?? {
        companyName: 'Quick Solution Hub LLP',
        storeName: 'QSH Store',
        supportEmail: 'support@quicksolutionhub.in',
        supportPhone: '+91 80 4123 9900',
        announcementText: 'Free Express Delivery on orders above ₹999 • Use code QSH10',
        freeShippingThreshold: 999,
        standardShippingCharge: 79,
        returnEligibilityDays: 7,
        autoRestoreStockOnCancel: true,
        autoRestoreStockOnReturn: true,
      },
      policies: policiesRow?.value ?? {},
      banners,
      faqs,
    };

    await this.redis.set(cacheKey, JSON.stringify(result), 120);
    return result;
  }

  async updateStoreConfig(
    key: 'store_config' | 'store_policies',
    value: Record<string, unknown>,
    actorAdminId: string,
    actorEmail: string,
  ) {
    const existing = await this.prisma.storeSetting.findUnique({ where: { key } });
    const merged = {
      ...((existing?.value as Record<string, unknown>) ?? {}),
      ...value,
    };

    const saved = await this.prisma.storeSetting.upsert({
      where: { key },
      create: { key, value: merged as Prisma.InputJsonValue },
      update: { value: merged as Prisma.InputJsonValue },
    });

    await this.redis.del('storefront:config');
    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: 'STORE_SETTINGS_UPDATED',
      targetType: 'StoreSetting',
      targetId: key,
      metadata: { updatedKeys: Object.keys(value) },
    });

    return saved;
  }

  async listAllBanners() {
    return this.prisma.promotionalBanner.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async createBanner(
    dto: {
      title: string;
      subtitle?: string;
      imageUrl: string;
      linkUrl?: string;
      ctaLabel?: string;
      placement?: string;
      sortOrder?: number;
      isActive?: boolean;
    },
    actorAdminId: string,
    actorEmail: string,
  ) {
    const banner = await this.prisma.promotionalBanner.create({ data: dto });
    await this.redis.del('storefront:config');
    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: 'BANNER_CREATED',
      targetType: 'PromotionalBanner',
      targetId: banner.id,
    });
    return banner;
  }

  async updateBanner(
    id: string,
    dto: Partial<{
      title: string;
      subtitle: string;
      imageUrl: string;
      linkUrl: string;
      ctaLabel: string;
      placement: string;
      sortOrder: number;
      isActive: boolean;
    }>,
    actorAdminId: string,
    actorEmail: string,
  ) {
    const existing = await this.prisma.promotionalBanner.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Banner not found');
    const updated = await this.prisma.promotionalBanner.update({ where: { id }, data: dto });
    await this.redis.del('storefront:config');
    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: 'BANNER_UPDATED',
      targetType: 'PromotionalBanner',
      targetId: id,
    });
    return updated;
  }

  async deleteBanner(id: string, actorAdminId: string, actorEmail: string) {
    const existing = await this.prisma.promotionalBanner.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Banner not found');
    await this.prisma.promotionalBanner.delete({ where: { id } });
    await this.redis.del('storefront:config');
    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: 'BANNER_DELETED',
      targetType: 'PromotionalBanner',
      targetId: id,
    });
    return { message: 'Banner deleted' };
  }

  async createFaq(dto: { category: string; question: string; answer: string; sortOrder?: number }) {
    const faq = await this.prisma.faq.create({ data: dto });
    await this.redis.del('storefront:config');
    return faq;
  }

  async updateFaq(
    id: string,
    dto: Partial<{ category: string; question: string; answer: string; sortOrder: number; isActive: boolean }>,
  ) {
    const faq = await this.prisma.faq.update({ where: { id }, data: dto });
    await this.redis.del('storefront:config');
    return faq;
  }

  async deleteFaq(id: string) {
    await this.prisma.faq.delete({ where: { id } });
    await this.redis.del('storefront:config');
    return { message: 'FAQ deleted' };
  }

  async subscribeNewsletter(email: string) {
    const clean = email.trim().toLowerCase();
    await this.prisma.newsletterSubscriber.upsert({
      where: { email: clean },
      create: { email: clean, isActive: true },
      update: { isActive: true },
    });
    return { subscribed: true, email: clean };
  }
}
