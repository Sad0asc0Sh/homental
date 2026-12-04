import { defineConfig } from '@playwright/test';

const customerUrl = 'http://127.0.0.1:3101';
const partnersUrl = 'http://127.0.0.1:3102';

export default defineConfig({
  testDir: './tests/frontend',
  forbidOnly: Boolean(process.env['CI']),
  timeout: 25_000,
  workers: 2,
  use: { trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    {
      name: 'webkit',
      use: { browserName: 'webkit' },
      testMatch: ['order-route.spec.ts', 'pwa.spec.ts'],
    },
  ],
  webServer: [
    {
      command: 'node tests/frontend/start-standalone.cjs customer 3101',
      url: customerUrl,
      timeout: 45_000,
    },
    {
      command: 'node tests/frontend/start-standalone.cjs partners 3102',
      url: partnersUrl,
      timeout: 45_000,
    },
  ],
});
