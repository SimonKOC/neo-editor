import { expect, test, type Page } from '@playwright/test';

const getHTML = (page: Page): Promise<string> => page.evaluate(() => (window as any).editor.getHTML());
const tool = (page: Page) => page.locator('.oe-toolbar').getByRole('button', { name: '파일 첨부', exact: true });
const files = (page: Page) => page.locator('.oe-content a[data-attachment]');

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.locator('.oe-content').click();
});

test('파일을 올려 링크로 넣고, 원래 이름으로 내려받는다', async ({ page }) => {
  await page.keyboard.type('자료: ');
  const chooser = page.waitForEvent('filechooser');
  await tool(page).click();
  await (await chooser).setFiles([
    { name: '../보고서 1.html', mimeType: 'text/html', buffer: Buffer.from('<script>alert(1)</script>') },
    { name: 'data.zip', mimeType: 'application/zip', buffer: Buffer.alloc(2048) },
  ]);
  await expect(files(page)).toHaveCount(2);
  await expect(files(page).last()).toHaveText('data.zip (2KB)');
  await page.keyboard.type('끝');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/attachment.png` });
  const html = await getHTML(page);
  expect(html).toMatch(/^<p>자료:.*보고서 1\.html.*data\.zip.*끝<\/p>$/);
  const url = /href="([^"]+)"/.exec(html)![1];
  expect(url).toMatch(/^\/uploads\/files\/\d{4}\/\d{2}\/[\da-f-]{36}\/[^/]+$/);
  const saved = await page.request.get(url);
  expect(saved.headers()['content-disposition']).toContain('attachment');
  expect(saved.headers()['content-type']).toBe('application/octet-stream');
  expect((await page.request.get(url.replace(/[\da-f-]{36}/, '..%2f..%2f'))).status()).toBe(404);
  // 미리보기에서 누르면 내려받는다.
  await page.getByRole('tab', { name: '미리보기' }).click();
  const download = page.waitForEvent('download');
  await page.frameLocator('.oe-preview').locator('a').first().click();
  expect((await download).suggestedFilename()).toContain('보고서 1.html');
  // 메일에는 도메인까지 있는 링크로 나간다.
  const mail = await page.evaluate(() => (window as any).editor.exportEmail());
  expect(mail.html).toContain(`href="http://127.0.0.1:5199${url}"`);
  expect(mail.attachments).toHaveLength(0);
});

test('끌어다 놓은 이미지는 본문에, 다른 파일은 첨부로 넣는다', async ({ page }) => {
  await page.locator('.oe-content').evaluate((el) => {
    const data = new DataTransfer();
    const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
    data.items.add(new File([png], 'a.png', { type: 'image/png' }));
    data.items.add(new File(['글'], '메모.txt', { type: 'text/plain' }));
    const box = el.getBoundingClientRect();
    el.dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true, clientX: box.left + 20, clientY: box.top + 20 }));
  });
  await expect(files(page)).toHaveText('메모.txt (3B)');
  await expect(page.locator('.oe-content img[src]')).toHaveCount(1);
});

test('올릴 곳이 없으면 버튼이 없고, 실패하면 이유를 알린다', async ({ page }) => {
  const recreate = (uploadFile?: string) =>
    page.evaluate((value) => {
      const w = window as any;
      const Editor = w.editor.constructor;
      w.editor.destroy();
      w.editor = Editor.create('#editor', value ? { uploadFile: value } : {});
    }, uploadFile);
  await recreate();
  await expect(page.locator('.oe-toolbar')).toBeVisible();
  await expect(tool(page)).toHaveCount(0);
  await recreate('/no-such-api');
  const chooser = page.waitForEvent('filechooser');
  await tool(page).click();
  await (await chooser).setFiles({ name: 'a.zip', mimeType: 'application/zip', buffer: Buffer.alloc(3) });
  await expect(page.locator('.oe-notice')).toContainText('파일을 올리지 못했습니다');
  await expect(files(page)).toHaveCount(0);
});
