import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationChannel, NotificationStatus, Prisma } from '@prisma/client';
import * as nodemailer from 'nodemailer';
import { unreadNotification } from '../../common/utils/mongo-null-filters';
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

  isEmailConfigured(): boolean {
    return this.transporter !== null;
  }

  async sendOtpEmail(to: string, code: string, purpose: string): Promise<void> {
    if (!this.transporter) {
      throw new ServiceUnavailableException('Email OTP delivery is not configured.');
    }

    const purposeLabel =
      purpose === 'LOGIN'
        ? 'sign-in'
        : purpose === 'EMAIL_VERIFICATION'
          ? 'email verification'
          : purpose === 'PASSWORD_RESET'
            ? 'password reset'
            : 'verification';
    const from =
      this.config.get<string>('SMTP_FROM') || 'QSH Store <no-reply@quicksolutionhub.in>';
    const subject = `Your QSH Store ${purposeLabel} code`;
    const message = `Your ${purposeLabel} code is ${code}. It expires in 10 minutes.`;

    try {
      await this.transporter.sendMail({
        from,
        to,
        subject,
        text: `${message}\n\nIf you did not request this code, you can ignore this email.`,
        html: `<div style="font-family:Arial,sans-serif;color:#0f172a;max-width:480px;margin:auto;padding:24px"><h1 style="font-size:20px">QSH Store verification</h1><p>${message}</p><p style="font-size:28px;font-weight:700;letter-spacing:8px">${code}</p><p style="font-size:13px;color:#64748b">If you did not request this code, you can ignore this email.</p></div>`,
      });
    } catch {
      this.logger.error('Email OTP delivery failed.');
      throw new ServiceUnavailableException('Email delivery failed. Please try again later.');
    }
  }

  async dispatch(params: {
    userId: string;
    type: string;
    title: string;
    message: string;
    html?: string;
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
              ...(params.html ? { html: params.html } : {}),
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
      where: { AND: [{ userId }, unreadNotification] },
      data: { readAt: new Date(), status: NotificationStatus.READ },
    });
    return { updated: true };
  }
}
