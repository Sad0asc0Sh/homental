import { expect, test } from '@playwright/test';

test('an authenticated deep link uses its order ID after hydration', async ({ page }) => {
  const id = '25ebe3b6-53ef-452b-89d7-e57b27800b10';
  const denied = 'این سفارش در دسترس نیست.';
  await page.addInitScript(() => {
    localStorage.setItem('homental-customer-auth', JSON.stringify({
      version: 0,
      state: {
        accessToken: 'fixture-access',
        refreshToken: null,
        user: { id: 'fixture-customer', role: 'CUSTOMER', phone: '' },
      },
    }));
  });
  await page.route('**/api/v1/orders/**', (route) => route.fulfill({
    status: 404,
    json: { message: denied },
  }));

  const request = page.waitForRequest((request) => new URL(request.url()).pathname === '/api/v1/orders/' + id);
  const response = await page.goto('http://127.0.0.1:3101/order/' + id);
  expect(response?.ok()).toBe(true);
  expect((await request).headers()['authorization']).toBe('Bearer fixture-access');
  await expect(page.getByText(denied)).toBeVisible();
});
