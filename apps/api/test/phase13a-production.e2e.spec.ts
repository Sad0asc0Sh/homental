import { randomBytes, randomInt, randomUUID, scryptSync } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import type { User } from '@prisma/client';
import { io, type Socket } from 'socket.io-client';
import { PrismaService } from '@infra/prisma/prisma.service';
import { RealtimeEvent, RealtimeService } from '@infra/realtime/realtime.service';
import { TokensService, type TokenPair } from '@modules/auth/tokens.service';
import { WalletEscrowService } from '@modules/wallet-escrow/wallet-escrow.service';
import { bootstrap } from '../src/bootstrap/bootstrap';

const databaseUrl = process.env['PHASE13A_TEST_DATABASE_URL'];
const describePostgres = databaseUrl ? describe : describe.skip;
const allowedOrigin = 'https://customer.example.invalid';
const phoneFixture = () => '+989' + randomInt(100_000_000, 999_999_999);
const coordinates = { lat: 36.30, lng: 59.60 };

// Fixtures live in the disposable database provisioned for this suite.
describePostgres('Phase 13A production boundaries', () => {
  let app: INestApplication;
  let db: PrismaService;
  let base: string;
  let customer: User;
  let technician: User;
  let customerTokens: TokenPair;
  let technicianTokens: TokenPair;
  let propertyId: string;
  let orderId: string;
  const sockets = new Set<Socket>();

  function request(path: string, token?: string, body?: object, method = body ? 'POST' : 'GET') {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = 'Bearer ' + token;
    return fetch(base + '/api/v1' + path, { method, headers, body: JSON.stringify(body) });
  }

  function socketFor(token?: string, origin = allowedOrigin) {
    const socket = io(base + '/dispatch', {
      transports: ['websocket'], reconnection: false, timeout: 3000, forceNew: true, autoConnect: false,
      auth: { token }, extraHeaders: { Origin: origin },
    });
    sockets.add(socket);
    return socket;
  }

  function connect(socket: Socket) {
    return new Promise<void>((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
      socket.connect();
    });
  }

  function joinOrder(socket: Socket) {
    return new Promise<{ joined: boolean }>((resolve) => {
      socket.once('join_order', resolve);
      socket.emit('join_order', { orderId });
    });
  }

  beforeAll(async () => {
    jest.replaceProperty(process, 'env', {
      ...process.env,
      NODE_ENV: 'production',
      DATABASE_URL: databaseUrl,
      REDIS_URL: process.env['PHASE11B_TEST_REDIS_URL'],
      CORS_ORIGINS: allowedOrigin,
      JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
      JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
      OTP_DEV_ECHO: 'false',
    });
    app = await bootstrap();
    app.useLogger(false);
    await app.listen(0, '127.0.0.1');
    base = await app.getUrl();
    db = app.get(PrismaService);
    const city = await db.city.create({
      data: { slug: randomUUID(), nameFa: 'شهر آزمون', nameEn: 'Fixture City', centerLat: coordinates.lat, centerLng: coordinates.lng },
    });
    const branch = await db.branch.create({
      data: { code: randomUUID(), cityId: city.id, nameFa: 'شعبه آزمون', addressFa: 'نشانی آزمون', ...coordinates },
    });
    customer = await db.user.create({ data: { phone: phoneFixture(), role: 'CUSTOMER', status: 'ACTIVE' } });
    technician = await db.user.create({ data: { phone: phoneFixture(), role: 'TECHNICIAN', status: 'ACTIVE' } });
    const profile = await db.customerProfile.create({ data: { userId: customer.id } });
    const address = await db.address.create({
      data: { customerId: profile.id, cityId: city.id, titleFa: 'خانه آزمون', fullAddressFa: 'نشانی آزمون', locationType: 'APARTMENT', ...coordinates },
    });
    propertyId = (await db.customerProperty.create({
      data: { userId: customer.id, cityId: city.id, title: 'ملک آزمون', address: 'نشانی آزمون', propertyType: 'RESIDENTIAL', ...coordinates },
    })).id;
    orderId = (await db.serviceOrder.create({
      data: {
        customerId: customer.id, technicianId: technician.id, branchId: branch.id, propertyId,
        addressId: address.id, orderNumber: randomUUID(), locationType: 'APARTMENT', state: 'IN_PROGRESS',
        supplyMode: 'INSTALL_ONLY', ...coordinates,
      },
    })).id;
    await db.wallet.create({ data: { ownerType: 'CUSTOMER', ownerId: customer.id, balance: 123n } });
    const tokens = app.get(TokensService);
    customerTokens = await tokens.issueTokenPair(customer);
    technicianTokens = await tokens.issueTokenPair(technician);
  }, 20_000);

  afterAll(async () => {
    for (const socket of sockets) socket.disconnect();
    try {
      await app?.close();
    } finally {
      jest.restoreAllMocks();
    }
  });

  it('checks PostgreSQL, PostGIS and Redis via the API health route', async () => {
    const health = await fetch(base + '/health');
    expect(health.status).toBe(200);
    expect(await health.json()).toMatchObject({ healthy: true, postgres: { healthy: true }, redis: { healthy: true } });
  });

  it('blocks login and handover SMS without recording an OTP or changing the order', async () => {
    const phone = phoneFixture();
    const login = await request('/auth/otp/request', undefined, { phone });
    expect(login.status).toBe(503);
    expect(await login.json()).not.toHaveProperty('devCode');
    expect(await db.otpCode.count({ where: { phone } })).toBe(0);

    const handover = await request('/orders/' + orderId + '/request-handover', technicianTokens.accessToken, {
      defaultPasswordsChanged: true, technicianAccessRevoked: true,
    });
    expect(handover.status).toBe(503);
    expect(await db.serviceOrder.findUniqueOrThrow({ where: { id: orderId } })).toMatchObject({
      state: 'IN_PROGRESS', handoverOtpHash: null, privacyChecklistSignedAt: null,
    });
    expect(await db.orderStateTransition.count({ where: { orderId } })).toBe(0);
    expect(await db.notification.count({ where: { userId: customer.id, type: 'HANDOVER_OTP' } })).toBe(0);
  });

  it('keeps wallet balances and the ledger unchanged when the public payment stub is unavailable', async () => {
    const result = await request('/wallet/topup', customerTokens.accessToken, { amount: '500', idempotencyKey: randomUUID() });
    expect(result.status).toBe(503);
    const wallet = await db.wallet.findUniqueOrThrow({ where: { ownerType_ownerId: { ownerType: 'CUSTOMER', ownerId: customer.id } } });
    expect(wallet.balance).toBe(123n);
    expect(await db.walletTransaction.count({ where: { walletId: wallet.id } })).toBe(0);
  });

  it('blocks production presign and finalization without creating or enabling an asset', async () => {
    const path = '/properties/' + propertyId + '/media';
    const descriptor = { kind: 'PHOTO' as const, mimeType: 'image/jpeg', sizeBytes: 1024n };
    const presign = await request(path + '/presign', customerTokens.accessToken, { ...descriptor, sizeBytes: 1024 });
    expect(presign.status).toBe(503);
    expect(await presign.json()).not.toHaveProperty('uploadUrl');
    expect(await db.propertyMediaAsset.count({ where: { propertyId } })).toBe(0);
    const pending = await db.propertyMediaAsset.create({
      data: { ...descriptor, propertyId, uploadedByUserId: customer.id, storageKey: randomUUID(), status: 'PENDING_UPLOAD' },
    });
    const complete = await request(path + '/' + pending.id + '/complete', customerTokens.accessToken, {});
    expect(complete.status).toBe(503);
    expect(await db.propertyMediaAsset.findUniqueOrThrow({ where: { id: pending.id } })).toMatchObject({
      status: 'PENDING_UPLOAD', publicUrl: null,
    });
  });

  it('validates property text and coordinates before Prisma receives an update', async () => {
    const path = '/properties/' + propertyId;
    for (const body of [{ title: null }, { address: '     ' }, { lat: '' }, { lng: true }, { lat: null }, { lat: 91 }]) {
      expect((await request(path, customerTokens.accessToken, body, 'PATCH')).status).toBe(400);
    }
    expect((await request(path, customerTokens.accessToken, { lat: '36.31' }, 'PATCH')).status).toBe(200);
  });

  it('uses the exact same posting for concurrent same-key top-up requests to the ledger', async () => {
    const wallet = await db.wallet.create({ data: { ownerType: 'CUSTOMER', ownerId: randomUUID() } });
    const service = app.get(WalletEscrowService);
    const input = { ownerId: wallet.ownerId, ownerType: 'CUSTOMER' as const, amount: 777n, idempotencyKey: randomUUID() };
    const postings = await Promise.all([service.topUp(input), service.topUp(input)]);
    expect(postings[0].id).toBe(postings[1].id);
    expect(await db.wallet.findUniqueOrThrow({ where: { id: wallet.id } })).toMatchObject({ balance: 777n });
    expect(await db.walletTransaction.count({ where: { walletId: wallet.id } })).toBe(1);
  });

  it('allows only one of two concurrent holds against an insufficient combined wallet balance', async () => {
    const order = await db.serviceOrder.findUniqueOrThrow({ where: { id: orderId } });
    const other = await db.serviceOrder.create({
      data: {
        orderNumber: randomUUID(), customerId: customer.id, addressId: order.addressId, locationType: order.locationType,
      },
    });
    const ledger = app.get(WalletEscrowService);
    const holds = await Promise.allSettled([order.id, other.id].map((id) =>
      ledger.holdEscrow({ orderId: id, customerUserId: customer.id, amount: 100n, idempotencyKey: randomUUID() })));
    expect(holds.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    const wallet = await db.wallet.findUniqueOrThrow({ where: { ownerType_ownerId: { ownerType: 'CUSTOMER', ownerId: customer.id } } });
    expect(wallet).toMatchObject({ balance: 23n, heldInEscrow: 100n });
    expect(await db.walletTransaction.count({ where: { walletId: wallet.id, type: 'ESCROW_HOLD' } })).toBe(1);
  });

  it('counts parallel incorrect OTP attempts and refuses an older unexpired code', async () => {
    const phone = phoneFixture();
    const salt = randomBytes(16).toString('hex');
    const hash = (code: string) => salt + ':' + scryptSync(code, salt, 32).toString('hex');
    const olderCode = String(randomInt(100_000, 899_999));
    const currentCode = String(Number(olderCode) + 1);
    const expiresAt = new Date(Date.now() + 120_000);
    await db.otpCode.create({
      data: { phone, expiresAt, codeHash: hash(olderCode), purpose: 'LOGIN', createdAt: new Date(Date.now() - 60_000) },
    });
    const latest = await db.otpCode.create({ data: { phone, expiresAt, codeHash: hash(currentCode), purpose: 'LOGIN' } });
    const attempts = await Promise.all(Array.from({ length: 4 }, () =>
      request('/auth/otp/verify', undefined, { phone, code: '000000' })));
    expect(attempts.map(({ status }) => status)).toEqual([400, 400, 400, 400]);
    expect((await db.otpCode.findUniqueOrThrow({ where: { id: latest.id } })).attempts).toBe(4);
    expect((await request('/auth/otp/verify', undefined, { phone, code: currentCode })).status).toBe(200);
    expect((await request('/auth/otp/verify', undefined, { phone, code: olderCode })).status).toBe(400);
  });

  it('rotates a refresh session once and revokes replacements after concurrent reuse', async () => {
    const { refreshToken } = await app.get(TokensService).issueTokenPair(customer);
    const responses = await Promise.all([
      request('/auth/refresh', undefined, { refreshToken }),
      request('/auth/refresh', undefined, { refreshToken }),
    ]);
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 401]);
    expect(await db.refreshSession.count({ where: { userId: customer.id, revokedAt: null } })).toBe(0);
  });

  it('enforces allowed origins, access JWTs, and order ownership on real sockets', async () => {
    const other = await db.user.create({ data: { phone: phoneFixture(), role: 'CUSTOMER', status: 'ACTIVE' } });
    const otherTokens = await app.get(TokensService).issueTokenPair(other);
    expect((await request('/wallet/me', otherTokens.refreshToken)).status).toBe(401);
    await expect(connect(socketFor(customerTokens.accessToken, 'https://other.example.invalid'))).rejects.toThrow();
    await expect(connect(socketFor(otherTokens.refreshToken))).rejects.toThrow('Unauthorized');
    await expect(connect(socketFor())).rejects.toThrow('Unauthorized');

    const owner = socketFor(customerTokens.accessToken);
    const outsider = socketFor(otherTokens.accessToken);
    await Promise.all([connect(owner), connect(outsider)]);
    await expect(joinOrder(owner)).resolves.toMatchObject({ joined: true });
    await expect(joinOrder(outsider)).resolves.toMatchObject({ joined: false });
    const received = new Promise((resolve) => owner.once(RealtimeEvent.ORDER_SEARCHING, resolve));
    app.get(RealtimeService).emitToOrder(orderId, RealtimeEvent.ORDER_SEARCHING, { orderId });
    await expect(received).resolves.toEqual({ orderId });
  });
});
