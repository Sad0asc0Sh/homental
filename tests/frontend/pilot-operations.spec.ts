import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';

const customer = 'http://127.0.0.1:3101';
const partners = 'http://127.0.0.1:3102';
const time = '2026-12-08T12:00:00Z';
const inbox = { items: [], total: 0, unreadCount: 0, page: 1, limit: 20 };
const iban = 'IR700120000000000000000000';

async function authenticate(page: Page, portal: 'customer' | 'partners', role: string) {
  await page.addInitScript(({ portal, role }) => {
    localStorage.setItem(`homental-${portal}-auth`, JSON.stringify({ version: 0, state: {
      accessToken: 'pilot-fixture-token', refreshToken: null, user: { id: 'pilot-user', role, phone: '+989120000020' },
    } }));
  }, { portal, role });
}

async function mockDispatch(page: Page, onConnected?: (socket: WebSocketRoute) => void, onMessage?: (socket: WebSocketRoute, packet: string) => void) {
  await page.routeWebSocket('**/socket.io/**', (socket) => {
    socket.send('0' + JSON.stringify({ sid: 'engine-fixture', upgrades: [], pingInterval: 25_000, pingTimeout: 20_000, maxPayload: 16384 }));
    socket.onMessage((packet) => {
      if (typeof packet !== 'string') return;
      if (packet.startsWith('40/dispatch,')) {
        socket.send('40/dispatch,{"sid":"dispatch-fixture"}');
        onConnected?.(socket);
      }
      onMessage?.(socket, packet);
    });
  });
}

async function mockTiles(page: Page) {
  const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+iO7sAAAAASUVORK5CYII=', 'base64');
  await page.route('https://tile.openstreetmap.org/**', (route) => route.fulfill({ contentType: 'image/png', body: pixel }));
}

for (const [portal, host, role] of [['customer', customer, 'CUSTOMER'], ['partners', partners, 'TECHNICIAN']] as const) {
  test(`${portal} wallet shows live notifications and posts a withdrawal in exact Toman`, async ({ page }) => {
    await authenticate(page, portal, role);
    let socket: WebSocketRoute | undefined;
    await mockDispatch(page, (connection) => { socket = connection; });
    const item = { id: 'notification-fixture', type: 'ORDER_STATUS_CHANGED', titleFa: 'پیام آزمایشی', bodyFa: 'وضعیت سفارش به‌روزرسانی شد.', createdAt: time, readAt: null as string | null };
    let hasNotification = false;
    await page.route('**/api/v1/notifications?*', (route) => route.fulfill({ json: hasNotification
      ? { ...inbox, items: [item], total: 1, unreadCount: item.readAt ? 0 : 1 } : inbox }));
    await page.route('**/api/v1/notifications/notification-fixture/read', (route) => {
      expect(route.request().method()).toBe('PATCH');
      item.readAt = time;
      return route.fulfill({ json: { read: true } });
    });
    const withdrawals: object[] = [];
    await page.route('**/api/v1/wallet/me?*', (route) => route.fulfill({ json: {
      wallet: { id: 'wallet', balance: withdrawals.length ? '700' : '1000', heldInEscrow: '0' }, transactions: [], total: 0, page: 1, limit: 20,
    } }));
    await page.route('**/api/v1/wallet/withdrawals/me?*', (route) => route.fulfill({ json: { items: withdrawals, total: withdrawals.length, page: 1, limit: 20 } }));
    await page.route('**/api/v1/wallet/withdrawals', (route) => {
      expect(route.request().postDataJSON()).toMatchObject({ amount: '300', iban, accountHolderName: 'صاحب حساب', idempotencyKey: expect.any(String) });
      const withdrawal = { id: 'withdrawal-fixture', ...route.request().postDataJSON(), status: 'PENDING', createdAt: time, reviewNoteFa: null, referenceCode: null };
      withdrawals.push(withdrawal);
      return route.fulfill({ status: 201, json: withdrawal });
    });

    await page.goto(host + '/wallet');
    await expect(page.getByRole('button', { name: 'اعلان‌ها', exact: true })).toBeVisible();
    await expect.poll(() => socket !== undefined).toBe(true);
    hasNotification = true;
    socket?.send('42/dispatch,' + JSON.stringify(['notification', { raw: JSON.stringify(item) }]));
    const bell = page.getByRole('button', { name: /اعلان‌ها، ۱ خوانده‌نشده/ });
    await expect(bell).toBeVisible();
    await bell.click();
    const drawer = page.getByRole('dialog', { name: 'اعلان‌ها' });
    await expect(drawer.getByText(item.titleFa)).toBeVisible();
    await drawer.getByRole('button', { name: 'علامت‌گذاری به‌عنوان خوانده‌شده' }).click();
    await expect(drawer.getByRole('button', { name: 'علامت‌گذاری به‌عنوان خوانده‌شده' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'اعلان‌ها', exact: true })).toBeFocused();

    await page.getByLabel('مبلغ برداشت (تومان)').fill('۳۰۰');
    await page.getByLabel('شماره شبا').fill('ir70 0120 0000 0000 0000 0000 00');
    await page.getByLabel('نام صاحب حساب').fill('صاحب حساب');
    await page.getByRole('button', { name: 'ثبت درخواست برداشت' }).click();
    await expect(page.getByText('در انتظار بررسی', { exact: true })).toBeVisible();
    await expect(page.getByText('درخواست برداشت ثبت شد', { exact: false })).toBeVisible();
  });
}

test('the staging login prefills an echoed code and verifies it through the usual endpoint', async ({ page }) => {
  await page.route('**/api/v1/auth/otp/request', (route) => route.fulfill({ json: { sent: true, devCode: '481593' } }));
  await page.route('**/api/v1/auth/otp/verify', (route) => {
    expect(route.request().postDataJSON()).toMatchObject({ code: '481593' });
    return route.fulfill({ json: { accessToken: 'test-token', refreshToken: 'refresh-token', user: { id: 'pilot-user', role: 'CUSTOMER', phone: '+989120000020' } } });
  });
  await page.route('**/api/v1/notifications?*', (route) => route.fulfill({ json: inbox }));
  await page.goto(customer);
  await page.getByRole('button', { name: 'ورود به هومنتال' }).click();
  const modal = page.getByRole('dialog', { name: 'ورود با شماره موبایل' });
  await modal.getByLabel('شماره موبایل').fill('09120000020');
  await modal.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await expect(modal.getByLabel('کد تأیید')).toHaveValue('481593');
  await modal.getByRole('button', { name: 'تأیید و ورود' }).click();
  await expect(modal).toHaveCount(0);
});

const cities = [
  { id: 'city-shiraz', slug: 'shiraz', nameFa: 'شیراز', centerLat: 29.5918, centerLng: 52.5837 },
  { id: 'city-tehran', slug: 'tehran', nameFa: 'تهران', centerLat: 35.6892, centerLng: 51.389 },
];

test('advisor pricing uses the first active city and follows a new city selection', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('homental-advisor', JSON.stringify({ version: 0, state: { locationType: 'APARTMENT' } })));
  const inputs: Array<{ citySlug?: string }> = [];
  await page.route('**/api/v1/cities', (route) => route.fulfill({ json: cities }));
  await page.route('**/api/v1/catalog/schemas**', (route) => route.fulfill({ json: { pillars: [], recommendedPreset: null } }));
  await page.route('**/api/v1/advisor/evaluate', (route) => {
    inputs.push(route.request().postDataJSON());
    return route.fulfill({ json: { readiness: null, advisories: [], smartBrief: null, pricing: null } });
  });
  await page.goto(customer + '/configure');
  await expect.poll(() => inputs.at(-1)?.citySlug).toBe('shiraz');
  await page.getByLabel('شهر خدمت').selectOption('tehran');
  await expect.poll(() => inputs.at(-1)?.citySlug).toBe('tehran');
});

test('the property form saves the map-selected coordinates for the chosen city', async ({ page }) => {
  await authenticate(page, 'customer', 'CUSTOMER');
  await mockTiles(page);
  await page.route('**/api/v1/cities', (route) => route.fulfill({ json: cities }));
  await page.route('**/api/v1/notifications?*', (route) => route.fulfill({ json: inbox }));
  await page.route('**/api/v1/properties', (route) => route.fulfill({ json: route.request().method() === 'GET' ? [] : { id: 'saved-location' } }));
  await page.goto(customer + '/properties');
  await page.getByRole('button', { name: 'افزودن ملک جدید' }).click();
  await page.getByRole('combobox', { name: 'شهر', exact: true }).selectOption('city-tehran');
  await page.getByLabel(/عنوان مکان/).fill('خانه آزمایشی');
  await page.getByLabel('نشانی کامل', { exact: true }).fill('خیابان آزمون، پلاک ۵');
  await expect(page.getByRole('region', { name: 'نقشه موقعیت ملک' })).toBeVisible();
  await page.getByRole('button', { name: 'انتخاب مرکز نقشه' }).click();
  const saved = page.waitForRequest((request) => request.method() === 'POST' && new URL(request.url()).pathname === '/api/v1/properties');
  await page.getByRole('button', { name: 'ذخیره اطلاعات مکان' }).click();
  expect((await saved).postDataJSON()).toMatchObject({ cityId: 'city-tehran', title: 'خانه آزمایشی', lat: expect.any(Number), lng: expect.any(Number) });
  expect((await saved).postDataJSON().lat).toBeCloseTo(35.6892, 3);
  expect((await saved).postDataJSON().lng).toBeCloseTo(51.389, 3);
});

test('the brief prices a saved property in its city and reprices after selecting a pin in another city', async ({ page }) => {
  await authenticate(page, 'customer', 'CUSTOMER');
  await mockTiles(page);
  await page.addInitScript(() => {
    localStorage.setItem('homental-advisor', JSON.stringify({ version: 0, state: { locationType: 'APARTMENT' } }));
    localStorage.setItem('homental-location:pilot-user', 'property-fixture');
  });
  const property = { id: 'property-fixture', cityId: 'city-tehran', city: cities[1], propertyType: 'RESIDENTIAL',
    title: 'ملک تهران', address: 'نشانی آزمایشی تهران', lat: 35.68, lng: 51.41, isArchived: false };
  const inputs: Array<{ citySlug?: string; lat?: number; lng?: number }> = [];
  await page.route('**/api/v1/cities', (route) => route.fulfill({ json: cities }));
  await page.route('**/api/v1/properties', (route) => route.fulfill({ json: [property] }));
  await page.route('**/api/v1/notifications?*', (route) => route.fulfill({ json: inbox }));
  await page.route('**/api/v1/catalog/schemas**', (route) => route.fulfill({ json: { pillars: [], recommendedPreset: null } }));
  await page.route('**/api/v1/advisor/evaluate', (route) => {
    inputs.push(route.request().postDataJSON());
    return route.fulfill({ json: { readiness: { total: 20, physical: 0, intrusion: 0, monitoring: 20, levelFa: 'آزمایشی' },
      advisories: [], smartBrief: null, pricing: null } });
  });
  await page.goto(customer + '/brief');
  await expect.poll(() => inputs.at(-1)).toMatchObject({ citySlug: 'tehran', lat: property.lat, lng: property.lng });
  await page.getByLabel(/انتخاب از املاک ذخیره‌شده/).selectOption('');
  await page.getByRole('combobox', { name: 'شهر محل سفارش' }).selectOption('city-shiraz');
  await expect(page.getByRole('region', { name: 'نقشه محل سفارش' })).toBeVisible();
  await page.getByRole('button', { name: 'انتخاب مرکز نقشه' }).click();
  await expect.poll(() => inputs.at(-1)).toMatchObject({ citySlug: 'shiraz', lat: expect.any(Number), lng: expect.any(Number) });
  expect(inputs.at(-1)?.lat).toBeCloseTo(29.5918, 3);
  expect(inputs.at(-1)?.lng).toBeCloseTo(52.5837, 3);
});

test('the order page uses the shared socket and shows the live technician map after joining the order', async ({ page }) => {
  await authenticate(page, 'customer', 'CUSTOMER');
  await mockTiles(page);
  const orderId = '25ebe3b6-53ef-452b-89d7-e57b27800b10';
  let connections = 0;
  await mockDispatch(page, () => { connections++; }, (socket, packet) => {
    if (packet.includes('"join_order"') && packet.includes(orderId)) {
      socket.send('42/dispatch,' + JSON.stringify(['EXPERT_LOCATION_UPDATE', { orderId, lat: 35.67, lng: 51.4, timestamp: time }]));
    }
  });
  await page.route('**/api/v1/notifications?*', (route) => route.fulfill({ json: inbox }));
  await page.route(`**/api/v1/orders/${orderId}`, (route) => route.fulfill({ json: {
    id: orderId, state: 'ON_THE_WAY', orderNumber: 'PILOT-01', pricingVersion: 2, activeRevision: 1,
    supplyMode: 'INSTALL_ONLY', items: [], createdAt: time, stateTransitions: [], propertySummary: null,
  } }));
  await page.goto(customer + '/order/' + orderId);
  await expect(page.getByRole('region', { name: 'نقشه موقعیت زنده کارشناس' })).toBeVisible();
  expect(connections).toBe(1);
});

test('the admin tabs edit catalog visibility, approve sellers and withdrawals, and resolve disputed orders', async ({ page }) => {
  await authenticate(page, 'partners', 'SUPER_ADMIN');
  await page.route('**/api/v1/notifications?*', (route) => route.fulfill({ json: inbox }));
  await page.route('**/api/v1/admin/finance/summary', (route) => route.fulfill({ json: {
    branches: [], platformBalance: '0', restrictedReserve: '0', restrictedFulfillment: '0', sellerPayoutsTotal: '0',
    technicianPayoutsTotal: '0', totalPlatformCommission: '0', totalWarrantyReserve: '0', totalTechnicianPayout: '0',
    activeHeldInEscrow: '0', defaultCommissionRate: 0.15, defaultWarrantyReserveRate: 0.05,
  } }));
  const catalog = { key: 'CCTV', pillar: 'MONITORING', version: 1, isActive: true, titleFa: 'دوربین آزمایشی', supportedLocationTypes: ['SHOP'], uiSchema: {}, pricingSchema: {}, warrantyMonths: 12 };
  await page.route('**/api/v1/admin/catalog/services', (route) => route.fulfill({ json: [catalog] }));
  await page.route('**/api/v1/admin/catalog/services/CCTV', (route) => {
    expect(route.request().postDataJSON()).toMatchObject({ isActive: false, supportedLocationTypes: ['SHOP'] });
    catalog.isActive = false;
    return route.fulfill({ json: catalog });
  });
  const seller = { id: 'seller-id', shopNameFa: 'فروشگاه آزمایشی', status: 'PENDING_APPROVAL', user: { phone: '09120000030' }, branch: { nameFa: 'مرکزی' }, city: { nameFa: 'تهران' } };
  await page.route('**/api/v1/admin/sellers?*', (route) => route.fulfill({ json: { ...inbox, items: [seller] } }));
  await page.route('**/api/v1/admin/sellers/seller-id', (route) => {
    expect(route.request().postDataJSON()).toEqual({ status: 'APPROVED' });
    seller.status = 'APPROVED';
    return route.fulfill({ json: seller });
  });
  const withdrawal = { id: 'withdrawal-id', status: 'PENDING', iban, amount: '300', accountHolderName: 'دارنده حساب', user: { phone: '09120000020' }, createdAt: time };
  await page.route('**/api/v1/admin/finance/withdrawals?*', (route) => route.fulfill({ json: { ...inbox, items: [withdrawal] } }));
  await page.route('**/api/v1/admin/finance/withdrawals/withdrawal-id', (route) => {
    expect(route.request().postDataJSON()).toEqual({ status: 'APPROVED' });
    withdrawal.status = 'APPROVED';
    return route.fulfill({ json: withdrawal });
  });
  await page.route('**/api/v1/admin/warranty-claims', (route) => route.fulfill({ json: [] }));
  const orderId = '5a230fab-d5fe-4cb4-9dbc-79d912d1b92c';
  const order = { id: orderId, orderNumber: 'PILOT-02', state: 'DISPUTED', items: [], createdAt: time, stateTransitions: [{ id: 'transition', toState: 'DISPUTED', reason: 'اختلاف دامنه کار', createdAt: time }] };
  await page.route('**/api/v1/orders?*', (route) => route.fulfill({ json: { ...inbox, items: order.state === 'DISPUTED' ? [order] : [] } }));
  await page.route(`**/api/v1/orders/${orderId}`, (route) => route.fulfill({ json: order }));
  await page.route(`**/api/v1/orders/${orderId}/resolve-dispute`, (route) => {
    expect(route.request().postDataJSON()).toEqual({ outcome: 'CANCELLED', resolutionNoteFa: 'توافق نهایی ثبت شد', technicianPayout: '150' });
    order.state = 'CANCELLED';
    return route.fulfill({ json: { state: order.state } });
  });

  await page.goto(partners + '/admin');
  await page.getByRole('button', { name: 'مدیریت کاتالوگ' }).click();
  await page.getByRole('button', { name: 'ویرایش', exact: true }).click();
  await page.getByLabel('در کاتالوگ قابل مشاهده باشد').uncheck();
  await page.getByRole('button', { name: 'ذخیره سرویس' }).click();
  await expect(page.getByText('غیرفعال', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'مدیریت فروشندگان' }).click();
  await expect(page.getByText('فروشگاه آزمایشی')).toBeVisible();
  await page.getByRole('button', { name: 'تأیید', exact: true }).click();
  await page.getByRole('button', { name: 'ثبت وضعیت' }).click();
  await expect(page.getByRole('button', { name: 'تعلیق', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'برداشت و پرداخت ذخایر' }).click();
  await page.getByRole('button', { name: 'تأیید برداشت' }).click();
  await page.getByRole('button', { name: 'ثبت نتیجه', exact: true }).click();
  await expect(page.getByRole('button', { name: 'ثبت پرداخت', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'سفارش‌ها و اختلاف‌ها', exact: true }).click();
  await page.getByLabel('وضعیت سفارش').selectOption('DISPUTED');
  await page.getByRole('button', { name: 'رسیدگی به اختلاف' }).click();
  await expect(page.getByText('اختلاف دامنه کار')).toBeVisible();
  await page.getByLabel('سهم تکنسین (تومان)').fill('۱۵۰');
  await page.getByLabel('توضیح رسیدگی').fill('توافق نهایی ثبت شد');
  await page.getByRole('button', { name: 'ثبت نتیجه اختلاف' }).click();
  await expect(page.getByText('نتیجه رسیدگی ثبت شد.')).toBeVisible();
});
