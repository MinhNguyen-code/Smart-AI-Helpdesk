import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const output = path.resolve(process.argv[2] || 'docs/screenshots/dashboard-redesign/current');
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
    const context = await browser.newContext({
      viewport: { width: size.width, height: size.height },
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();

    await page.goto(`${origin}/?preview=1`);
    await page.getByRole('heading', { name: 'Tổng quan', level: 1 }).waitFor();

    // Verify 4 KPI cards
    assert.equal(await page.locator('.dash-kpi-card').count(), 4);
    // Verify 3 ticket workflow columns
    assert.equal(await page.locator('.dash-workflow-col').count(), 3);
    // Verify high-priority table
    assert.equal(await page.locator('.dash-hp-table').count(), 1);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    assert.equal(overflow, false, `${size.name} Dashboard Overview overflows horizontally`);

    await page.screenshot({
      path: path.join(output, `${size.name}.png`),
      fullPage: size.width <= 1024,
    });

    if (size.name === 'desktop-1440x900') {
      // Test sidebar collapse & persistence
      const collapseBtn = page.getByRole('button', { name: 'Thu gọn thanh điều hướng' });
      assert.equal(await collapseBtn.getAttribute('aria-expanded'), 'true');
      await collapseBtn.click();
      assert.equal(await page.locator('#workspace-navigation').evaluate(el => el.classList.contains('collapsed')), true);
      const sidebarBox = await page.locator('#workspace-navigation').boundingBox();
      assert.ok(sidebarBox.width >= 68 && sidebarBox.width <= 76, `Collapsed width ${sidebarBox.width}px out of range`);

      await page.screenshot({ path: path.join(output, 'desktop-1440x900-collapsed.png') });

      // Expand back
      const expandBtn = page.getByRole('button', { name: 'Mở rộng thanh điều hướng' });
      assert.equal(await expandBtn.getAttribute('aria-expanded'), 'false');
      await expandBtn.click();
      assert.equal(await page.locator('#workspace-navigation').evaluate(el => el.classList.contains('collapsed')), false);
    }

    if (size.name === 'mobile-390x844') {
      // Test mobile drawer
      const menuBtn = page.getByRole('button', { name: 'Mở điều hướng' });
      await menuBtn.click();
      assert.equal(await menuBtn.getAttribute('aria-expanded'), 'true');
      await page.screenshot({ path: path.join(output, 'mobile-390x844-drawer.png') });
      await page.getByRole('button', { name: 'Đóng điều hướng' }).click({ position: { x: size.width - 12, y: 120 } });
      assert.equal(await menuBtn.getAttribute('aria-expanded'), 'false');
    }

    results.push({ viewport: size.name, horizontalOverflow: overflow, kpiCount: 4, workflowColumns: 3 });
    await context.close();
  }
} finally {
  await browser.close();
}

process.stdout.write(`${JSON.stringify({ output, results })}\n`);
