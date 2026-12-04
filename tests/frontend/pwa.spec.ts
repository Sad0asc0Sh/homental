import { expect, test as base } from '@playwright/test';
import { privatePath, startPwaOrigin } from './pwa-origin';

const portals = [
  { name: 'customer', url: 'http://127.0.0.1:3101', offlineHeading: 'ارتباط با اینترنت قطع است' },
  { name: 'partners', url: 'http://127.0.0.1:3102', offlineHeading: 'اتصال اینترنت در دسترس نیست' },
] as const;

const test = base.extend<{
  startOrigin: (portal: string) => Promise<string>;
}>({
  startOrigin: async ({}, use) => {
    let origin: Awaited<ReturnType<typeof startPwaOrigin>> | undefined;
    try {
      await use(async (portal) => {
        origin = await startPwaOrigin(portal);
        return origin.url;
      });
    } finally {
      await origin?.close();
    }
  },
});

for (const { name, url, offlineHeading } of portals) {
  test(name + ' precaches public assets and bypasses private API responses', async ({ page, context, startOrigin }) => {
    const origin = await startOrigin(url);
    const manifest = await context.request.get(origin + '/manifest.webmanifest');
    expect(manifest.ok()).toBe(true);
    expect(manifest.headers()['content-type']).toContain('application/manifest+json');
    const metadata = await manifest.json();
    expect(metadata).toMatchObject({ display: 'standalone', start_url: '/', lang: 'fa', dir: 'rtl' });
    expect(metadata.icons).toHaveLength(4);
    for (const { src, type } of metadata.icons) {
      const icon = await context.request.get(origin + src);
      expect(icon.ok()).toBe(true);
      expect(icon.headers()['content-type']).toContain(type);
    }

    const sw = await context.request.get(origin + '/sw.js');
    expect(sw.headers()['cache-control']).toContain('no-store');
    const cachePrefix = 'homental-' + name + '-static-';
    await page.goto(origin + '/offline');
    await page.evaluate(async (prefix) => {
      await caches.open(prefix + 'expired-test');
      await caches.open('unrelated-test-cache');
    }, cachePrefix);
    await page.route('**/api/v1/catalog/schemas**', (route) => route.fulfill({ json: { pillars: [] } }));
    await page.goto(origin);
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    const registration = await page.evaluate(async () => {
      const worker = await navigator.serviceWorker.ready;
      await worker.update();
      return { scope: worker.scope, updateViaCache: worker.updateViaCache, cacheKeys: await caches.keys() };
    });
    expect(registration.scope).toBe(origin + '/');
    expect(registration.updateViaCache).toBe('none');
    expect(registration.cacheKeys.filter((key) => key.startsWith(cachePrefix))).toHaveLength(1);
    expect(registration.cacheKeys).not.toContain(cachePrefix + 'expired-test');
    expect(registration.cacheKeys).toContain('unrelated-test-cache');

    const privateResponses = await page.evaluate(async (path) => {
      const first = await fetch(path, { headers: { Authorization: 'Bearer first-fixture' } });
      const second = await fetch(path, { headers: { Authorization: 'Bearer second-fixture' } });
      return { first: await first.json(), second: await second.json(), cached: Boolean(await caches.match(path)) };
    }, privatePath);
    expect(privateResponses).toEqual({ first: { account: 'first' }, second: { account: 'second' }, cached: false });

    await context.setOffline(true);
    await page.goto(origin + '/pwa-migration-offline');
    await expect(page.getByRole('heading', { name: offlineHeading })).toBeVisible();
  });

  test(name + ' routes the Capacitor back event through browser history', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'Capacitor', { value: {
        getPlatform: () => 'android',
        isNativePlatform: () => true,
        Plugins: { App: {
          addListener: (name: string, handler: () => void) => {
            window.addEventListener(name, handler);
            return Promise.resolve({ remove: () => window.removeEventListener(name, handler) });
          },
        } },
      } });
    });
    await page.route('**/api/v1/catalog/schemas**', (route) => route.fulfill({ json: { pillars: [] } }));
    await page.goto(url + '/offline');
    await page.goto(url);
    await expect(page.locator('html')).toHaveAttribute('data-platform', 'android-capacitor');
    await page.evaluate(() => window.dispatchEvent(new Event('backButton')));
    await expect(page).toHaveURL(url + '/offline');
  });
}
