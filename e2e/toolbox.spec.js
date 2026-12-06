import {test,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
const shots='docs/screenshots/toolbox-2.0';
async function session(page,role='END_USER'){
 const requests=[];
 await page.route('**/api/v1/**',async route=>{
  const url=new URL(route.request().url()),path=url.pathname.replace('/api/v1','');requests.push(path);
  let body={};
  if(path==='/auth/me')body={user:{id:role==='END_USER'?3:2,role,full_name:'Người dùng kiểm thử'}};
  else if(path==='/notifications')body={items:[],unreadCount:0};
  else if(path==='/tickets/filter-options')body={units:[]};
  else if(path==='/tickets')body={items:[],total:0};
  else if(path==='/categories')body=[{id:1,name:'Mạng',is_active:1}];
  else if(path==='/agents')body=[];
  else if(path==='/knowledge')body={items:[{id:'KB-network',title:'Hỗ trợ VPN',version:'test-v1',steps:['Kiểm tra kết nối VPN theo hướng dẫn IT.']}]};
  else if(path==='/portal')body={counts:{},recent:[],updates:[],unread:0};
  else if(path==='/health')body={status:'ok'};
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
 });return requests;
}

test('role navigation, device controls, report opt-in and ticket draft',async({page})=>{
 const requests=await session(page);await page.goto('/tools');
 await expect(page.getByRole('heading',{name:'Bộ công cụ IT',exact:true})).toBeVisible();
 expect(requests.filter(path=>path==='/auth/me')).toHaveLength(1);
 expect(requests).not.toContain('/tickets');expect(requests).not.toContain('/categories');
 expect(requests).not.toContain('/tickets/filter-options');
 await expect(page.getByRole('link',{name:'Công cụ kỹ thuật',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:/Kết nối & phản hồi HTTP/}).click();
 await page.getByRole('button',{name:'Kiểm tra HTTP & đo phản hồi'}).click();
 await expect(page.getByRole('status').getByText(/Lần 3: HTTP 200/)).toBeVisible();
 await expect(page.getByRole('checkbox')).not.toBeChecked();await page.getByRole('checkbox').check();
 await page.getByRole('button',{name:'Tất cả công cụ'}).click();
 await page.getByRole('button',{name:/Kiểm tra bàn phím/}).click();
 await page.getByRole('group',{name:'Vùng kiểm tra bàn phím'}).focus();await page.keyboard.press('a');
 await expect(page.getByText('Mã phím gần nhất: KeyA')).toBeVisible();
 await page.getByRole('button',{name:'Ghi kết quả bàn phím'}).click();
 await page.getByRole('button',{name:'Tất cả công cụ'}).click();
 await page.getByRole('button',{name:/Độ mạnh mật khẩu/}).click();await page.getByLabel('Chuỗi cần đánh giá').fill('DoNotUpload#6789Long');
 await page.getByRole('button',{name:'Chỉ ghi nhận đánh giá'}).click();
 await page.getByRole('button',{name:/Mở trình tạo báo cáo đầy đủ/}).click();
 await expect(page.locator('.report-preview pre')).not.toContainText('DoNotUpload');
 await expect(page.locator('.report-preview pre')).toContainText('HTTP 200');
 await expect(page.locator('.report-preview pre')).not.toContainText('KeyA');
 const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Tải JSON',exact:true}).click()]);
 const stream=await download.createReadStream();let downloaded='';for await(const chunk of stream)downloaded+=chunk;
 expect(JSON.parse(downloaded).results).toHaveLength(1);expect(downloaded).not.toContain('DoNotUpload');expect(downloaded).toContain('HTTP 200');
 await page.getByRole('button',{name:'Đưa vào bản nháp yêu cầu hỗ trợ'}).click();
 await expect(page).toHaveURL(/\/tickets\/new/);await expect(page.getByLabel(/Mô tả chi tiết/)).toHaveValue(/HTTP 200/);
 await page.goBack();await expect(page.getByRole('heading',{name:'Bộ công cụ IT',exact:true})).toBeVisible();await expect(page.getByRole('checkbox').first()).toBeChecked();
 expect(requests.filter(path=>path==='/auth/me')).toHaveLength(1);
 await page.goto('/technical-tools');await expect(page).toHaveURL(/\/$/);
});

test('actual workers: subnet, JSON inert values, log summary, diff, hash, timestamp and hung Regex',async({page})=>{
 const requests=await session(page,'IT_AGENT');await page.goto('/technical-tools');
 await page.getByRole('button',{name:/IPv4 Subnet Calculator/}).click();await page.getByLabel('IPv4/CIDR').fill('255.255.255.255/31');await page.getByRole('button',{name:'Tính subnet'}).click();
 await expect(page.getByText('255.255.255.254',{exact:true}).first()).toBeVisible();
 expect(requests).not.toContain('/tickets/filter-options');expect(requests).not.toContain('/tickets');
 async function open(name){await page.getByRole('button',{name:'Tất cả công cụ'}).click();await page.getByRole('button',{name}).click();}
 await open(/JSON Formatter/);await page.getByLabel('Nội dung đầu vào').fill('{"html":"<img src=x onerror=alert(1)>","ok":true}');await page.getByRole('button',{name:'Định dạng JSON',exact:true}).click();
 await expect(page.locator('.tool-result pre')).toContainText('"ok": true');await expect(page.locator('.tool-result img')).toHaveCount(0);
 await open(/Log Analyzer/);await page.getByLabel('Nội dung đầu vào').fill('ERROR HTTP 503 token=PRIVATE\nWARN retry\nINFO ready');await page.getByRole('button',{name:'Phân tích log',exact:true}).click();await expect(page.locator('.tool-result')).toContainText('"error": 1');await expect(page.locator('.tool-result')).not.toContainText('PRIVATE');
 await open(/Configuration\/Text Diff/);await page.getByLabel('Văn bản trước').fill('a\nb');await page.getByLabel('Văn bản sau').fill('a\nc');await page.getByRole('button',{name:'So sánh văn bản',exact:true}).click();await expect(page.locator('.tool-result')).toContainText('Thêm 1 dòng · Xóa 1 dòng');
 await open(/File Checksum/);await page.getByLabel('File cần tính').setInputFiles({name:'abc.txt',mimeType:'text/plain',buffer:Buffer.from('abc')});await page.getByRole('button',{name:'Tính SHA-256'}).click();await expect(page.locator('.tool-result pre')).toHaveText('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
 await open(/Timestamp Converter/);await page.getByLabel('Timestamp hoặc ISO 8601').fill('2026-12-03T10:00:00+07:00');await page.getByRole('button',{name:'Chuyển đổi thời gian'}).click();await expect(page.locator('.tool-result')).toContainText('2026-12-03T03:00:00.000Z');
 await open(/Regex Tester/);await page.getByLabel('Biểu thức Regex').fill('(a+)+$');await page.getByLabel('Nội dung đầu vào').fill('a'.repeat(80)+'!');await page.getByRole('button',{name:'Kiểm tra Regex',exact:true}).click();await expect(page.getByRole('alert')).toContainText('vượt thời gian');
 await page.getByLabel('Biểu thức Regex').fill('abc');await page.getByLabel('Nội dung đầu vào').fill('abc abc');await page.getByRole('button',{name:'Kiểm tra Regex',exact:true}).click();await expect(page.locator('.tool-result')).toContainText('2 kết quả');
 await open(/Error Lookup/);await page.getByLabel('Từ khóa lỗi hoặc triệu chứng').fill('VPN');await page.getByRole('button',{name:'Tra cứu hướng dẫn'}).click();await expect(page.locator('.tool-result')).toContainText('KB-network');
});

test('synthetic media streams stop after navigation; screen patterns and compatibility work',async({page})=>{
 await session(page);await page.goto('/tools');
 await page.addInitScript(()=>{const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);window.__streams=[];navigator.mediaDevices.getUserMedia=async options=>{const stream=await original(options);window.__streams.push(stream);return stream;};});
 await page.reload();await page.getByRole('button',{name:/Kiểm tra webcam/}).click();await page.getByRole('button',{name:'Bật Webcam'}).click();await expect(page.getByRole('button',{name:'Dừng thiết bị & ghi kết quả'})).toBeEnabled();
 await page.getByRole('button',{name:'Tất cả công cụ'}).click();expect(await page.evaluate(()=>window.__streams.every(stream=>stream.getTracks().every(track=>track.readyState==='ended')))).toBe(true);
 await page.getByRole('button',{name:/Kiểm tra microphone/}).click();await page.getByRole('button',{name:'Bật Microphone'}).click();await expect(page.getByRole('button',{name:'Dừng thiết bị & ghi kết quả'})).toBeEnabled();await page.getByRole('button',{name:'Dừng thiết bị & ghi kết quả'}).click();expect(await page.evaluate(()=>window.__streams.every(stream=>stream.getTracks().every(track=>track.readyState==='ended')))).toBe(true);
 await page.getByRole('button',{name:'Tất cả công cụ'}).click();await page.getByRole('button',{name:/Kiểm tra màn hình/}).click();await page.getByRole('button',{name:'Mở mẫu màu màn hình'}).click();await page.getByRole('button',{name:'Đỏ',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCSS('background-color','rgb(255, 0, 0)');await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).not.toBeVisible();
 await page.getByRole('button',{name:'Tất cả công cụ'}).click();await page.getByRole('button',{name:/Kiểm tra loa/}).click();await page.getByRole('button',{name:'Phát âm kiểm tra'}).click();await expect(page.getByRole('button',{name:'Tôi nghe được âm'})).toBeVisible();
 await page.getByRole('button',{name:'Tất cả công cụ'}).click();await page.getByRole('button',{name:/Tương thích trình duyệt/}).click();await page.getByRole('button',{name:'Đọc khả năng tương thích'}).click();await expect(page.locator('.tool-result')).toContainText('Web Worker: Hỗ trợ');
});

test('Light/Dark, responsive layouts and 200 percent layout equivalent remain usable',async({page})=>{
 await mkdir(shots,{recursive:true});await session(page,'ADMIN');await page.goto('/tools');await expect(page.getByRole('heading',{name:'Bộ công cụ IT',exact:true})).toBeVisible();
 for(const width of [1440,1280,950,768,390]){
  await page.setViewportSize({width,height:width===390?844:900});
  await expect(page.locator('.main')).toHaveCSS('margin-left',width>850?'256px':'0px');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  const bounds=await page.locator('.toolbox-header').boundingBox();expect(bounds.x).toBeGreaterThanOrEqual(width>850?256:0);
 }
 await page.setViewportSize({width:1440,height:1000});await expect(page.locator('.main')).toHaveCSS('margin-left','256px');await page.screenshot({path:shots+'/smart-light.png',fullPage:false,animations:'disabled'});
 await page.evaluate(()=>{document.documentElement.dataset.theme='dark';localStorage.setItem('sihdesk.theme','dark');});await page.screenshot({path:shots+'/smart-dark.png',fullPage:false,animations:'disabled'});
 await page.goto('/technical-tools');await expect(page.getByRole('heading',{name:'Bộ công cụ kỹ thuật',exact:true})).toBeVisible();await page.screenshot({path:shots+'/technical-dark.png',fullPage:false,animations:'disabled'});
 await page.setViewportSize({width:390,height:844});await expect(page.locator('.main')).toHaveCSS('margin-left','0px');await page.screenshot({path:shots+'/technical-mobile.png',fullPage:false,animations:'disabled'});
 // 720 CSS px at DPR 2 gives the 1440px output/layout of 200% desktop zoom.
 const context=await page.context().browser().newContext({viewport:{width:720,height:500},deviceScaleFactor:2});
 const zoom=await context.newPage();await session(zoom,'ADMIN');await zoom.goto('http://127.0.0.1:5193/technical-tools');await expect(zoom.getByRole('heading',{name:'Bộ công cụ kỹ thuật',exact:true})).toBeVisible();expect(await zoom.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);await zoom.screenshot({path:shots+'/zoom-200-equivalent.png',animations:'disabled'});await context.close();
});
