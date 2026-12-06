import { defineConfig } from '@playwright/test';

const channel = process.platform === 'win32' ? 'msedge' : undefined;

const argProject = process.argv
  .find(arg => arg.startsWith('--project='))
  ?.split('=')[1];
const suite = process.env.PLAYWRIGHT_SUITE || argProject || 'preview';

const suites = {
  toolbox: {
    testMatch: 'toolbox.spec.js',
    timeout: 30000,
    workers: 1,
    use: { baseURL:'http://127.0.0.1:5193',browserName:'chromium',channel,
      launchOptions:{args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']} },
    webServer: {command:'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5193 --strictPort',url:'http://127.0.0.1:5193/login',reuseExistingServer:false,timeout:30000},
  },
  preview: {
    testMatch: ['wireframe.spec.js', 'design-review.spec.js', 'private-files.spec.js'],
    timeout: 30000,
    workers: 2,
    use: { baseURL: 'http://127.0.0.1:5187', browserName: 'chromium', channel },
    webServer: {
      command: 'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5187 --strictPort',
      url: 'http://127.0.0.1:5187/login',
      reuseExistingServer: false,
      timeout: 30000,
      env: { VITE_API_BASE_URL: '/api/v1' },
    },
  },
  routing: {
    testMatch: 'routing.contract.spec.js',
    timeout: 30000,
    workers: 1,
    use: {
      baseURL: 'http://127.0.0.1:5188',
      browserName: 'chromium',
      channel,
      headless: true,
      viewport: { width: 1440, height: 900 },
    },
    webServer: {
      command: 'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5188 --strictPort',
      url: 'http://127.0.0.1:5188',
      reuseExistingServer: false,
      env: { VITE_API_BASE_URL: '/api/v1' },
      stdout: 'ignore',
      stderr: 'pipe',
    },
  },
  workflow: {
    testMatch: 'ticket-workflow.contract.spec.js',
    timeout: 30000,
    workers: 1,
    use: { baseURL: 'http://127.0.0.1:5197', browserName: 'chromium', channel },
    webServer: {
      command: 'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5197 --strictPort',
      url: 'http://127.0.0.1:5197',
      reuseExistingServer: false,
    },
  },
  production: {
    testMatch: [
      'production-guard.spec.js',
      'production-states.spec.js',
      'ticket-pagination.spec.js',
      'agent-queues.spec.js',
    ],
    timeout: 30000,
    workers: 2,
    use: { baseURL: 'http://127.0.0.1:4173', browserName: 'chromium', channel },
    webServer: {
      command: 'node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4173 --strictPort',
      url: 'http://127.0.0.1:4173/login',
      reuseExistingServer: false,
      timeout: 30000,
    },
  },
  benchmark: {
    testMatch: 'production-benchmark.spec.js',
    timeout: 180000,
    workers: 1,
    use: { baseURL: 'http://127.0.0.1:4173', browserName: 'chromium', channel },
    webServer: {
      command: 'node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4173 --strictPort',
      url: 'http://127.0.0.1:4173/login',
      reuseExistingServer: false,
      timeout: 30000,
    },
  },
  live: {
    testMatch: 'live-api.spec.js',
    timeout: 90000,
    workers: 1,
    use: { baseURL: 'http://127.0.0.1:5174', browserName: 'chromium', channel },
    webServer: [
      {
        command: 'node server/src/index.js',
        url: 'http://127.0.0.1:5001/api/v1/ready',
        env: { NODE_ENV: 'test', PORT: '5001', CLIENT_URL: 'http://127.0.0.1:5174' },
        reuseExistingServer: false,
        timeout: 30000,
      },
      {
        command: 'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5174 --strictPort',
        url: 'http://127.0.0.1:5174/login',
        env: { VITE_API_BASE_URL: 'http://127.0.0.1:5001/api/v1' },
        reuseExistingServer: false,
        timeout: 30000,
      },
    ],
  },
};

const active = suites[suite] || suites.preview;

export default defineConfig({
  testDir: './e2e',
  testMatch: active.testMatch,
  timeout: active.timeout,
  retries: 0,
  reporter: 'list',
  workers: active.workers,
  use: active.use,
  webServer: active.webServer,
});
