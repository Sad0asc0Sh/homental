import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import type { AuthSession } from '@modules/auth/auth.service';
import type { OtpRequestResult } from '@modules/auth/otp.service';
import { TokensService } from '@modules/auth/tokens.service';
import { bootstrapEssentials } from '../prisma/bootstrap-prod';
import { bootstrap } from '../src/bootstrap/bootstrap';

const url = process.env['PILOT_TEST_DATABASE_URL'];
const describePostgres = url ? describe : describe.skip;
const phone = () => '+989' + randomInt(100_000_000, 999_999_999);

describePostgres('Staging providers and non-demo bootstrap', () => {
  const db = new PrismaClient({ datasourceUrl: url });
  const adminPhone = phone();
  let app: INestApplication;

  beforeAll(async () => {
    jest.replaceProperty(process, 'env', {
      ...process.env,
      NODE_ENV: 'production', APP_ENV: 'staging', ALLOW_STAGING_PROVIDERS: 'true', OTP_DEV_ECHO: 'true',
      DATABASE_URL: url, REDIS_URL: process.env['PHASE11B_TEST_REDIS_URL'],
      CORS_ORIGINS: 'https://staging.example.invalid', ENABLE_SWAGGER: undefined,
      JWT_ACCESS_SECRET: randomBytes(32).toString('hex'), JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
    });
    await bootstrapEssentials(db, adminPhone);
    app = await bootstrap();
    app.useLogger(false);
    await app.listen(0, '127.0.0.1');
  }, 20_000);

  afterAll(async () => {
    try {
      await app?.close();
      await db.$disconnect();
    } finally {
      jest.restoreAllMocks();
    }
  });

  async function post(path: string, body: object, token?: string) {
    return fetch(await app.getUrl() + '/api/v1' + path, {
      method: 'POST', headers: {
        'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}),
      }, body: JSON.stringify(body),
    });
  }

  it('provisions essentials only, preserves edits, and creates the first administrator once', async () => {
    const admin = await db.user.findUniqueOrThrow({ where: { phone: adminPhone } });
    expect(admin).toMatchObject({ role: 'SUPER_ADMIN', status: 'ACTIVE' });
    await db.serviceDefinition.update({ where: { key: 'CCTV' }, data: { titleFa: 'سرویس آزمون' } });
    await bootstrapEssentials(db, phone());
    expect(await db.user.count()).toBe(1);
    expect(await db.city.count()).toBe(0);
    expect(await db.sellerProfile.count()).toBe(0);
    expect(await db.wallet.findMany()).toEqual([expect.objectContaining({ ownerType: 'PLATFORM', balance: 0n })]);
    expect(await db.platformConfig.count()).toBeGreaterThan(0);
    expect(await db.serviceDefinition.count()).toBe(4);
    expect(await db.serviceDefinition.findUnique({ where: { key: 'CCTV' } })).toMatchObject({ titleFa: 'سرویس آزمون' });
  });

  it('allows staging docs, OTP login, wallet top-up, and media presign and completion', async () => {
    const docs = await fetch(await app.getUrl() + '/docs');
    expect(docs.status).toBe(200);
    const customerPhone = phone();
    const request = await post('/auth/otp/request', { phone: customerPhone });
    expect(request.status).toBe(200);
    const { devCode } = await request.json() as OtpRequestResult;
    expect(devCode).toMatch(/^\d{6}$/);
    const verify = await post('/auth/otp/verify', { phone: customerPhone, code: devCode });
    expect(verify.status).toBe(200);
    const { accessToken, user } = await verify.json() as AuthSession;
    const topup = await post('/wallet/topup', { amount: '500', idempotencyKey: randomUUID() }, accessToken);
    expect(topup.status).toBe(201);
    expect(await db.wallet.findFirst({ where: { ownerId: user.id } })).toMatchObject({ balance: 500n });

    const coordinates = { lat: 36.3, lng: 59.6 };
    const city = await db.city.create({ data: {
      slug: randomUUID(), nameFa: 'شهر آزمون', nameEn: 'Fixture', centerLat: coordinates.lat, centerLng: coordinates.lng,
    } });
    const property = await db.customerProperty.create({ data: {
      userId: user.id, cityId: city.id, title: 'ملک آزمون', address: 'نشانی آزمون', propertyType: 'RESIDENTIAL', ...coordinates,
    } });
    const media = `/properties/${property.id}/media`;
    const presign = await post(`${media}/presign`, { kind: 'PHOTO', mimeType: 'image/jpeg', sizeBytes: 1024 }, accessToken);
    expect(presign.status).toBe(201);
    expect(await presign.json()).toMatchObject({ uploadUrl: expect.any(String) });
    const asset = await db.propertyMediaAsset.findFirstOrThrow({ where: { propertyId: property.id } });
    expect((await post(`${media}/${asset.id}/complete`, {}, accessToken)).ok).toBe(true);
    expect(await db.propertyMediaAsset.findUnique({ where: { id: asset.id } })).toMatchObject({ status: 'READY' });

    const technician = await db.user.create({ data: { phone: phone(), role: 'TECHNICIAN', status: 'ACTIVE' } });
    const technicianTokens = await app.get(TokensService).issueTokenPair(technician);
    const profile = await db.customerProfile.findUniqueOrThrow({ where: { userId: user.id } });
    const address = await db.address.create({ data: {
      customerId: profile.id, cityId: city.id, titleFa: 'خانه', fullAddressFa: 'نشانی آزمون', locationType: 'APARTMENT', ...coordinates,
    } });
    const order = await db.serviceOrder.create({ data: {
      customerId: user.id, technicianId: technician.id, addressId: address.id, orderNumber: randomUUID(),
      locationType: 'APARTMENT', state: 'IN_PROGRESS', supplyMode: 'INSTALL_ONLY', ...coordinates,
    } });
    const handover = await post(`/orders/${order.id}/request-handover`, {
      defaultPasswordsChanged: true, technicianAccessRevoked: true,
    }, technicianTokens.accessToken);
    expect(handover.ok).toBe(true);
    expect(await handover.json()).toMatchObject({ state: 'HANDOVER_OTP_PENDING', devHandoverOtp: expect.stringMatching(/^\d{6}$/) });
  });
});
