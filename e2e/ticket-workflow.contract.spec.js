import { expect, test } from '@playwright/test';

test('reporter confirms a resolution, board preserves three columns, and closed ticket has no actions', async ({ page }) => {
  const user = { id: 1, role: 'END_USER', full_name: 'Người gửi' };
  let currentUser = user;
  let ticket = { id: 42, reporter_id: user.id, title: 'Mất kết nối Wi-Fi', ticket_code: 'INC-42',
    priority: 'P3', category_id: 1, status: 'RESOLVED', version: 5, description: 'Thiết bị không kết nối được.',
    assignee_id: 2, assignee_name: 'Kỹ thuật viên A', allowed_actions: ['confirm', 'reopen'], history: [], attachments: [],
    comments: [{ id: 3, author_name: 'Kỹ thuật viên A', visibility: 'public', message: 'Đã thay bộ điều hợp.' }] };
  const writes = [];
  await page.route('**/api/v1/**', async route => {
    const req = route.request();
    const pathname = new URL(req.url()).pathname;
    const respond = json => route.fulfill({ json });
    if (pathname.endsWith('/auth/me')) return respond({ user: currentUser });
    if (pathname.endsWith('/auth/csrf')) return respond({ csrfToken: 'ui-contract-token' });
    if (pathname.endsWith('/categories')) return respond([{ id: 1, name: 'Mạng' }]);
    if (pathname.endsWith('/notifications')) return respond({ items: [], unreadCount: 0 });
    if (pathname.endsWith('/tickets')) return respond({ workflow: true, items: [ticket], page: 1, total: 1, pageSize: 30 });
    if (pathname.endsWith('/tickets/42')) return respond(ticket);
    if (pathname.endsWith('/tickets/42/status') && req.method() === 'PATCH') {
      writes.push(req.postDataJSON());
      ticket = { ...ticket, status: 'CLOSED', version: 6, allowed_actions: [], closed_at: '2026-11-18T07:00:00Z' };
      return respond(ticket);
    }
    return route.fulfill({ status: 404, json: { error: { message: 'Unexpected test request' } } });
  });
  await page.goto('/tickets');
  await expect(page.getByRole('heading', { name: 'Yêu cầu của tôi' })).toBeVisible();
  const request = page.locator('.my-request-card').filter({ hasText: 'Mất kết nối Wi-Fi' });
  await request.getByRole('button', { name: 'Xem và phản hồi' }).click();
  const detail = page.getByRole('dialog');
  await expect(detail.getByText('Đã thay bộ điều hợp.')).toBeVisible();
  await detail.getByLabel('Thao tác').selectOption('confirm');
  await detail.getByRole('button', { name: 'Xác nhận đã khắc phục' }).click();
  await expect(detail.getByText('Đóng lúc')).toBeVisible();
  await expect(detail.getByLabel('Thao tác')).toHaveCount(0);
  expect(writes).toEqual([{ version: 5, status: 'CLOSED' }]);
  await detail.getByRole('button', { name: 'Đóng', exact: true }).click();
  await expect(request).toContainText('Đã đóng');

  currentUser = { id: 2, role: 'IT_AGENT', full_name: 'Kỹ thuật viên A' };
  await page.goto('/kanban');
  await expect(page.locator('.kanban-column')).toHaveCount(3);
  const resolvedColumn = page.locator('.kanban-column').filter({ hasText: '(RESOLVED)' });
  await expect(resolvedColumn.getByRole('button', { name: /Đã đóng/ })).toBeVisible();
});
