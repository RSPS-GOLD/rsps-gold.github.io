import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tools/browser',
  forbidOnly: !!process.env.CI,
  timeout: 120_000,
  workers: 1,
  reporter: 'list',
  use: { channel: process.env.PLAYWRIGHT_CHANNEL || undefined, baseURL: 'http://127.0.0.1:4173', viewport: {width:390,height:844}, locale:'en-US', trace:'retain-on-failure' },
  webServer: { command:'node tools/test-server.mjs', url:'http://127.0.0.1:4173', reuseExistingServer:false },
});
