import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from './notifications.service';

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(() => ({ sendMail: jest.fn().mockResolvedValue(undefined) })),
}));

describe('NotificationsService OTP email', () => {
  const configValues: Record<string, string> = {
    SMTP_HOST: 'smtp.example.test',
    SMTP_PORT: '587',
    SMTP_USER: 'mailer@example.test',
    SMTP_PASS: 'test-password',
    SMTP_FROM: 'QSH Store <no-reply@example.test>',
  };
  let service: NotificationsService;
  let transport: nodemailer.Transporter;

  beforeEach(() => {
    jest.clearAllMocks();
    const config = {
      get: (key: string) => configValues[key],
    } as ConfigService;
    service = new NotificationsService({} as PrismaService, config);
    const createTransportMock =
      nodemailer.createTransport as jest.MockedFunction<typeof nodemailer.createTransport>;
    transport = createTransportMock.mock.results[0].value;
  });

  it('sends an OTP email with a text and HTML message', async () => {
    await service.sendOtpEmail('customer@example.com', '123456', 'LOGIN');

    expect(transport.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'QSH Store <no-reply@example.test>',
        to: 'customer@example.com',
        subject: 'Your QSH Store sign-in code',
        text: expect.stringContaining('123456'),
        html: expect.stringContaining('123456'),
      }),
    );
  });

  it('fails clearly when SMTP is not configured', async () => {
    const config = { get: (_key: string) => undefined } as ConfigService;
    const unconfiguredService = new NotificationsService({} as PrismaService, config);

    expect(unconfiguredService.isEmailConfigured()).toBe(false);
    await expect(
      unconfiguredService.sendOtpEmail('customer@example.com', '123456', 'LOGIN'),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('surfaces SMTP delivery failures', async () => {
    jest.mocked(transport.sendMail).mockRejectedValue(new Error('SMTP rejected recipient'));

    await expect(
      service.sendOtpEmail('customer@example.com', '123456', 'LOGIN'),
    ).rejects.toThrow('Email delivery failed. Please try again later.');
  });
});
