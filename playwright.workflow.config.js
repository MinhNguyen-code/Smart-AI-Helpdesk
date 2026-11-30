import { defineConfig } from '@playwright/test';

// Browser UI contract only: Vite serves React; every helpdesk API call is intercepted.
export default defineConfig({
  testDir: './e2e',
  testMatch: 'ticket-workflow.contract.spec.js',
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:5197', browserName: 'chromium', channel: 'msedge' },
  webServer: {
    command: 'npm.cmd run dev:client -- --host 127.0.0.1 --port 5197 --strictPort',
    url: 'http://127.0.0.1:5197',
    reuseExistingServer: false,
  },
});
