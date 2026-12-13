import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import { IntegrationModeStatus } from '@qsh/shared';
import { Public } from '../../common/decorators/auth.decorators';
import { CloudinaryService } from '../../common/services/cloudinary.service';
import { RedisService } from '../../common/services/redis.service';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('System Health & Integrations')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly cloudinary: CloudinaryService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Get()
  async getHealth() {
    let dbConnected = false;
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      dbConnected = true;
    } catch {
      dbConnected = false;
    }

    const integrations: IntegrationModeStatus[] = [
      {
        service: 'PostgreSQL',
        mode: dbConnected ? 'live' : 'sandbox',
        configured: dbConnected,
        details: dbConnected ? 'Connected via Prisma' : 'Waiting for PostgreSQL connection',
      },
      {
        service: 'Redis',
        mode: this.redis.getMode(),
        configured: this.redis.getMode() === 'live',
        details:
          this.redis.getMode() === 'live'
            ? 'Connected to Redis'
            : 'In-memory cache fallback active',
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
        service: 'Email / SMS / Push',
        mode: this.config.get('SMTP_HOST') || this.config.get('SMS_API_KEY') ? 'live' : 'sandbox',
        configured: Boolean(this.config.get('SMTP_HOST') || this.config.get('SMS_API_KEY')),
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
