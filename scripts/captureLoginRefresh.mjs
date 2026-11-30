import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

// Read-only visual evidence. A fresh output directory prevents overwriting earlier screenshots.
const output = path.resolve(process.argv[2] || 'docs/screenshots/login-refresh/current');
const origin = process.env.CAPTURE_BASE_URL || 'http://127.0.0.1:5173';
if (existsSync(output)) throw new Error(`Capture directory already exists: ${output}`);
await mkdir(output, { recursive: true });

const sizes = [
  { name: 'desktop-1920x1080', width: 1920, height: 1080 },
  { name: 'desktop-1440x900', width: 1440, height: 900 },
  { name: 'desktop-1366x768', width: 1366, height: 768 },
  { name: 'tablet-1024x768', width: 1024, height: 768 },
  { name: 'tablet-768x1024', width: 768, height: 1024 },
  { name: 'mobile-390x844', width: 390, height: 844 },
];
const results = [];
const browser = await chromium.launch({ channel: 'msedge', headless: true });

try {
  for (const size of sizes) {
    const page = await browser.newPage({
      viewport: { width: size.width, height: size.height },
      reducedMotion: 'reduce',
    });
    const consoleErrors = [];
    page.on('console', msg => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', err => consoleErrors.push(err.message));

    await page.goto(`${origin}/login`);
    await page.locator('#login-title').waitFor();
    const google = page.getByRole('link', { name: /Tiếp tục với Google/i });
    assert.equal(await google.getAttribute('href'), '/api/v1/auth/google');
    assert.equal(await page.locator('.login-feature-card').count(), 4);
    assert.equal(await page.getByText(/INC-1024/i).count(), 0);
    assert.equal(await page.getByText(/Xem bàn hỗ trợ 3D/i).count(), 0);
    assert.equal(await page.getByText(/Xem bản hỗ trợ 3D/i).count(), 0);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    assert.equal(overflow, false, `${size.name} Login overflows horizontally`);
    const cta = await google.boundingBox();
    assert.ok(cta && cta.y >= 0 && cta.y + cta.height <= size.height, `${size.name} Google action outside viewport`);
    await page.screenshot({ path: path.join(output, `${size.name}.png`), fullPage: size.width <= 900 });
    results.push({ viewport: size.name, horizontalOverflow: overflow, googleVisible: true, consoleErrors: consoleErrors.length });
    await page.close();
  }
} finally {
  await browser.close();
}

process.stdout.write(`${JSON.stringify({ output, results })}\n`);
