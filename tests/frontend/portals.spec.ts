import { expect, test } from '@playwright/test';
import type { WalletMe } from '../../packages/api-client/src/api';

const customerUrl = 'http://127.0.0.1:3101';
const partnersUrl = 'http://127.0.0.1:3102';
const wallet = {
  wallet: { id: 'wallet-fixture', balance: '12345', heldInEscrow: '0' },
  transactions: [], page: 1, limit: 20, total: 0,
} satisfies WalletMe;
const catalog = {
  pillars: [{
    pillar: 'MONITORING',
    titleFa: 'دیده‌بانی',
    services: [{
      key: 'CCTV', titleFa: 'دوربین مداربسته', descriptionFa: 'تصویر',
      supportedLocationTypes: ['APARTMENT'], iconKey: 'camera',
    }],
  }],
};

for (const width of [320, 360, 390, 430, 768, 1366]) {
  test('RTL shells and local fonts at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.route('**/api/v1/catalog/schemas**', (route) => route.fulfill({ json: catalog }));
    for (const url of [customerUrl, partnersUrl]) {
      await page.goto(url);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      const layout = await page.evaluate(async () => {
        const fonts = await document.fonts.load('16px Vazirmatn', 'هومنتال');
        return { width: document.documentElement.scrollWidth, loaded: fonts.some((font) => font.status === 'loaded') };
      });
      expect(layout).toEqual({ width, loaded: true });
    }
    await page.goto(customerUrl);
    const navigation = width < 768 ? 'منوی پایین هومنتال' : 'مسیرهای هومنتال';
    const tabs = page.getByRole('navigation', { name: navigation });
    await expect(tabs.getByRole('link', { name: 'خانه' })).toHaveAttribute('aria-current', 'page');
    await tabs.getByRole('link', { name: 'مشاور امنیت' }).click();
    await expect(page).toHaveURL(customerUrl + '/configure');
    await expect(page.locator('#advisor-location')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}

test('customer catalog recovers from a failed fetch and searches Persian variants', async ({ page }) => {
  let requests = 0;
  await page.route('**/api/v1/catalog/schemas**', (route) =>
    ++requests === 1 ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: catalog }));
  await page.goto(customerUrl);
  await expect(page.getByRole('alert').filter({ hasText: 'دریافت فهرست خدمات ممکن نشد.' })).toBeVisible();
  await page.getByRole('button', { name: 'تلاش دوباره' }).click();
  const search = page.getByRole('searchbox');
  await search.fill('دوربين');
  await expect(page.getByRole('button', { name: /دوربین مداربسته/ })).toBeVisible();
  await search.fill('خدمت ناموجود');
  await expect(page.getByText('خدمتی با این عبارت پیدا نشد.')).toBeVisible();
  await page.getByRole('button', { name: 'پاک کردن جستجو' }).click();
  await expect(page.getByRole('button', { name: /دوربین مداربسته/ })).toBeVisible();
});

test('guests see login prompts and the partner route makes no protected requests', async ({ page }) => {
  await page.goto(customerUrl + '/wallet');
  await expect(page.getByText('برای مشاهده کیف پول وارد شوید.')).toBeVisible();
  let apiRequests = 0;
  await page.route('**/api/v1/**', (route) => {
    apiRequests++;
    return route.abort();
  });
  await page.goto(partnersUrl + '/admin');
  await expect(page.getByRole('heading', { name: 'ورود به هومنتال همکاران' })).toBeVisible();
  expect(apiRequests).toBe(0);
});

test('branch wallet stays read-only while the super-admin page is denied', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('homental-partners-auth', JSON.stringify({
      version: 0, state: {
        accessToken: 'fixture-access', refreshToken: null,
        user: { id: 'branch-fixture', role: 'BRANCH_ADMIN', phone: '' },
      },
    }));
  });
  await page.route('**/api/v1/wallet/me**', (route) => route.fulfill({ json: wallet }));
  await page.goto(partnersUrl + '/wallet');
  await expect(page.getByRole('heading', { name: 'کیف پول هومنتال' })).toBeVisible();
  await expect(page.getByText('تراکنشی ثبت نشده است.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'شارژ سریع کیف پول' })).toHaveCount(0);

  const fieldMode = page.getByRole('button', { name: 'حالت تاریک میدانی' });
  await fieldMode.click();
  await expect(page.locator('html')).toHaveAttribute('data-field-mode', 'dark');
  await page.goto(partnersUrl + '/admin');
  await expect(page.getByRole('heading', { name: 'عدم دسترسی به این بخش' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-field-mode', 'dark');
});

test('the customer home shows wallet status only after authentication', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 850 });
  await page.route('**/api/v1/catalog/schemas**', (route) => route.fulfill({ json: catalog }));
  await page.goto(customerUrl);
  await expect(page.getByRole('region', { name: 'وضعیت حساب' })).toHaveCount(0);
  await page.route('**/api/v1/wallet/me**', (route) => route.fulfill({ json: wallet }));
  await page.route('**/api/v1/orders**', (route) => route.fulfill({ json: { items: [], page: 1, limit: 20, total: 0 } }));
  await page.route('**/api/v1/{warranties/me,properties}', (route) => route.fulfill({ json: [] }));
  await page.evaluate(() => {
    localStorage.setItem('homental-customer-auth', JSON.stringify({
      version: 0, state: {
        accessToken: 'customer-fixture', refreshToken: null,
        user: { id: 'customer-fixture', role: 'CUSTOMER', phone: '' },
      },
    }));
  });
  await page.reload();
  await expect(page.getByRole('link', { name: /موجودی و شارژ کیف پول.*۱۲,۳۴۵/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

for (const [url, heading] of [
  [customerUrl, 'ارتباط با اینترنت قطع است'],
  [partnersUrl, 'اتصال اینترنت در دسترس نیست'],
]) {
  test('serves the offline shell for ' + url, async ({ page, context }) => {
    const optimized = await context.request.get(url + '/_next/image?url=%2Ficons%2Ficon-192.png&w=64&q=75');
    expect(optimized.status()).toBe(404);
    await page.route('**/api/v1/catalog/schemas**', (route) => route.fulfill({ json: catalog }));
    await page.goto(url);
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await context.setOffline(true);
    await page.goto(url + '/offline-smoke-route');
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  });
}
