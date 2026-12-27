import { expect, test, type Page } from '@playwright/test';

const tool = (page: Page, name: string) => page.locator('.oe-toolbar').getByRole('button', { name, exact: true });
const list = (page: Page, name: string) => page.locator('.oe-toolbar').getByRole('combobox', { name, exact: true });
const setHTML = (page: Page, html: string) => page.evaluate((value) => (window as any).editor.setHTML(value), html);
const getHTML = (page: Page): Promise<string> => page.evaluate(() => (window as any).editor.getHTML());
const select = (page: Page, from: number, to = from) =>
  page.evaluate(([from, to]) => (window as any).editor.core.engine.chain().focus().setTextSelection({ from, to }).run(), [from, to]);

test.beforeEach(({ page }) => page.goto('/'));

test('글만 붙여넣어도 빈 줄이 남는다', async ({ page }) => {
  await setHTML(page, '');
  await page.locator('.oe-content').click();
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData('text/plain', 'a\r\nb\r\n\r\nc');
    document.querySelector('.oe-content')!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  expect(await getHTML(page)).toBe('<p>a</p><p>b</p><p><br></p><p>c</p>');
});

test('링크 뒤에 이어 쓴 글자는 링크가 되지 않고, 입력한 주소는 링크가 된다', async ({ page }) => {
  await setHTML(page, '<p><a href="https://a.com">여기</a></p>');
  await page.locator('.oe-content a').click();
  await page.keyboard.press('End');
  await page.keyboard.type('를 보세요');
  await expect(page.locator('.oe-content a')).toHaveText('여기');
  await expect(page.locator('.oe-content p')).toHaveText('여기를 보세요');
  await page.keyboard.type(' https://b.com/x 끝');
  await expect(page.locator('.oe-content a')).toHaveText(['여기', 'https://b.com/x']);
});

test('여러 값이 섞인 글자를 선택하면 목록이 비고, 하나를 고르면 모두 맞춰진다', async ({ page }) => {
  await setHTML(page, '<h1>제목</h1><p><span style="font-size: 16pt; font-family: Batang">큰</span> 보통</p>');
  await select(page, 1, 9);
  for (const name of ['문단 종류', '글꼴', '글자 크기 (pt)']) await expect(list(page, name)).toHaveJSProperty('selectedIndex', -1);
  await list(page, '글자 크기 (pt)').selectOption('16pt');
  await expect(list(page, '글자 크기 (pt)')).toHaveValue('16pt');
  await list(page, '문단 종류').selectOption('0');
  await expect(page.locator('.oe-content h1')).toHaveCount(0);
  await expect(list(page, '문단 종류')).toHaveValue('0');
});

test('전체 화면은 Esc로 끝나고, 읽기 전용이 되어도 나올 수 있다', async ({ page }) => {
  const root = page.locator('.oe-root');
  await setHTML(page, '<p>본문</p>');
  await page.locator('.oe-content').click();
  await tool(page, '전체 화면').click();
  await expect(root).toHaveClass(/oe-fullscreen/);
  // 열린 것이 있으면 그것부터 닫는다.
  await page.locator('.oe-content').click();
  await page.keyboard.press('Control+f');
  await page.keyboard.press('Escape');
  await expect(root).toHaveClass(/oe-fullscreen/);
  await page.keyboard.press('Escape');
  await expect(root).not.toHaveClass(/oe-fullscreen/);

  await tool(page, '전체 화면').click();
  await page.evaluate(() => (window as any).editor.setReadOnly(true));
  await page.keyboard.press('Escape');
  await expect(root).not.toHaveClass(/oe-fullscreen/);
});
