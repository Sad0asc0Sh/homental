import { randomBytes, randomInt, randomUUID, scryptSync } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import type { User } from '@prisma/client';
import { io, type Socket } from 'socket.io-client';
import { MAX_ERROR_MESSAGE_LENGTH } from '@common/filters/all-exceptions.filter';
import { REQUEST_JSON_LIMITS } from '@common/validation/json-limits';
import { PrismaService } from '@infra/prisma/prisma.service';
import { SOCKET_MESSAGE_LIMIT_BYTES } from '@infra/realtime/realtime-io.adapter';
import { RealtimeEvent, RealtimeService } from '@infra/realtime/realtime.service';
import { TokensService, type TokenPair } from '@modules/auth/tokens.service';
import { WalletEscrowService } from '@modules/wallet-escrow/wallet-escrow.service';
import { bootstrap } from '../src/bootstrap/bootstrap';
import { HTTP_BODY_LIMIT_BYTES } from '../src/bootstrap/request-validation';

const databaseUrl = process.env['PHASE13A_TEST_DATABASE_URL'];
const describePostgres = databaseUrl ? describe : describe.skip;
const allowedOrigin = 'https://customer.example.invalid';
const phoneFixture = () => '+989' + randomInt(100_000_000, 999_999_999);
const coordinates = { lat: 36.30, lng: 59.60 };

function errorMessage(body: unknown): string {
  if (!body || typeof body !== 'object' || !('message' in body) || typeof body.message !== 'string') {
    throw new Error('Expected a structured error response');
  }
  return body.message;
}

// Fixtures live in the disposable database provisioned for this suite.
describePostgres('Phase 13A production boundaries', () => {
  let app: INestApplication;
  let replica: INestApplication;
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

  function socketFor(token?: string, origin = allowedOrigin, host = base) {
    const socket = io(host + '/dispatch', {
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
      APP_ENV: 'production',
      DATABASE_URL: databaseUrl,
      REDIS_URL: process.env['PHASE11B_TEST_REDIS_URL'],
      CORS_ORIGINS: allowedOrigin,
      TRUST_PROXY: '127.0.0.1',
      JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
      JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
      OTP_DEV_ECHO: 'false',
      ALLOW_STAGING_PROVIDERS: 'false',
      ENABLE_SWAGGER: undefined,
    });
    app = await bootstrap();
    app.useLogger(false);
    await app.listen(0, '127.0.0.1');
    base = await app.getUrl();
    replica = await bootstrap();
    replica.useLogger(false);
    await replica.listen(0, '127.0.0.1');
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
      await replica?.close();
    } finally {
      jest.restoreAllMocks();
    }
  });

  it('checks PostgreSQL, PostGIS and Redis via the API health route', async () => {
    const health = await fetch(base + '/health');
    expect(health.status).toBe(200);
    expect(await health.json()).toMatchObject({ healthy: true, postgres: { healthy: true }, redis: { healthy: true } });
  });

  it('keeps the docs disabled by default', async () => {
    expect((await fetch(base + '/docs', { redirect: 'manual' })).status).toBe(404);
  });

  it('returns a bounded 413 for bodies above the HTTP limit and stays healthy', async () => {
    const response = await request('/advisor/evaluate', undefined, { locationType: 'APARTMENT', note: 'x'.repeat(HTTP_BODY_LIMIT_BYTES) });
    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({ statusCode: 413, path: '/api/v1/advisor/evaluate' });
    expect((await fetch(base + '/health')).status).toBe(200);
  });

  it('rejects oversized collections and excessive nesting before DTO transformation', async () => {
    let nested: Record<string, unknown> = {};
    for (let level = 0; level <= REQUEST_JSON_LIMITS.depth; level++) nested = { fixture: nested };
    for (const buildingContext of [
      nested,
      { fixtures: Array.from({ length: REQUEST_JSON_LIMITS.entries + 1 }, () => 0) },
    ]) {
      const response = await request('/advisor/evaluate', undefined, { locationType: 'APARTMENT', buildingContext });
      expect(response.status).toBe(413);
      expect(await response.json()).toMatchObject({ statusCode: 413 });
    }
    expect((await fetch(base + '/health')).status).toBe(200);
  });

  it('normalizes malformed and over-nested form bodies without reflecting their content', async () => {
    const path = base + '/api/v1/advisor/evaluate';
    const marker = 'private-parser-fixture';
    const invalid = await fetch(path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"fixture":' + marker + '}',
    });
    expect(invalid.status).toBe(400);
    expect(await invalid.text()).not.toContain(marker);

    const form = new URLSearchParams([['buildingContext' + '[field]'.repeat(REQUEST_JSON_LIMITS.depth + 1), 'test']]);
    const oversized = await fetch(path, { method: 'POST', body: form });
    expect(oversized.status).toBe(413);
    expect(await oversized.json()).toMatchObject({ statusCode: 413 });
  });

  it('rejects invalid admin configuration with bounded errors and leaves it unchanged', async () => {
    const admin = await db.user.create({ data: { phone: phoneFixture(), role: 'SUPER_ADMIN', status: 'ACTIVE' } });
    const { accessToken } = await app.get(TokensService).issueTokenPair(admin);
    const key = 'pricing.bundleDiscount';
    const initial = await db.platformConfig.findUnique({ where: { key } });
    const longUnknownKey = 'field'.repeat(MAX_ERROR_MESSAGE_LENGTH);
    const result = await request('/admin/platform-config/' + key, accessToken, {
      value: {
        tiers: Array.from({ length: 17 }, () => ({ minServices: 1, percent: -1 })),
        [longUnknownKey]: true,
      },
    }, 'PATCH');
    expect(result.status).toBe(400);
    const body = await result.json();
    expect(body).toMatchObject({ statusCode: 400, message: expect.stringContaining('tiers.0.minServices') });
    expect(errorMessage(body).length).toBeLessThanOrEqual(MAX_ERROR_MESSAGE_LENGTH);
    expect(errorMessage(body)).not.toContain('tiers.16');

    const longError = await request('/admin/platform-config/' + key, accessToken, {
      value: { tiers: [{ minServices: 2, percent: 6 }], [longUnknownKey]: true },
    }, 'PATCH');
    expect(longError.status).toBe(400);
    expect(errorMessage(await longError.json())).toHaveLength(MAX_ERROR_MESSAGE_LENGTH);
    const unknownKey = await request('/admin/platform-config/toString', accessToken, {
      value: {},
    }, 'PATCH');
    expect(unknownKey.status).toBe(400);
    expect(await db.platformConfig.findUnique({ where: { key } })).toEqual(initial);
    expect((await fetch(base + '/health')).status).toBe(200);
  });

  it('advertises the bounded Socket.IO message size during a real handshake', async () => {
    const handshake = await fetch(base + '/socket.io/?EIO=4&transport=polling', {
      headers: { Origin: allowedOrigin },
    });
    expect(handshake.status).toBe(200);
    const packet = await handshake.text();
    expect(packet.startsWith('0')).toBe(true);
    expect(JSON.parse(packet.slice(1))).toMatchObject({ maxPayload: SOCKET_MESSAGE_LIMIT_BYTES });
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
    const active = await app.get(TokensService).issueTokenPair(customer);
    await expect(connect(socketFor(active.accessToken, 'https://other.example.invalid'))).rejects.toThrow();
    await expect(connect(socketFor(otherTokens.refreshToken))).rejects.toThrow('Unauthorized');
    await expect(connect(socketFor())).rejects.toThrow('Unauthorized');

    const owner = socketFor(active.accessToken, allowedOrigin, await replica.getUrl());
    const outsider = socketFor(otherTokens.accessToken);
    await Promise.all([connect(owner), connect(outsider)]);
    await expect(joinOrder(owner)).resolves.toMatchObject({ joined: true });
    await expect(joinOrder(outsider)).resolves.toMatchObject({ joined: false });
    const received = new Promise((resolve) => owner.once(RealtimeEvent.ORDER_SEARCHING, resolve));
    app.get(RealtimeService).emitToOrder(orderId, RealtimeEvent.ORDER_SEARCHING, { orderId });
    await expect(received).resolves.toEqual({ orderId });
    const direct = new Promise((resolve) => owner.once(RealtimeEvent.EXPERT_ASSIGNED, resolve));
    app.get(RealtimeService).emitToUser(customer.id, RealtimeEvent.EXPERT_ASSIGNED, { orderId, amount: 51n });
    await expect(direct).resolves.toEqual({ orderId, amount: '51' });
  });

  it('shares strict OTP request and verification IP budgets between replicas and route aliases', async () => {
    const host = await replica.getUrl();
    const segment = randomInt(1, 240);
    const post = (target: string, path: string, ip: string) => fetch(target + '/api/v1/auth/' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip }, body: '{}',
    });
    for (const [kind, limit] of [['request', 10], ['verify', 20]] as const) {
      const ip = `198.51.100.${segment}`;
      for (let used = 0; used < limit; used += 1) expect((await post(base, `otp/${kind}`, ip)).status).toBe(400);
      const limited = await post(host, `${kind}-otp`, ip);
      expect(limited.status).toBe(429);
      expect(Number(limited.headers.get('Retry-After'))).toBeGreaterThan(0);
      expect((await post(host, `${kind}-otp`, `203.0.113.${segment}`)).status).toBe(400);
    }
  });

  it('disconnects revoked sockets on other replicas and rejects a revoked session handshake', async () => {
    const tokens = app.get(TokensService);
    const first = await tokens.issueTokenPair(customer);
    const second = await tokens.issueTokenPair(customer);
    const host = await replica.getUrl();
    const signedOut = socketFor(first.accessToken, allowedOrigin, host);
    const other = socketFor(second.accessToken, allowedOrigin, host);
    await Promise.all([connect(signedOut), connect(other)]);
    const ended = new Promise((resolve) => signedOut.once('disconnect', resolve));
    expect((await request('/auth/logout', first.accessToken, { refreshToken: first.refreshToken })).status).toBe(200);
    await expect(ended).resolves.toBe('io server disconnect');
    expect(other.connected).toBe(true);
    await expect(connect(socketFor(first.accessToken, allowedOrigin, host))).rejects.toThrow('Unauthorized');

    const allEnded = new Promise((resolve) => other.once('disconnect', resolve));
    expect((await request('/auth/refresh', undefined, { refreshToken: first.refreshToken })).status).toBe(401);
    await expect(allEnded).resolves.toBe('io server disconnect');
    expect(await db.refreshSession.count({ where: { userId: customer.id, revokedAt: null } })).toBe(0);
  });
});
