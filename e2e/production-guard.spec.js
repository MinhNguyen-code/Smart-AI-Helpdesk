import { test, expect } from '@playwright/test';

test('production build never exposes sample Admin screens through preview query', async ({ page }) => {
  await page.route('**/api/v1/auth/me', route => route.fulfill({
    status: 401,
    contentType: 'application/json',
    body: JSON.stringify({ error: { message: 'Unauthenticated' } }),
  }));
  for (const route of ['/kanban', '/rules', '/dashboard', '/users', '/tools', '/technical-tools', '/guides', '/diagnostics', '/catalog', '/runbooks', '/devices', '/incidents', '/service-status', '/assistant', '/appointments']) {
    await page.goto(`${route}?preview=1`);
    await expect(page.getByRole('heading', { name: 'Đăng nhập hệ thống' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Xem giao diện mẫu/ })).toHaveCount(0);
    await expect(page.locator('.preview-bar')).toHaveCount(0);
  }
});
