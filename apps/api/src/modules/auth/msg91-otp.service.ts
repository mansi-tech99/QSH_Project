import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class Msg91OtpService {
  private readonly logger = new Logger(Msg91OtpService.name);

  constructor(private readonly config: ConfigService) {}

  isConfigured(): boolean {
    return Boolean(
      this.config.get<string>('MSG91_AUTH_KEY')?.trim() &&
        this.config.get<string>('MSG91_OTP_TEMPLATE_ID')?.trim(),
    );
  }

  async sendOtp(mobile: string, code: string): Promise<void> {
    const authKey = this.config.get<string>('MSG91_AUTH_KEY')?.trim();
    const templateId = this.config.get<string>('MSG91_OTP_TEMPLATE_ID')?.trim();

    if (!authKey || !templateId) {
      throw new ServiceUnavailableException('MSG91 OTP delivery is not configured.');
    }

    const digits = mobile.replace(/\D/g, '');
    if (!/^91[6-9]\d{9}$/.test(digits)) {
      throw new ServiceUnavailableException('A valid Indian mobile number is required for SMS OTP.');
    }

    const url = new URL('https://control.msg91.com/api/v5/otp');
    url.searchParams.set('template_id', templateId);
    url.searchParams.set('mobile', digits);
    url.searchParams.set('otp', code);
    url.searchParams.set('otp_expiry', '10');

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          accept: 'application/json',
          authkey: authKey,
          'content-type': 'application/json',
        },
        body: JSON.stringify({}),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      this.logger.error('MSG91 OTP request failed before receiving a response.');
      throw new ServiceUnavailableException('SMS delivery failed. Please try again later.');
    }

    if (!response.ok) {
      this.logger.error(`MSG91 OTP request was rejected (HTTP ${response.status}).`);
      throw new ServiceUnavailableException('SMS delivery failed. Please try again later.');
    }

    let responseText: string;
    try {
      responseText = await response.text();
    } catch {
      this.logger.error('MSG91 OTP response could not be read.');
      throw new ServiceUnavailableException('SMS delivery failed. Please try again later.');
    }

    let responseBody: unknown;
    try {
      responseBody = JSON.parse(responseText);
    } catch {
      this.logger.error('MSG91 OTP response was not valid JSON.');
      throw new ServiceUnavailableException('SMS delivery failed. Please try again later.');
    }

    if (
      typeof responseBody !== 'object' ||
      responseBody === null ||
      !('type' in responseBody) ||
      typeof responseBody.type !== 'string' ||
      responseBody.type.toLowerCase() !== 'success'
    ) {
      this.logger.error(`MSG91 OTP request was rejected (HTTP ${response.status}).`);
      throw new ServiceUnavailableException('SMS delivery failed. Please try again later.');
    }
  }
}
