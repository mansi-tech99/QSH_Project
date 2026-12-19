import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import { IntegrationModeStatus } from '@qsh/shared';
import { Public } from '../../common/decorators/auth.decorators';
import { CloudinaryService } from '../../common/services/cloudinary.service';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('System Health & Integrations')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Get()
  async getHealth() {
    let dbConnected = false;
    try {
      await this.prisma.$runCommandRaw({ ping: 1 });
      dbConnected = true;
    } catch {
      dbConnected = false;
    }

    const integrations: IntegrationModeStatus[] = [
      {
        service: 'MongoDB',
        mode: dbConnected ? 'live' : 'sandbox',
        configured: dbConnected,
        details: dbConnected ? 'Connected via Prisma' : 'Waiting for MongoDB connection',
      },
      {
        service: 'Cloudinary',
        mode: this.cloudinary.isConfigured() ? 'live' : 'sandbox',
        configured: this.cloudinary.isConfigured(),
        details: this.cloudinary.isConfigured()
          ? 'Cloudinary SDK configured'
          : 'Local /uploads sandbox storage active',
      },
      {
        service: 'Razorpay',
        mode:
          this.config.get('RAZORPAY_KEY_ID') && this.config.get('RAZORPAY_KEY_SECRET')
            ? 'live'
            : 'sandbox',
        configured: Boolean(
          this.config.get('RAZORPAY_KEY_ID') && this.config.get('RAZORPAY_KEY_SECRET'),
        ),
        details: 'Test/Sandbox adapter active until Razorpay credentials are supplied',
      },
      {
        service: 'Shipping (Shiprocket / Delhivery)',
        mode:
          this.config.get('SHIPROCKET_EMAIL') || this.config.get('DELHIVERY_API_TOKEN')
            ? 'live'
            : 'sandbox',
        configured: Boolean(
          this.config.get('SHIPROCKET_EMAIL') || this.config.get('DELHIVERY_API_TOKEN'),
        ),
        details: 'Simulated courier tracking flagged isSimulated=true when credentials unset',
      },
      {
        service: 'Email (SMTP)',
        mode:
          this.config.get('SMTP_HOST') &&
          this.config.get('SMTP_USER') &&
          this.config.get('SMTP_PASS')
            ? 'live'
            : 'sandbox',
        configured: Boolean(
          this.config.get('SMTP_HOST') &&
            this.config.get('SMTP_USER') &&
            this.config.get('SMTP_PASS'),
        ),
      },
      {
        service: 'SMS / OTP',
        mode:
          this.config.get<string>('MSG91_AUTH_KEY')?.trim() &&
          this.config.get<string>('MSG91_OTP_TEMPLATE_ID')?.trim()
            ? 'live'
            : 'sandbox',
        configured: Boolean(
          this.config.get<string>('MSG91_AUTH_KEY')?.trim() &&
            this.config.get<string>('MSG91_OTP_TEMPLATE_ID')?.trim(),
        ),
        details:
          'Live OTP delivery uses MSG91 when both the auth key and approved OTP template are configured.',
      },
      {
        service: 'Push (FCM)',
        mode: 'sandbox',
        configured: false,
      },
      {
        service: 'Sentry',
        mode: this.config.get('SENTRY_DSN') ? 'live' : 'sandbox',
        configured: Boolean(this.config.get('SENTRY_DSN')),
      },
    ];

    return {
      status: 'ok',
      service: 'qsh-store-api',
      timestamp: new Date().toISOString(),
      integrations,
    };
  }
}
