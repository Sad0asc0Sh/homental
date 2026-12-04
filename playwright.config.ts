import { defineConfig } from '@playwright/test';

const customerUrl = 'http://127.0.0.1:3101';
const partnersUrl = 'http://127.0.0.1:3102';

export default defineConfig({
  testDir: './tests/frontend',
  forbidOnly: Boolean(process.env['CI']),
  timeout: 25_000,
  workers: 2,
  use: { browserName: 'chromium', trace: 'retain-on-failure' },
  webServer: [
    {
      command: 'node ../../node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3101',
      cwd: './apps/customer',
      url: customerUrl,
      timeout: 45_000,
    },
    {
      command: 'node ../../node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3102',
      cwd: './apps/partners',
      url: partnersUrl,
      timeout: 45_000,
    },
  ],
});
