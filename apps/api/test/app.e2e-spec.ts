import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('QSH Store API HTTP Security & Pipeline (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    process.env.SKIP_DB_CONNECT = 'true';

    const mockPrisma = {
      $connect: jest.fn(),
      $disconnect: jest.fn(),
      $runCommandRaw: jest.fn().mockRejectedValue(new Error('offline')),
      authSession: { findUnique: jest.fn() },
    };

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .compile();

    app = moduleFixture.createNestApplication();
    app.use(cookieParser('test-cookie-secret'));
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health reports integration modes cleanly', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.service).toBe('qsh-store-api');
    expect(Array.isArray(res.body.data.integrations)).toBe(true);
    expect(res.body.data.integrations[0].service).toBe('MongoDB');
  });

  it('blocks unauthenticated access to protected customer and admin endpoints', async () => {
    await request(app.getHttpServer()).get('/api/v1/cart').expect(401);
    await request(app.getHttpServer()).get('/api/v1/admin/dashboard').expect(401);
  });

  it('validates registration DTO and rejects invalid mobile/password', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'A',
        email: 'bad-email',
        mobile: '12345',
        password: 'weak',
      })
      .expect(400);

    expect(res.body.success).toBe(false);
  });
});
