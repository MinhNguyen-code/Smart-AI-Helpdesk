import { test, expect } from '@playwright/test';

const categories = [{ id: 91, name: 'Mạng & Kết nối' }, { id: 45, name: 'Phần cứng & Thiết bị' },
  { id: 81, name: 'Phần mềm & Hệ thống LMS' }, { id: 66, name: 'Tài khoản & Quyền truy cập' }];
const defaults = [
  { code: 'NETWORK', name: 'IT Mạng', category: categories[0].name, keywords: ['wifi', 'mất mạng'] },
  { code: 'APPLICATION_LMS', name: 'Ứng dụng / LMS', category: categories[2].name, keywords: ['lms'] },
  { code: 'HARDWARE_ONSITE', name: 'Phần cứng / Tại chỗ', category: categories[1].name, keywords: ['máy in'] },
  { code: 'ACCOUNT_ACCESS', name: 'Tài khoản / Quyền truy cập', category: categories[3].name, keywords: ['mật khẩu'] },
];
const agents = [{ id: 20, full_name: 'An · IT Mạng', email: 'network@example.invalid', open_count: 2 },
  { id: 21, full_name: 'Bình · Ứng dụng', email: 'app@example.invalid', open_count: 1 },
  { id: 22, full_name: 'Chi · Thiết bị', email: 'device@example.invalid', open_count: 3 }];
async function fixtures(page, role = 'ADMIN') {
  const state = { settings: { version: 7, auto_assign: true, max_open_per_agent: 10, units: [], routes: [], agents, categories, defaults },
    role, userId: role === 'IT_AGENT' ? 21 : role === 'END_USER' ? 1 : 10, writes: [], nextConflict: false };
  await page.route('**/api/v1/**', async route => {
    const req = route.request(); const url = new URL(req.url()); const path = url.pathname.replace('/api/v1', '');
    const send = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (req.method() !== 'GET') state.writes.push({ path, method: req.method(), body: req.postDataJSON() });
    if (path === '/auth/me') return send({ user: { id: state.userId, role: state.role, full_name: 'Tài khoản kiểm tra' } });
    if (path === '/auth/csrf') return send({ csrfToken: 'synthetic-ui-only-token' });
    if (path === '/categories') return send(categories);
    if (path === '/agents') return send(agents);
    if (path.startsWith('/notifications')) return send({ items: [], unreadCount: 0 });
    if (path === '/routing/capabilities') return send({ enabled: true });
    if (path === '/routing/me') return send({ enabled: true, version: 7, units: [{ id: 2, name: 'Ứng dụng / LMS', is_available: true }] });
    if (path === '/copilot/ask') {
      await state.waitForGemini;
      return send({ ai_source: 'context-rules', sources: [] });
    }
    if (path === '/chat/management/channels') return send([]);
    if (path === '/routing/settings') {
      if (req.method() === 'PUT') {
        if (state.nextConflict) { state.nextConflict = false; return send({ error: { message: 'Cấu hình đã thay đổi; tải lại trước khi lưu.' } }, 409); }
        state.settings = { ...state.settings, ...req.postDataJSON(), version: state.settings.version + 1 };
        state.settings.units = state.settings.units.map((unit, index) => ({ ...unit, id: index + 1 }));
        return send({ saved: true });
      }
      return send(state.settings);
    }
    const ticket = { id: 900, ticket_code: 'CI-ROUTING-900', title: 'Wifi phòng học mất kết nối', description: 'Không truy cập được wifi trong phòng học.',
      status: 'OPEN', category_id: 91, reporter_id: 1, reporter_name: 'Người báo tổng hợp', assignee_id: 20, assignee_name: agents[0].full_name,
      priority: 'P3', impact: 'individual', version: 3, owner_unit_id: 1, owner_unit_name: 'IT Mạng', routing_status: 'ASSIGNED',
      routing_permissions: { can_handle: false, can_attach: false, can_assign: false, can_route: false, can_read_internal: false },
      comments: [{ id: 1, message: 'Đội mạng đang kiểm tra kết nối.', visibility: 'public', author_name: agents[0].full_name }], history: [], attachments: [] };
    if (path === '/tickets' && req.method()==='POST' && state.exerciseJourney) {
      state.ticket = { ...ticket, ...req.postDataJSON(), comments: [], assignee_id: null, assignee_name: null, routing_status: 'TEAM_QUEUE',
        routing_permissions: { can_assign: true, can_handle: false }, allowed_actions: ['claim'] };
      return send(state.ticket, 201);
    }
    if (path === '/tickets' && state.ticket) return send({ items: [state.ticket], total: 1, page: 1, pageSize: 30, routing: true });
    if (path === '/tickets') return send({ items: [], total: 0, page: 1, pageSize: 30, routing: true });
    if (path === '/tickets/900' && state.ticket) return send(state.ticket);
    if (path === '/tickets/900/assign' && state.ticket) {
      state.ticket = { ...state.ticket, assignee_id: state.userId, assignee_name: agents[0].full_name, version: state.ticket.version+1,
        routing_status: 'ASSIGNED', routing_permissions: { can_handle: true, can_attach: true }, allowed_actions: ['start','reply_public'] };
      return send(state.ticket);
    }
    if (state.ticket && path === '/tickets/900/work') return send({ required: false, progress: {} });
    if (state.ticket && path === '/chat/colleagues') return send([]);
    if (state.ticket && path === '/chat/conversations' && req.method()==='GET') return send({ items: [], suggested: [] });
    if (state.ticket && path === '/chat/conversations' && req.method()==='POST') {
      if (state.failOpening) { state.failOpening=false; return send({error:{message:'Đang đồng bộ hội thoại.'}},503); }
      return send({ id: 54, key:'conversation:54', kind:'TICKET_SUPPORT', name:state.role==='END_USER'?agents[0].full_name:'Người gửi tổng hợp', ticket_id:900, ticket_code: state.ticket.ticket_code, ticket_title:state.ticket.title, ticket_status:'OPEN', assignee_name:state.ticket.assignee_name, can_send:true },201);
    }
    if (state.ticket && path === '/chat/conversations/54/messages' && req.method()==='GET') return send({items:state.messages||[],has_more:false});
    if (state.ticket && path === '/chat/conversations/54/messages' && req.method()==='POST') {
      const message={id:1,sender_id:state.userId,sender_name:'Kỹ thuật viên',sender_role:'IT_AGENT',message:req.postDataJSON().message,created_at:new Date().toISOString()};
      state.messages=[message];return send(message,201);
    }
    if (state.ticket && path === '/chat/conversations/54') return send({id:54,kind:'TICKET_SUPPORT',name:'Người gửi tổng hợp',ticket_id:900,ticket_code:state.ticket.ticket_code,ticket_title:state.ticket.title,can_send:true});
    if (path === '/tickets/900') return state.role === 'ADMIN' ? send(ticket) : send({ error: { message: 'Not found' } }, 404);
    // Fail closed: never pass an unexpected fixture request to a local backend.
    return send({ error: { message: `Unexpected UI fixture endpoint ${req.method()} ${path}` } }, 501);
  });
  return state;
}

test('Admin saves actual memberships/category routes, reads them back and retains draft after a conflict', async ({ page }) => {
  const state = await fixtures(page);
  await page.goto('/routing');
  await page.getByRole('button', { name: 'Tạo bản nháp 4 nhóm ban đầu' }).click();
  await page.getByRole('checkbox', { name: 'IT Mạng: An · IT Mạng', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Ứng dụng / LMS: Bình · Ứng dụng', exact: true }).check();
  await page.getByRole('button', { name: 'Lưu cấu hình phân tuyến' }).click();
  await expect(page.getByRole('status')).toContainText('Đã lưu cấu hình');
  const write = state.writes.find(row => row.path === '/routing/settings');
  expect(write.body.version).toBe(7);
  expect(write.body.units[0].members).toEqual([{ user_id: 20, is_available: true }]);
  expect(write.body.routes.find(row => row.category_id === 91).unit_code).toBe('NETWORK');
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'IT Mạng: An · IT Mạng', exact: true })).toBeChecked();
  await page.screenshot({ path: 'docs/screenshots/ticket-routing-2026-11-25/admin-desktop.png', fullPage: true });
  state.nextConflict = true;
  await page.getByLabel('Tên nhóm NETWORK').fill('Nhóm mạng ca sáng');
  await page.getByRole('button', { name: 'Lưu cấu hình phân tuyến' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Cấu hình đã thay đổi' })).toBeVisible();
  await expect(page.getByLabel('Tên nhóm NETWORK')).toHaveValue('Nhóm mạng ca sáng');
  await expect(page.getByRole('button', { name: 'Lưu cấu hình phân tuyến' })).toBeDisabled();
});

test('Outside-team agent cannot see another team ticket or admin controls', async ({ page }) => {
  const state = await fixtures(page, 'IT_AGENT');
  await page.goto('/kanban');
  await expect(page.getByRole('button').filter({ hasText: 'Wifi phòng học mất kết nối' })).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Phân tuyến & đội hỗ trợ', exact: true })).toHaveCount(0);
  expect(state.writes).toHaveLength(0);
  await page.screenshot({ path: 'docs/screenshots/ticket-routing-2026-11-25/agent-read-only.png', fullPage: true });
});

for (const [width, height] of [[1440, 900], [768, 1024], [390, 844]]) {
  test(`Routing configuration stays usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height }); await fixtures(page);
    await page.goto('/routing');
    await page.getByRole('button', { name: 'Tạo bản nháp 4 nhóm ban đầu' }).click();
    await expect(page.getByRole('button', { name: 'Lưu cấu hình phân tuyến' })).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await page.screenshot({ path: `docs/screenshots/ticket-routing-2026-11-25/admin-${width}.png`, fullPage: true });
  });
}

test('Reporter can choose automatic category on direct navigation to the creation screen', async ({ page }) => {
  await fixtures(page, 'END_USER'); await page.goto('/tickets/new');
  await expect(page.getByLabel('Danh mục *')).toHaveValue('auto');
  await expect(page.getByRole('option', { name: 'Tự động phân loại' })).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Phân tuyến & đội hỗ trợ', exact: true })).toHaveCount(0);
});

test('Self-help appears while writing; assigned agent opens and sends ticket chat after a retry', async ({ page }) => {
  const state = await fixtures(page, 'END_USER');
  state.exerciseJourney = true;
  await page.goto('/tickets/new');
  async function start() {
    await page.getByRole('textbox',{name:'Tiêu đề sự cố *'}).fill('Không kết nối được Wi-Fi');
    await page.getByRole('textbox',{name:'Mô tả chi tiết *'}).fill('Thiết bị cá nhân không kết nối được Wi-Fi.');
    await expect(page.getByRole('heading',{name:'Gợi ý khắc phục'})).toBeVisible();
    expect(state.writes.filter(write => write.path==='/tickets')).toHaveLength(0);
    expect(state.writes.filter(write => write.path==='/copilot/ask')).toHaveLength(0);
  }
  await start();
  await page.screenshot({path:'work/inline-ticket-help/edge-self-help.png',fullPage:true});
  await page.getByRole('button',{name:'Đã tự xử lý được'}).click();
  await expect(page.getByText(/Chưa tạo ticket/)).toBeVisible();
  await page.getByRole('button',{name:'Về yêu cầu của tôi'}).click();
  await page.setViewportSize({width:390,height:844});
  await page.goto('/tickets/new');
  await start();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
  await page.getByLabel('Kết quả đã thử (tùy chọn)').fill('Đã thử đúng mạng Wi-Fi, vẫn lỗi.');
  await page.getByText('Gợi ý thêm với Gemini',{exact:true}).click();
  await page.screenshot({path:'work/inline-ticket-help/edge-self-help-mobile.png',fullPage:true});
  expect(state.writes.filter(write => write.path==='/copilot/ask')).toHaveLength(0);
  let finishGemini;
  state.waitForGemini = new Promise(resolve => { finishGemini = resolve; });
  await page.getByRole('button',{name:'Đồng ý gửi tiêu đề tới Gemini'}).click();
  await expect.poll(()=>state.writes.filter(write=>write.path==='/copilot/ask').map(write=>write.body)).toEqual([
    {prompt:'Sự cố IT: Không kết nối được Wi-Fi',locale:'vi',use_ai:true},
  ]);
  await page.getByRole('button',{name:'Gửi yêu cầu',exact:true}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  finishGemini();
  const submitted=state.writes.filter(write=>write.path==='/tickets');
  expect(submitted).toHaveLength(1);
  expect(submitted[0].body.description).toContain('Đã thử đúng mạng Wi-Fi, vẫn lỗi.');
  expect(state.writes.filter(write=>write.path==='/copilot/ask')).toHaveLength(1);

  state.role='IT_AGENT';state.userId=20;
  await page.goto('/tickets');
  await page.getByRole('button',{name:'Mở hồ sơ'}).click();
  await page.getByLabel('Thao tác', { exact: true }).selectOption('claim');
  await page.getByRole('button',{name:'Nhận ticket',exact:true}).click();
  state.failOpening=true;
  await page.getByRole('button',{name:'Nhắn người gửi'}).click();
  await expect(page.getByRole('button',{name:'Thử mở lại hội thoại'})).toBeVisible();
  expect(state.writes.filter(write=>write.path==='/chat/conversations')).toHaveLength(1);
  await page.getByRole('button',{name:'Thử mở lại hội thoại'}).click();
  await expect(page.getByLabel('Nhập nội dung tin nhắn')).toBeEnabled();
  await page.getByLabel('Nhập nội dung tin nhắn').fill('Bạn giúp tôi kiểm tra lại tên mạng nhé.');
  await page.getByRole('button',{name:'Gửi tin nhắn',exact:true}).click();
  await expect(page.getByRole('log').getByText('Bạn giúp tôi kiểm tra lại tên mạng nhé.')).toBeVisible();

  state.role='END_USER';state.userId=1;
  await page.goto('/tickets');
  await page.getByRole('button',{name:'Xem và phản hồi'}).click();
  await page.getByRole('button',{name:'Nhắn kỹ thuật viên'}).click();
  await expect(page.getByRole('log').getByText('Bạn giúp tôi kiểm tra lại tên mạng nhé.')).toBeVisible();
});
