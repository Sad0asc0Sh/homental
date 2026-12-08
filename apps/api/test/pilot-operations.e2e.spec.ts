import { randomInt, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import type { OrderState, User, UserRole } from '@prisma/client';
import { PrismaService } from '@infra/prisma/prisma.service';
import { DISPATCH_OPERATIONS_KEY } from '@modules/admin-config/dispatch-operations-policy';
import { TokensService } from '@modules/auth/tokens.service';
import { DispatchSweeperService } from '@modules/security-services/dispatch/dispatch-sweeper.service';
import { PLATFORM_WALLET_OWNER_ID } from '@modules/wallet-escrow/wallet-escrow.constants';
import { WalletEscrowService } from '@modules/wallet-escrow/wallet-escrow.service';
import { bootstrapEssentials } from '../prisma/bootstrap-prod';
import { bootstrap } from '../src/bootstrap/bootstrap';

const databaseUrl = process.env['PILOT_OPERATIONS_TEST_DATABASE_URL'];
const describePostgres = databaseUrl ? describe : describe.skip;
const coordinates = { lat: 36.3, lng: 59.6 };
const phone = () => '+989' + randomInt(100_000_000, 999_999_999);
const syntheticIban = 'IR700120000000000000000000';

describePostgres('Pilot operations over HTTP on disposable PostGIS', () => {
  let app: INestApplication;
  let db: PrismaService;
  let base: string;
  let manager: User;
  let branchAdmin: User;
  let otherAdmin: User;
  let customer: User;
  let tech: User;
  let branchId: string;
  let cityId: string;
  let addressId: string;
  let definitionId: string;
  const accessTokens = new Map<string, string>();

  async function user(role: UserRole) {
    const record = await db.user.create({ data: { phone: phone(), role, status: 'ACTIVE' } });
    await authorize(record);
    return record;
  }

  async function authorize(record: User) {
    accessTokens.set(record.id, (await app.get(TokensService).issueTokenPair(record)).accessToken);
  }

  async function request<T = unknown>(actor: User, path: string, body?: object, method = body ? 'POST' : 'GET') {
    const result = await fetch(base + '/api/v1' + path, { method, headers: {
      Authorization: `Bearer ${accessTokens.get(actor.id)}`, 'Content-Type': 'application/json',
    }, body: body && JSON.stringify(body) });
    return { status: result.status, body: await result.json() as T };
  }

  beforeAll(async () => {
    jest.replaceProperty(process, 'env', { ...process.env,
      NODE_ENV: 'test', APP_ENV: 'staging', ALLOW_STAGING_PROVIDERS: 'true', OTP_DEV_ECHO: 'true',
      ENABLE_SWAGGER: 'false', CORS_ORIGINS: 'http://localhost:3001', DATABASE_URL: databaseUrl,
      REDIS_URL: process.env['PHASE11B_TEST_REDIS_URL'], JWT_ACCESS_SECRET: 'unit-test-operations-access-key-0123456789',
      JWT_REFRESH_SECRET: 'unit-test-operations-refresh-key-0123456789',
    });
    app = await bootstrap();
    app.useLogger(false);
    await app.listen(0, '127.0.0.1');
    base = await app.getUrl();
    db = app.get(PrismaService);
    await bootstrapEssentials(db);
    definitionId = (await db.serviceDefinition.findUniqueOrThrow({ where: { key: 'CCTV' } })).id;
    manager = await user('SUPER_ADMIN');
    branchAdmin = await user('BRANCH_ADMIN');
    otherAdmin = await user('BRANCH_ADMIN');
    customer = await user('CUSTOMER');
    tech = await user('TECHNICIAN');
    cityId = (await db.city.create({ data: {
      slug: randomUUID(), nameFa: 'شهر آزمون', nameEn: 'Fixture', centerLat: coordinates.lat, centerLng: coordinates.lng,
    } })).id;
    const branch = (adminId: string) => db.branch.create({ data: { cityId, adminId, code: randomUUID(), nameFa: 'شعبه آزمون', addressFa: 'نشانی آزمون', ...coordinates } });
    branchId = (await branch(branchAdmin.id)).id;
    await branch(otherAdmin.id);
    await db.technicianProfile.create({ data: { userId: tech.id, branchId, status: 'APPROVED', skills: ['CCTV'] } });
    const profile = await db.customerProfile.create({ data: { userId: customer.id } });
    addressId = (await db.address.create({ data: { cityId, customerId: profile.id, titleFa: 'خانه', fullAddressFa: 'نشانی آزمون', locationType: 'APARTMENT', ...coordinates } })).id;
    await db.wallet.createMany({ data: [
      { ownerType: 'TECHNICIAN', ownerId: tech.id }, { ownerType: 'CUSTOMER', ownerId: customer.id, balance: 100_000n },
      { ownerType: 'BRANCH', ownerId: branchId, branchId, balance: 500n },
    ] });
  }, 20_000);

  afterAll(async () => {
    try { await app?.close(); } finally { jest.restoreAllMocks(); }
  });

  async function orderFixture(state: OrderState, heldAmount: bigint, assignedAt?: Date) {
    return db.$transaction(async (tx) => {
      const order = await tx.serviceOrder.create({ data: {
        customerId: customer.id, technicianId: tech.id, branchId, addressId, assignedAt, orderNumber: randomUUID(),
        locationType: 'APARTMENT', supplyMode: 'INSTALL_ONLY', state, pricingVersion: 2, finalQuoteAmount: heldAmount,
        items: { create: { serviceDefinitionId: definitionId, config: {} } }, ...coordinates,
      } });
      const reserve = heldAmount * 500n / 10_000n;
      await tx.orderPriceRevision.create({ data: {
        orderId: order.id, revision: 1, pricingVersion: 2, status: 'FUNDED', policyVersion: 'test', bundleBps: 0,
        customerViewJson: {}, technicianTermsJson: { serialLineKeys: [] },
        internalSplitJson: { servicePackage: { price: heldAmount.toString(), reserve: reserve.toString(), commission: '0',
          technicianPackageNet: (heldAmount - reserve).toString(), freight: '0', allowance: '0' },
        shipments: [], meteredLabor: '0', total: heldAmount.toString(), offerVersions: {} },
      } });
      const hold = await app.get(WalletEscrowService).holdEscrow({ customerUserId: customer.id, orderId: order.id,
        amount: heldAmount, idempotencyKey: `escrow:hold:${order.id}` }, tx);
      await tx.escrowPosition.create({ data: { orderId: order.id, heldAmount, activeRevision: 1, payerWalletId: hold.walletId } });
      return order;
    });
  }

  const view = (id: string) => `/orders/${id}`;
  const ledger = (id: string) => db.walletTransaction.findMany({ where: { orderId: id, type: { not: 'ESCROW_HOLD' } } });

  it('caps the visit fee at funded escrow, honors a configured override and waives it after reassignment', async () => {
    await db.platformConfig.update({ where: { key: DISPATCH_OPERATIONS_KEY }, data: { value: { baseFeeToman: '500' } } });
    const enRoute = await orderFixture('ON_THE_WAY', 400n);
    expect(await request(customer, view(enRoute.id))).toMatchObject({ status: 200, body: { cancellationVisitFee: '400' } });
    expect((await request(customer, `${view(enRoute.id)}/cancel`, {})).status).toBe(201);
    expect(await ledger(enRoute.id)).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'TECHNICIAN_PAYOUT', amount: 400n }), expect.objectContaining({ type: 'ESCROW_RELEASE', amount: -400n }),
    ]));
    expect(await db.escrowPosition.findUnique({ where: { orderId: enRoute.id } })).toMatchObject({ status: 'SETTLED', settledAmount: 400n });

    await db.platformConfig.update({ where: { key: DISPATCH_OPERATIONS_KEY }, data: { value: { baseFeeToman: '500', cancellationVisitFeeToman: '100' } } });
    const inspecting = await orderFixture('INSPECTING', 400n);
    expect(await request(customer, view(inspecting.id))).toMatchObject({ status: 200, body: { cancellationVisitFee: '100' } });
    expect((await request(customer, `${view(inspecting.id)}/cancel`, {})).status).toBe(201);
    expect(await ledger(inspecting.id)).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'TECHNICIAN_PAYOUT', amount: 100n }), expect.objectContaining({ type: 'REFUND', amount: 300n }),
    ]));

    const noShow = await orderFixture('ON_THE_WAY', 400n);
    expect((await request(otherAdmin, `${view(noShow.id)}/branch-queue`, {})).status).toBe(404);
    expect((await request(branchAdmin, `${view(noShow.id)}/branch-queue`, {})).status).toBe(201);
    expect(await db.serviceOrder.findUnique({ where: { id: noShow.id } })).toMatchObject({ technicianId: null, state: 'BRANCH_QUEUE' });
    expect((await request(customer, `${view(noShow.id)}/cancel`, {})).status).toBe(201);
    expect(await ledger(noShow.id)).toEqual([expect.objectContaining({ type: 'REFUND', amount: 400n })]);
  });

  it('scopes dispute resolution, rejects invalid allocations and settles one audited cancellation atomically', async () => {
    const order = await orderFixture('IN_PROGRESS', 1000n);
    const path = view(order.id);
    const resolution = { outcome: 'CANCELLED', resolutionNoteFa: 'توافق طرفین ثبت شد.', technicianPayout: '250' };
    expect((await request(customer, `${path}/dispute`, { reasonFa: 'درخواست بررسی دامنه کار' })).status).toBe(201);
    expect(await request(manager, '/orders?state=DISPUTED')).toMatchObject({ status: 200, body: { items: [expect.objectContaining({ id: order.id })] } });
    expect((await request(customer, `${path}/cancel`, {})).status).toBe(409);
    expect((await request(customer, `${path}/resolve-dispute`, resolution)).status).toBe(403);
    expect((await request(otherAdmin, `${path}/resolve-dispute`, resolution)).status).toBe(404);
    expect((await request(branchAdmin, `${path}/resolve-dispute`, { ...resolution, resolutionNoteFa: '  ' })).status).toBe(400);
    expect((await request(branchAdmin, `${path}/resolve-dispute`, { ...resolution, technicianPayout: '1001' })).status).toBe(400);
    expect(await ledger(order.id)).toEqual([]);

    const close = () => request(branchAdmin, `${path}/resolve-dispute`, resolution);
    const results = await Promise.all([close(), close()]);
    expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(results.find(({ status }) => status === 201)?.body).toMatchObject({ state: 'CANCELLED', refunded: '750', technicianPayout: '250' });
    expect(await db.orderStateTransition.findMany({ where: { orderId: order.id, toState: 'CANCELLED' } })).toEqual([
      expect.objectContaining({ fromState: 'DISPUTED', actorUserId: branchAdmin.id, reason: resolution.resolutionNoteFa,
        metadata: { resolutionNoteFa: resolution.resolutionNoteFa, technicianPayout: '250', refunded: '750' } }),
    ]);
    expect((await ledger(order.id)).map(({ amount }) => amount).sort()).toEqual([-250n, 250n, 750n]);

    const fullRefund = await orderFixture('HANDOVER_OTP_PENDING', 500n);
    expect((await request(tech, `${view(fullRefund.id)}/dispute`, { reasonFa: 'درخواست بررسی تحویل' })).status).toBe(201);
    expect(await request(manager, `${view(fullRefund.id)}/resolve-dispute`, { outcome: 'CANCELLED', resolutionNoteFa: 'بازگشت کامل وجه' }))
      .toMatchObject({ status: 201, body: { refunded: '500', technicianPayout: '0' } });
    expect(await ledger(fullRefund.id)).toEqual([expect.objectContaining({ type: 'REFUND', amount: 500n })]);
  });

  it('requires handover evidence and funds the exact service-package reserve on disputed completion', async () => {
    const order = await orderFixture('IN_PROGRESS', 4000n);
    const path = view(order.id);
    expect((await request(customer, `${path}/dispute`, { reasonFa: 'رسیدگی به تحویل' })).status).toBe(201);
    const resolve = (handoverOtp: string) => request(branchAdmin, `${path}/resolve-dispute`, {
      outcome: 'COMPLETED_WARRANTY_ACTIVE', resolutionNoteFa: 'تأیید مشتری و حل اختلاف', handoverOtp,
    });
    expect((await resolve('000000')).status).toBe(400);
    const prep = await request<{ devHandoverOtp: string }>(tech, `${path}/request-handover`, { defaultPasswordsChanged: true, technicianAccessRevoked: true });
    expect(prep).toMatchObject({ status: 201, body: { state: 'DISPUTED', devHandoverOtp: expect.stringMatching(/^\d{6}$/) } });
    expect((await resolve(prep.body.devHandoverOtp === '000000' ? '999999' : '000000')).status).toBe(400);
    expect(await db.serviceOrder.findUnique({ where: { id: order.id } })).toMatchObject({ state: 'DISPUTED', handoverAttempts: 1 });
    const done = await resolve(prep.body.devHandoverOtp);
    expect(done).toMatchObject({ status: 201, body: { state: 'COMPLETED_WARRANTY_ACTIVE', warrantyPolicyNumber: expect.any(String) } });
    expect(done.body).not.toHaveProperty('guaranteedNetPayout');
    expect(await db.warranty.findUnique({ where: { orderId: order.id } })).toMatchObject({ status: 'ACTIVE', warrantyReserveAmount: 200n });
    expect(await ledger(order.id)).toEqual(expect.arrayContaining([expect.objectContaining({ type: 'WARRANTY_RESERVE', amount: 200n })]));
  });

  it('requeues only overdue assignments and records one notification and transition on repeat sweeps', async () => {
    await db.platformConfig.update({ where: { key: DISPATCH_OPERATIONS_KEY }, data: { value: { assignedTimeoutMinutes: 2 } } });
    const stale = await orderFixture('EXPERT_ASSIGNED', 200n, new Date(Date.now() - 180_000));
    const fresh = await orderFixture('EXPERT_ASSIGNED', 200n, new Date());
    const sweeper = app.get(DispatchSweeperService);
    await sweeper.expireStaleOffers();
    await sweeper.expireStaleOffers();
    expect(await db.serviceOrder.findUnique({ where: { id: fresh.id } })).toMatchObject({ state: 'EXPERT_ASSIGNED', technicianId: tech.id });
    expect(await db.serviceOrder.findUnique({ where: { id: stale.id } })).toMatchObject({ state: 'BRANCH_QUEUE', technicianId: null, assignedAt: null });
    expect(await db.orderStateTransition.count({ where: { orderId: stale.id, toState: 'BRANCH_QUEUE' } })).toBe(1);
    expect(await db.notification.count({ where: { userId: branchAdmin.id, data: { path: ['orderId'], equals: stale.id } } })).toBe(1);
  });

  it('holds withdrawals once, prevents concurrent overspend and refunds exactly once on rejection', async () => {
    const requester = await user('CUSTOMER');
    const wallet = await db.wallet.create({ data: { ownerType: 'CUSTOMER', ownerId: requester.id, balance: 1000n } });
    const path = '/wallet/withdrawals';
    const input = { amount: '300', iban: syntheticIban, accountHolderName: 'صاحب حساب آزمایشی', idempotencyKey: randomUUID() };
    expect((await request(requester, path, { ...input, iban: syntheticIban.replace(/0$/, '1') })).status).toBe(400);
    const [first, replay] = await Promise.all([request<{ id: string }>(requester, path, input), request<{ id: string }>(requester, path, input)]);
    expect(first.status).toBe(201);
    expect(replay.body).toMatchObject({ id: first.body.id });
    expect((await request(requester, path, { ...input, amount: '301' })).status).toBe(409);
    expect(await request(customer, `${path}/me`)).toMatchObject({ status: 200, body: { total: 0 } });
    expect(await request(requester, `${path}/me`)).toMatchObject({ status: 200, body: { total: 1, items: [expect.objectContaining({ amount: '300' })] } });
    expect((await request(branchAdmin, '/admin/finance/withdrawals')).status).toBe(403);
    const contenders = await Promise.all(['400', '500'].map((amount) => request<{ id: string; amount: string }>(requester, path, { ...input, amount, idempotencyKey: randomUUID() })));
    expect(contenders.map(({ status }) => status).sort()).toEqual([201, 409]);
    const held = contenders.find(({ status }) => status === 201)!.body;
    const adminPath = '/admin/finance/withdrawals';
    const action = (id: string, body: object) => request(manager, `${adminPath}/${id}`, body, 'PATCH');
    expect(await request(manager, `${adminPath}?status=PENDING`)).toMatchObject({ status: 200, body: { total: 2 } });
    expect((await action(first.body.id, { status: 'PAID', referenceCode: 'PAY-1' })).status).toBe(409);
    expect((await action(first.body.id, { status: 'APPROVED' })).status).toBe(200);
    expect((await action(first.body.id, { status: 'PAID' })).status).toBe(400);
    expect(await action(first.body.id, { status: 'PAID', referenceCode: 'PAY-1' })).toMatchObject({ status: 200, body: { status: 'PAID' } });
    expect((await action(first.body.id, { status: 'REJECTED', reviewNoteFa: 'رد درخواست' })).status).toBe(409);

    const reject = () => action(held.id, { status: 'REJECTED', reviewNoteFa: 'تطابق حساب تأیید نشد' });
    expect((await Promise.all([reject(), reject()])).map(({ status }) => status)).toEqual([200, 200]);
    expect(await db.wallet.findUnique({ where: { id: wallet.id } })).toMatchObject({ balance: 700n, heldInEscrow: 0n });
    expect(await db.walletTransaction.count({ where: { walletId: wallet.id, type: 'WITHDRAWAL_HOLD' } })).toBe(2);
    expect(await db.walletTransaction.findMany({ where: { walletId: wallet.id, type: 'WITHDRAWAL_REFUND' } }))
      .toEqual([expect.objectContaining({ amount: BigInt(held.amount), balanceAfter: 700n })]);

    const branch = await request<{ id: string }>(branchAdmin, path, { ...input, amount: '125', idempotencyKey: randomUUID() });
    expect(branch.status).toBe(201);
    expect(await db.wallet.findUnique({ where: { ownerType_ownerId: { ownerType: 'BRANCH', ownerId: branchId } } })).toMatchObject({ balance: 375n });
    expect(await request(otherAdmin, `${path}/me`)).toMatchObject({ status: 200, body: { total: 0 } });
    expect((await action(branch.body.id, { status: 'REJECTED', reviewNoteFa: 'بازگشت مبلغ شعبه' })).status).toBe(200);
  });

  it('onboards a seller with its wallet and gates approval and suspension to the super admin', async () => {
    const sellerPhone = phone();
    const dto = { phone: sellerPhone, shopNameFa: 'فروشگاه آزمایشی', addressFa: 'نشانی آزمایشی فروشگاه', branchId, ...coordinates };
    const path = '/admin/sellers';
    expect((await request(branchAdmin, path, dto)).status).toBe(403);
    expect((await request(manager, path, { ...dto, branchId: randomUUID() })).status).toBe(400);
    expect(await db.user.findUnique({ where: { phone: sellerPhone } })).toBeNull();
    const created = await request<{ id: string; userId: string }>(manager, path, dto);
    expect(created).toMatchObject({ status: 201, body: { status: 'PENDING_APPROVAL', cityId, sellerAppFeeFlat: '0' } });
    expect((await request(manager, path, dto)).status).toBe(409);
    expect(await db.wallet.findFirst({ where: { ownerId: created.body.userId } })).toMatchObject({ ownerType: 'SELLER', balance: 0n });
    const profilePath = `${path}/${created.body.id}`;
    expect((await request(manager, profilePath, { status: 'APPROVED' }, 'PATCH')).status).toBe(200);
    const approved = await db.user.findUniqueOrThrow({ where: { phone: sellerPhone } });
    expect(approved).toMatchObject({ status: 'ACTIVE', role: 'SELLER' });
    expect(await request(manager, `${path}?status=APPROVED`)).toMatchObject({ status: 200, body: { items: [expect.objectContaining({ id: created.body.id })] } });
    await authorize(approved);
    expect((await request(approved, '/wallet/me')).status).toBe(200);
    expect((await request(manager, profilePath, { status: 'SUSPENDED' }, 'PATCH')).status).toBe(200);
    expect((await request(approved, '/wallet/me')).status).toBe(401);
    expect(await db.refreshSession.count({ where: { userId: approved.id, revokedAt: null } })).toBe(0);
  });

  it('disburses approved claims and funded freight from their own reserves without overdrawing', async () => {
    const order = await orderFixture('COMPLETED_WARRANTY_ACTIVE', 400n);
    await db.escrowPosition.update({ where: { orderId: order.id }, data: { status: 'SETTLED' } });
    const platformKey = { ownerType_ownerId: { ownerType: 'PLATFORM' as const, ownerId: PLATFORM_WALLET_OWNER_ID } };
    await db.wallet.update({ where: platformKey, data: { balance: 7n, restrictedReserve: 400n, restrictedFulfillment: 500n } });
    const warranty = await db.warranty.create({ data: {
      orderId: order.id, policyNumber: randomUUID(), startDate: new Date(), endDate: new Date(Date.now() + 86_400_000),
      coverage: [], coverageMonths: 1, status: 'ACTIVE', warrantyReserveAmount: 200n,
    } });
    const claim = (status: 'APPROVED' | 'OPEN') => db.warrantyClaim.create({ data: {
      warrantyId: warranty.id, openedByUserId: customer.id, status, descriptionFa: 'آزمون پرداخت گارانتی',
    } });
    const [open, approved, next] = await Promise.all([claim('OPEN'), claim('APPROVED'), claim('APPROVED')]);
    const path = '/admin/finance/reserve-disburse';
    const disburse = (type: string, targetId: string, amount: string, actor = manager) => request<{ id: string }>(actor, path, {
      type, targetId, amount, noteFa: 'پرداخت بابت پرونده آزمایشی',
    });
    expect((await disburse('WARRANTY_CLAIM', approved.id, '300', branchAdmin)).status).toBe(403);
    expect((await disburse('WARRANTY_CLAIM', open.id, '300')).status).toBe(409);
    const paid = await Promise.all([disburse('WARRANTY_CLAIM', approved.id, '300'), disburse('WARRANTY_CLAIM', approved.id, '300')]);
    expect(paid.map(({ status }) => status)).toEqual([201, 201]);
    expect(paid[0]?.body.id).toBe(paid[1]?.body.id);
    expect((await disburse('WARRANTY_CLAIM', next.id, '101')).status).toBe(409);
    expect(await db.warrantyClaim.findUnique({ where: { id: approved.id } })).toMatchObject({ status: 'RESOLVED' });

    const seller = await user('SELLER');
    const profile = await db.sellerProfile.create({ data: { userId: seller.id, cityId, branchId, shopNameFa: 'فروشگاه', addressFa: 'نشانی', ...coordinates } });
    const wallet = await db.wallet.create({ data: { ownerType: 'SELLER', ownerId: seller.id } });
    const shipment = await db.supplyFulfillment.create({ data: { orderId: order.id, sellerId: profile.id, deliveryMode: 'BIKE', freightCost: 100n } });
    expect((await disburse('LOGISTICS', shipment.id, '100')).status).toBe(409);
    await db.supplyFulfillment.update({ where: { id: shipment.id }, data: { status: 'DELIVERED' } });
    expect((await disburse('LOGISTICS', shipment.id, '101')).status).toBe(409);
    expect((await disburse('LOGISTICS', shipment.id, '100')).status).toBe(201);
    expect(await db.wallet.findUnique({ where: { id: wallet.id } })).toMatchObject({ balance: 100n });
    expect(await db.wallet.findUnique({ where: platformKey })).toMatchObject({ balance: 7n, restrictedReserve: 100n, restrictedFulfillment: 400n });
    const postings = await db.walletTransaction.findMany({ where: { orderId: order.id, type: { in: ['RESERVE_DISBURSEMENT', 'FULFILLMENT_DISBURSEMENT'] } } });
    expect(postings).toHaveLength(4);
    expect(postings.map(({ amount }) => amount).sort()).toEqual([-100n, -300n, 100n, 300n]);
    expect(postings.every(({ metadata }) => (metadata as { actorUserId?: string }).actorUserId === manager.id)).toBe(true);
  });

  it('lets the super admin list inactive catalog services and change supported location types', async () => {
    const path = '/admin/catalog/services';
    expect((await request(customer, path)).status).toBe(403);
    expect(await request(manager, `${path}/CCTV`, { supportedLocationTypes: ['VILLA', 'SHOP'], isActive: false }, 'PATCH'))
      .toMatchObject({ status: 200, body: { key: 'CCTV', supportedLocationTypes: ['VILLA', 'SHOP'], isActive: false } });
    expect((await request(manager, `${path}/CCTV`, { supportedLocationTypes: ['UNKNOWN'] }, 'PATCH')).status).toBe(400);
    expect(await request(manager, path)).toMatchObject({ status: 200, body: expect.arrayContaining([
      expect.objectContaining({ key: 'CCTV', pricingSchema: expect.any(Object), isActive: false }),
    ]) });
  });
});
