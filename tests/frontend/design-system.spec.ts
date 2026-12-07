import { expect, test, type Page } from '@playwright/test';
import axe from 'axe-core';

declare global { interface Window { axe: typeof axe } }

const customer = 'http://127.0.0.1:3101';
const partners = 'http://127.0.0.1:3102';
test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 850 } });

async function checkAccessibility(page: Page) {
  await page.addScriptTag({ content: axe.source });
  const violations = await page.evaluate(async () => (await window.axe.run(document, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
  })).violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) })));
  expect(violations).toEqual([]);
}

for (const portal of ['customer', 'partners'] as const) {
  test(portal + ' OTP labels, busy state, validation, focus containment and return', async ({ page }) => {
    if (portal === 'partners') {
      await page.addInitScript(() => localStorage.setItem('homental-partners-field-mode:guest', 'dark'));
    }
    await page.route('**/catalog/schemas**', (route) => route.fulfill({ json: { pillars: [] } }));
    let respond!: () => void;
    const pending = new Promise<void>((resolve) => { respond = resolve; });
    await page.route('**/auth/otp/request', async (route) => {
      await pending;
      await route.fulfill({ status: 422, json: { message: 'شماره موبایل معتبر نیست.' } });
    });
    await page.goto(portal === 'customer' ? customer : partners);
    const trigger = page.getByRole('button', { name: portal === 'customer' ? 'ورود به هومنتال' : 'ورود همکار', exact: true });
    await trigger.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'ورود با شماره موبایل' });
    const phone = dialog.getByLabel('شماره موبایل', { exact: true });
    const submit = dialog.getByRole('button', { name: 'دریافت کد تأیید' });
    await expect(phone).toBeFocused();
    await expect(submit).toBeDisabled();
    await phone.fill('۰۹۱۲۳۴۵۶۷۸۹');
    await page.keyboard.press('Tab');
    await expect(submit).toBeFocused();
    expect(await submit.evaluate((button) => getComputedStyle(button).outlineStyle)).toBe('solid');
    await page.keyboard.press('Enter');
    await expect(submit).toHaveAttribute('aria-busy', 'true');
    await expect(submit).toBeDisabled();
    respond();
    await expect(phone).toHaveAttribute('aria-invalid', 'true');
    await expect(phone).toHaveAccessibleDescription('شماره موبایل معتبر نیست.');
    await trigger.evaluate((element) => element.focus());
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
    await checkAccessibility(page);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
}

test('customer states, long Persian text, navigation clearance and reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let deliver!: () => void;
  const pending = new Promise<void>((resolve) => { deliver = resolve; });
  await page.route('**/catalog/schemas**', async (route) => {
    await pending;
    await route.fulfill({ json: { pillars: [{ pillar: 'MONITORING', titleFa: 'نظارت تصویری', services: [{
      key: 'CCTV', titleFa: 'سامانه نظارت تصویری برای ساختمان‌ها و مجتمع‌های چندمنظوره', iconKey: 'camera',
    }] }] } });
  });
  await page.goto(customer);
  const loading = page.getByRole('status').filter({ hasText: 'در حال دریافت خدمات' });
  await expect(loading).toBeVisible();
  expect(await loading.locator('svg').evaluate((el) => parseFloat(getComputedStyle(el).animationDuration))).toBeLessThan(.001);
  deliver();
  await expect(page.getByRole('button', { name: /سامانه نظارت تصویری/ })).toBeVisible();
  await page.getByRole('searchbox').fill('ناموجود');
  await expect(page.getByRole('status').filter({ hasText: 'خدمتی با این عبارت پیدا نشد' })).toBeVisible();
  await page.getByRole('button', { name: 'پاک کردن جستجو' }).click();
  await checkAccessibility(page);
  await page.addStyleTag({ content: 'html { font-size: 200% }' });
  const nav = page.getByRole('navigation', { name: 'منوی پایین هومنتال' });
  const last = page.getByRole('link', { name: 'مکان‌های ذخیره‌شده', exact: true });
  await last.evaluate((el) => el.scrollIntoView({ block: 'end' }));
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const bottom = await last.boundingBox();
  const top = await nav.boundingBox();
  expect(bottom!.y + bottom!.height).toBeLessThanOrEqual(top!.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  for (const link of await nav.getByRole('link').all()) {
    const box = await link.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(48);
    expect(box!.height).toBeGreaterThanOrEqual(48);
  }
});

test('role default and saved account preference apply before hydration', async ({ page }) => {
  await page.route('**/_next/static/**/*.js', (route) => route.abort());
  await page.addInitScript(() => {
    const role = location.search.includes('seller') ? 'SELLER' : 'TECHNICIAN';
    const id = 'fixture-' + role;
    localStorage.setItem('homental-partners-auth', JSON.stringify({ version: 0, state: { user: { id, role } } }));
    if (location.search.includes('override')) localStorage.setItem('homental-partners-field-mode:' + id, 'light');
  });
  for (const [query, mode, canvas] of [
    ['tech', 'dark', 'rgb(11, 17, 27)'], ['seller', 'light', 'rgb(246, 248, 251)'], ['override', 'light', 'rgb(246, 248, 251)'],
  ]) {
    await page.goto(partners + '/?' + query);
    await expect(page.locator('html')).toHaveAttribute('data-field-mode', mode);
    await expect(page.locator('body')).toHaveCSS('background-color', canvas);
  }
});

test('field and light shells pass axe and retain keyboard entry and accent action', async ({ page }) => {
  await page.goto(partners);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'رفتن به محتوای اصلی' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#portal-content')).toBeFocused();
  const toggle = page.getByRole('button', { name: 'حالت تاریک میدانی' });
  const accent = page.getByRole('button', { name: 'ورود با شماره همراه' });
  await expect(accent).toHaveCSS('background-color', 'rgb(255, 203, 48)');
  await checkAccessibility(page);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await checkAccessibility(page);
  await page.reload();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
});

test('landscape and a shortened viewport keep the OTP field and submit reachable', async ({ page }) => {
  await page.setViewportSize({ width: 660, height: 350 });
  await page.goto(partners);
  await page.getByRole('button', { name: 'ورود همکار' }).click();
  const dialog = page.getByRole('dialog');
  await page.setViewportSize({ width: 660, height: 220 });
  await dialog.getByLabel('شماره موبایل', { exact: true }).fill('09123456789');
  const submit = dialog.getByRole('button', { name: 'دریافت کد تأیید' });
  await submit.focus();
  await expect(submit).toBeInViewport();
  expect(await dialog.evaluate((el) => el.getBoundingClientRect().height)).toBeLessThanOrEqual(220);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(660);
});

test('semantic foregrounds, focus and control boundaries meet contrast in both modes', async ({ page }) => {
  await page.goto(partners);
  const toggle = page.getByRole('button', { name: 'حالت تاریک میدانی' });
  for (const mode of ['light', 'dark']) {
    if (mode === 'dark') await toggle.click();
    await expect(page.locator('html')).toHaveAttribute('data-field-mode', mode);
    const failures = await page.evaluate(() => {
      const probe = document.createElement('span');
      document.body.append(probe);
      function luminance(token: string) {
        probe.style.color = 'rgb(var(--' + token + '))';
        const channels = getComputedStyle(probe).color.match(/[\d.]+/g)!.map(Number).map((channel) => {
          const s = channel / 255;
          return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;
        });
        return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
      }
      const pairs: Array<[string, string, number]> = [
        ['heading', 'canvas', 4.5], ['secondary', 'surface', 4.5], ['muted', 'well', 4.5],
        ['disabled', 'well-strong', 4.5], ['on-action', 'action', 4.5], ['on-action', 'action-hover', 4.5],
        ['on-accent', 'accent', 4.5], ['on-accent', 'accent-hover', 4.5], ['nav-active', 'selected', 4.5],
        ['control-edge', 'surface', 3], ['focus', 'canvas', 3], ['focus', 'elevated', 3],
      ];
      for (const state of ['success', 'warning', 'danger', 'info', 'offline']) pairs.push([state, state + '-soft', 4.5]);
      const failures = pairs.flatMap(([fg, bg, minimum]) => {
        const [low, high] = [luminance(fg), luminance(bg)].sort((a, b) => a - b);
        const ratio = (high + .05) / (low + .05);
        return ratio < minimum ? [{ fg, bg, ratio, minimum }] : [];
      });
      probe.remove();
      return failures;
    });
    expect(failures, mode).toEqual([]);
  }
});

test('both wallets keep exact large Toman values and isolate the debit sign', async ({ page }) => {
  await page.addInitScript(() => {
    const staff = location.port === '3102';
    localStorage.setItem(staff ? 'homental-partners-auth' : 'homental-customer-auth', JSON.stringify({
      version: 0, state: { accessToken: 'fixture', refreshToken: null, user: { id: 'wallet-fixture', role: staff ? 'BRANCH_ADMIN' : 'CUSTOMER', phone: '' } },
    }));
  });
  await page.route('**/wallet/me**', (route) => route.fulfill({ json: {
    wallet: { id: 'w', balance: '9007199254740993123', heldInEscrow: '0' }, page: 1, limit: 20, total: 1,
    transactions: [{ id: 'entry', type: 'ADJUSTMENT', amount: '-9007199254740993123', balanceAfter: '0', description: 'آزمایشی', createdAt: '2026-12-04T12:00:00Z' }],
  } }));
  for (const site of [customer, partners]) {
    await page.goto(site + '/wallet');
    await expect(page.getByText('۹,۰۰۷,۱۹۹,۲۵۴,۷۴۰,۹۹۳,۱۲۳', { exact: true })).toBeVisible();
    const debit = page.getByText('− ۹,۰۰۷,۱۹۹,۲۵۴,۷۴۰,۹۹۳,۱۲۳', { exact: true });
    await expect(debit).toHaveAttribute('dir', 'ltr');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  }
});

test('estimate action and floating tabs stay visible above an Android bottom inset', async ({ page }) => {
  await page.route('**/catalog/schemas**', (route) => route.fulfill({ json: { pillars: [] } }));
  for (const width of [320, 360, 390, 430]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto(customer + '/configure');
    await page.addStyleTag({ content: ':root { --safe-bottom: 24px }' });
    const nav = page.getByRole('navigation', { name: 'منوی پایین هومنتال' });
    const action = page.locator('.sticky-action-bar');
    for (const position of [0, 1]) {
      await page.evaluate((end) => window.scrollTo(0, end ? document.body.scrollHeight : 0), position);
      const navBox = await nav.boundingBox();
      const center = await nav.locator('.center-action').boundingBox();
      const bar = await action.boundingBox();
      expect(navBox!.y + navBox!.height).toBeLessThanOrEqual(700 - 24);
      expect(navBox!.y).toBeGreaterThan(0);
      expect(bar!.y).toBeGreaterThanOrEqual(0);
      expect(bar!.y + bar!.height).toBeLessThanOrEqual(center!.y);
    }
  }
});

test('partner connection names the offline state while preserving role destinations', async ({ page, context }) => {
  await page.addInitScript(() => localStorage.setItem('homental-partners-auth', JSON.stringify({
    version: 0, state: { accessToken: 'fixture', refreshToken: null, user: { id: 'seller-fixture', role: 'SELLER', phone: '' } },
  })));
  await page.route('**/wallet/me**', (r) => r.fulfill({ json: { wallet: { id: 'w', balance: '0', heldInEscrow: '0' }, transactions: [], page: 1, limit: 20, total: 0 } }));
  await page.goto(partners + '/wallet');
  const nav = page.getByRole('navigation', { name: 'منوی پایین همکاران هومنتال' });
  await expect(nav.getByRole('link', { name: 'پنل فروشنده' })).toHaveAttribute('href', '/seller');
  await expect(nav.getByRole('link', { name: 'کیف پول' })).toHaveAttribute('aria-current', 'page');
  const status = page.locator('header').getByRole('status');
  await context.setOffline(true);
  await expect(status).toHaveText('آفلاین');
  await expect(status.locator('svg')).toBeVisible();
  await context.setOffline(false);
  await expect(status).toHaveText('آنلاین');
});

test('local Vazirmatn and Persian direction survive the hydration boundary', async ({ page }) => {
  let release!: () => void;
  const paused = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/_next/static/**/*.js', async (route) => { await paused; await route.continue(); });
  await page.route('**/catalog/schemas**', (route) => route.fulfill({ json: { pillars: [] } }));
  await page.goto(customer, { waitUntil: 'commit' });
  const home = page.locator('main');
  try {
    await expect(home).toHaveCSS('direction', 'rtl');
    await expect(home).toHaveCSS('font-family', /Vazirmatn/);
    expect(await page.evaluate(async () => (await document.fonts.load('16px Vazirmatn', 'هومنتال')).length)).toBeGreaterThan(0);
  } finally { release(); }
  await page.getByRole('button', { name: 'ورود به هومنتال' }).click();
  const field = page.getByRole('dialog').getByLabel('شماره موبایل', { exact: true });
  await expect(field).toHaveCSS('font-family', /Vazirmatn/);
  await expect(field).toHaveCSS('direction', 'ltr');
  const fonts = await page.evaluate(() => performance.getEntriesByType('resource')
    .filter((entry) => entry.name.includes('.woff2')).map((entry) => new URL(entry.name).origin));
  expect(fonts.length).toBeGreaterThan(0);
  expect(new Set(fonts)).toEqual(new Set([customer]));
});
