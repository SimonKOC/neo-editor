import { get } from 'node:http';
import { expect, test, type Page } from '@playwright/test';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const buffer = Buffer.from(PNG, 'base64');
const DATA = `data:image/png;base64,${PNG}`;
const URL_PATTERN = /src="\/uploads\/\d{4}\/\d{2}\/[\da-f-]{36}\.png"/;
const getHTML = (page: Page): Promise<string> => page.evaluate(() => (window as any).editor.getHTML());
const setHTML = (page: Page, html: string) => page.evaluate((value) => (window as any).editor.setHTML(value), html);
const embed = (page: Page): Promise<boolean> => page.evaluate(() => (window as any).editor.uploadEmbeddedImages());
const paste = (page: Page, html: string) =>
  page.evaluate((value) => {
    const data = new DataTransfer();
    data.setData('text/html', value);
    document.querySelector('.oe-content')!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, html);

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.locator('.oe-content').click();
});

test('넣은 이미지는 서버에 저장되고 본문에는 주소만 들어간다', async ({ page }) => {
  const chooser = page.waitForEvent('filechooser');
  await page.locator('.oe-toolbar').getByRole('button', { name: '이미지 넣기', exact: true }).click();
  await (await chooser).setFiles({ name: '../그림.png', mimeType: 'image/png', buffer });
  await expect(page.locator('.oe-content img')).toBeVisible();
  const html = await getHTML(page);
  expect(html).toMatch(URL_PATTERN);
  expect(html).not.toContain('base64');
  const saved = await page.request.get(/src="([^"]+)"/.exec(html)![1]);
  expect(saved.headers()['content-type']).toBe('image/png');
  expect(await saved.body()).toEqual(buffer);
  // 도메인 없는 주소의 이미지는 메일에 첨부된다.
  const mail = await page.evaluate(async () => {
    const { html, attachments } = await (window as any).editor.exportEmail();
    return { html, count: attachments.length };
  });
  expect(mail.count).toBe(1);
  expect(mail.html).toContain('src="cid:');
});

test('붙여넣은 HTML 속 base64 이미지도 자동으로 올린다', async ({ page }) => {
  await paste(page, `<p>글</p><img src="${DATA}" width="30" height="20"><p>끝</p>`);
  await expect.poll(() => getHTML(page)).toMatch(URL_PATTERN);
  const html = await getHTML(page);
  expect(html).not.toContain('base64');
  expect(html).toContain('width="30" height="20"');
  expect(await page.evaluate(() => (window as any).editor.isUploading())).toBe(false);
  // 주소로 바꾼 것은 사용자의 편집이 아니므로 한 번에 붙여넣기 전으로 돌아간다.
  await page.keyboard.press('Control+z');
  await expect(page.locator('.oe-content img')).toHaveCount(0);
});

test('추적 중에 붙여넣어도 올리고, 변경 기록을 더하지 않는다', async ({ page }) => {
  await page.evaluate(() => (window as any).editor.core.setTracking(true));
  await paste(page, `<p>글</p><img src="${DATA}"><p>끝</p>`);
  await expect.poll(() => getHTML(page)).toMatch(URL_PATTERN);
  expect(await page.evaluate(() => (window as any).editor.core.getChanges().map((c: any) => c.type))).not.toContain('format');
  expect(await page.evaluate(() => (window as any).editor.getHTML({ changes: 'accept' }))).toMatch(URL_PATTERN);
});

test('불러온 글은 요청할 때만 올리고, 같은 이미지는 한 번만 올린다', async ({ page }) => {
  let count = 0;
  page.on('request', (request) => void (request.url().endsWith('/api/images') && count++));
  await setHTML(page, `<img src="${DATA}"><p>가</p><img src="${DATA}"><p>나</p>`);
  await page.waitForTimeout(200);
  expect(count).toBe(0);
  await page.getByRole('tab', { name: 'HTML' }).click();
  expect(await embed(page)).toBe(true);
  expect(count).toBe(1);
  await expect(page.getByLabel('HTML 소스', { exact: true })).not.toHaveValue(/base64/);
  expect((await getHTML(page)).match(/\/uploads\//g)).toHaveLength(2);
  await setHTML(page, '<p>글</p>');
  expect(await embed(page)).toBe(true);
});

test('올리지 못하면 이유를 알리고 이미지를 남긴다', async ({ page }) => {
  await page.route('**/api/images', (route) => route.fulfill({ status: 413, json: { message: '너무 큽니다' } }));
  await setHTML(page, `<img src="${DATA}"><p>가</p>`);
  expect(await embed(page)).toBe(false);
  await expect(page.locator('.oe-notice')).toContainText('이미지를 올리지 못했습니다: 너무 큽니다');
  expect(await getHTML(page)).toContain('base64');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.locator('#result')).toContainText('올리지 못한 이미지');
  await page.unroute('**/api/images');
  await page.route('**/api/images', (route) => route.abort());
  expect(await embed(page)).toBe(false);
  await page.unroute('**/api/images');
  expect(await embed(page)).toBe(true);
});

test('서버는 이미지가 아닌 파일, 큰 파일, 다른 사이트의 요청, 폴더 밖 경로를 거절한다', async ({ page }) => {
  const send = (data: Buffer, headers = {}) =>
    page.request.post('/api/images', { multipart: { file: { name: 'a.png', mimeType: 'image/png', buffer: data } }, headers }).then((r) => r.status());
  expect(await send(buffer)).toBe(200);
  expect(await send(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'))).toBe(415);
  expect(await send(buffer, { 'sec-fetch-site': 'cross-site' })).toBe(403);
  expect((await page.request.get('/api/images')).status()).toBe(405);
  expect((await page.request.post('/api/images', { data: 'x' })).status()).toBe(400);
  // 브라우저는 ../를 미리 정리하므로 경로를 그대로 보낸다.
  const raw = (path: string) =>
    new Promise((resolve, reject) => {
      get({ host: '127.0.0.1', port: 5199, path }, (res) => resolve(res.resume().statusCode)).on('error', reject);
    });
  for (const path of ['/uploads/../../package.json', '/uploads/%2e%2e/%2e%2e/package.json', '/uploads/2026/12/..%2f..%2fpackage.json', '/uploads/none.png']) {
    expect(await raw(path), path).toBe(404);
  }
  const large = await send(Buffer.concat([buffer, Buffer.alloc(11 * 1024 * 1024)])).catch(() => 413); // 다 받기 전에 연결을 끊을 수 있다
  expect(large).toBe(413);
});
