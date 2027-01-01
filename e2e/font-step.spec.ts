import { expect, test, type Page } from '@playwright/test';

const setHTML = (page: Page, html: string) => page.evaluate((value) => (window as any).editor.setHTML(value), html);
const getHTML = (page: Page): Promise<string> => page.evaluate(() => (window as any).editor.getHTML());
const tool = (page: Page, name: string) => page.locator('.oe-toolbar').getByRole('button', { name });
/** 글자마다 저장된 크기 */
const sizes = async (page: Page) => [...(await getHTML(page)).matchAll(/font-size: ([\w.]+)/g)].map((match) => match[1]);
const selectAll = async (page: Page) => {
  await page.locator('.oe-content').click();
  await page.keyboard.press('Control+a');
};

test.beforeEach(({ page }) => page.goto('/'));

test('섞인 크기를 저마다 한 단계씩 바꾸고, 다른 서식과 선택은 그대로 둔다', async ({ page }) => {
  await setHTML(page, '<p><span style="font-size: 10pt; color: rgb(192, 0, 0)">가</span><strong><span style="font-size: 16pt">나</span></strong><span style="font-size: 13px">다</span></p>');
  const before = await getHTML(page);
  await selectAll(page);
  await tool(page, '글자 크게').click();
  expect(await sizes(page)).toEqual(['11pt', '18pt', '11pt']);
  expect(await getHTML(page)).toContain('rgb(192, 0, 0)');
  expect(await getHTML(page)).toContain('<strong>');
  await tool(page, '글자 크게').click();
  expect(await sizes(page)).toEqual(['12pt', '20pt', '12pt']);
  await tool(page, '글자 작게').click();
  expect(await sizes(page)).toEqual(['11pt', '18pt', '11pt']);
  const undo = tool(page, '실행 취소');
  while (await undo.isEnabled()) await undo.click();
  expect(await getHTML(page)).toBe(before);
});

test('단축키로 바꾸고, 크기를 정하지 않은 글자는 보이는 크기에서 시작한다', async ({ page }) => {
  await setHTML(page, '<h1>제목</h1><p>본문<sup>2</sup></p>');
  await selectAll(page);
  await page.keyboard.press('Control+Shift+>');
  expect(await sizes(page)).toEqual(['24pt', '12pt']); // 21pt, 11pt. 첨자는 본문과 같은 크기로 묶인다
  await page.keyboard.press('Control+Shift+<');
  expect(await sizes(page)).toEqual(['20pt', '11pt']);
});

test('목록의 처음과 끝에서 멈추고, 일부만 선택하면 그 글자만 바꾼다', async ({ page }) => {
  await setHTML(page, '<p><span style="font-size: 96pt">가</span><span style="font-size: 8pt">나</span></p>');
  await selectAll(page);
  await tool(page, '글자 크게').click();
  expect(await sizes(page)).toEqual(['96pt', '9pt']);
  await tool(page, '글자 작게').click();
  await tool(page, '글자 작게').click();
  expect(await sizes(page)).toEqual(['60pt', '8pt']);

  await setHTML(page, '<p><span style="font-size: 10pt">가나다</span></p>');
  await page.locator('.oe-content p').click();
  await page.keyboard.press('End');
  await page.keyboard.press('Shift+ArrowLeft');
  await tool(page, '글자 크게').click();
  expect(await sizes(page)).toEqual(['10pt', '11pt']);
});

test('커서만 있으면 이어서 쓰는 글자의 크기를 바꾼다', async ({ page }) => {
  await setHTML(page, '<p>가</p>');
  await page.locator('.oe-content p').click();
  await page.keyboard.press('End');
  await page.keyboard.press('Control+Shift+>');
  await page.keyboard.press('Control+Shift+>');
  await page.keyboard.type('a');
  expect(await getHTML(page)).toContain('가<span style="font-size: 14pt;">a</span>');
});

test('여러 셀을 바꾸고, 읽기 전용이면 바꾸지 않는다', async ({ page }) => {
  await setHTML(page, '<table><tbody><tr><td><p><span style="font-size: 10pt">가</span></p></td><td><p><span style="font-size: 20pt">나</span></p></td></tr></tbody></table><p><span style="font-size: 9pt">다</span></p>');
  await page.locator('.oe-content td').first().hover();
  await page.mouse.down();
  await page.locator('.oe-content td').last().hover();
  await page.mouse.up();
  await expect(page.locator('.selectedCell')).toHaveCount(2);
  await tool(page, '글자 크게').click();
  expect(await sizes(page)).toEqual(['11pt', '24pt', '9pt']);
  await expect(page.locator('.selectedCell')).toHaveCount(2);
  await page.evaluate(() => (window as any).editor.setReadOnly(true));
  await page.locator('.oe-content').focus();
  await page.keyboard.press('Control+Shift+>');
  expect(await sizes(page)).toEqual(['11pt', '24pt', '9pt']);
});

test('변경 추적 중에 바꾼 크기는 취소하면 되돌아온다', async ({ page }) => {
  await setHTML(page, '<p><span style="font-size: 10pt">가</span><span style="font-size: 16pt">나</span></p>');
  const before = await getHTML(page);
  await page.evaluate(() => (window as any).editor.core.setTracking(true));
  await selectAll(page);
  await tool(page, '글자 크게').click();
  await tool(page, '글자 크게').click();
  const read = (changes: string) => page.evaluate((value) => (window as any).editor.core.getHTML({ changes: value }), changes);
  expect(await read('reject')).toBe(before);
  expect((await read('accept')).match(/font-size: \w+/g)).toEqual(['font-size: 12pt', 'font-size: 20pt']);
});
