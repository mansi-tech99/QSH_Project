import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationChannel, NotificationStatus, Prisma } from '@prisma/client';
import * as nodemailer from 'nodemailer';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private transporter: nodemailer.Transporter | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    const host = this.config.get<string>('SMTP_HOST');
    const user = this.config.get<string>('SMTP_USER');
    const pass = this.config.get<string>('SMTP_PASS');
    if (host && user && pass) {
      this.transporter = nodemailer.createTransport({
        host,
        port: Number(this.config.get('SMTP_PORT') || 587),
        auth: { user, pass },
      });
    }
  }

  async dispatch(params: {
    userId: string;
    type: string;
    title: string;
    message: string;
    channels?: NotificationChannel[];
    metadata?: Record<string, unknown>;
  }) {
    const channels = params.channels ?? [NotificationChannel.WEB, NotificationChannel.EMAIL];
    const user = await this.prisma.user.findUnique({
      where: { id: params.userId },
      select: { email: true, mobile: true, customerProfile: true },
    });

    for (const channel of channels) {
      let status: NotificationStatus = NotificationStatus.SENT;

      if (channel === NotificationChannel.EMAIL && user?.email) {
        if (this.transporter) {
          try {
            await this.transporter.sendMail({
              from: this.config.get<string>('SMTP_FROM') || 'QSH Store <no-reply@quicksolutionhub.in>',
              to: user.email,
              subject: params.title,
              text: params.message,
            });
          } catch (err) {
            this.logger.warn(`Email dispatch failed: ${err instanceof Error ? err.message : String(err)}`);
            status = NotificationStatus.FAILED;
          }
        } else {
          this.logger.log(`[SANDBOX EMAIL -> ${user.email}] ${params.title}: ${params.message}`);
        }
      } else if (channel === NotificationChannel.SMS && user?.mobile) {
        this.logger.log(`[SANDBOX SMS -> ${user.mobile}] ${params.message}`);
      } else if (channel === NotificationChannel.PUSH_FCM && user?.customerProfile?.fcmToken) {
        this.logger.log(`[SANDBOX FCM] ${params.title}`);
      }

      await this.prisma.notification.create({
        data: {
          userId: params.userId,
          channel,
          type: params.type,
          title: params.title,
          message: params.message,
          status,
          sentAt: new Date(),
          metadata: (params.metadata ?? {}) as Prisma.InputJsonValue,
        },
      });
    }
  }

  async listForUser(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId, channel: NotificationChannel.WEB },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });
  }

  async markRead(userId: string, id: string) {
    await this.prisma.notification.updateMany({
      where: { id, userId },
      data: { readAt: new Date(), status: NotificationStatus.READ },
    });
    return { updated: true };
  }

  async markAllRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date(), status: NotificationStatus.READ },
    });
    return { updated: true };
  }
}
