import { ConfigService } from '@nestjs/config';
import { Msg91OtpService } from './msg91-otp.service';

describe('Msg91OtpService', () => {
  const configValues: Record<string, string> = {
    MSG91_AUTH_KEY: 'test-auth-key',
    MSG91_OTP_TEMPLATE_ID: 'test-template-id',
  };
  let service: Msg91OtpService;
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    const config = {
      get: (key: string) => configValues[key],
    } as ConfigService;
    service = new Msg91OtpService(config);
    fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ type: 'success' }),
    } as Response);
  });

  afterEach(() => {
    fetchMock.mockRestore();
  });

  it('sends a custom OTP using the configured MSG91 template', async () => {
    await service.sendOtp('+919876543210', '123456');

    const [requestUrl, requestInit] = fetchMock.mock.calls[0];
    const url = new URL(String(requestUrl));
    const headers = requestInit.headers as Record<string, string>;

    expect(url.origin + url.pathname).toBe('https://control.msg91.com/api/v5/otp');
    expect(url.searchParams.get('template_id')).toBe('test-template-id');
    expect(url.searchParams.get('mobile')).toBe('919876543210');
    expect(url.searchParams.get('otp')).toBe('123456');
    expect(url.searchParams.get('otp_expiry')).toBe('10');
    expect(headers.authkey).toBe('test-auth-key');
  });

  it('rejects provider responses that indicate delivery failure', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ type: 'error', message: 'Rejected' }),
    } as Response);

    await expect(service.sendOtp('+919876543210', '123456')).rejects.toThrow(
      'SMS delivery failed. Please try again later.',
    );
  });

  it('rejects invalid Indian mobile numbers without making a provider request', async () => {
    await expect(service.sendOtp('admin@example.com', '123456')).rejects.toThrow(
      'A valid Indian mobile number is required for SMS OTP.',
    );

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
