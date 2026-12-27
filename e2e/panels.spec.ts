import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const tool = (page: Page, name: string) => page.locator('.oe-toolbar').getByRole('button', { name, exact: true });
const inPanel = (page: Page, name: string) => page.locator('.oe-panel:visible').last().getByRole('button', { name, exact: true });
const setHTML = (page: Page, html: string) => page.evaluate((value) => (window as any).editor.setHTML(value), html);
const getHTML = (page: Page): Promise<string> => page.evaluate(() => (window as any).editor.getHTML());
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};
const selectAll = async (page: Page) => {
  await page.locator('.oe-content').click();
  await page.keyboard.press('Control+a');
};

test.beforeEach(({ page }) => page.goto('/'));

test('글자색과 글자 배경색을 패널에서 고르고 지운다', async ({ page }) => {
  await setHTML(page, '<p>가나다</p>');
  await selectAll(page);
  await tool(page, '글자색').click();
  await shot(page, 'text-color');
  await inPanel(page, '파랑').click(); // 글자색은 고르는 즉시 반영된다
  await expect(page.locator('.oe-colors:visible')).toHaveCount(0);
  expect(await getHTML(page)).toContain('color: rgb(26, 102, 201)');
  // 선택이 남아 있어 이어서 다른 색으로 바꿀 수 있다
  await tool(page, '글자색').click();
  await page.locator('.oe-colors:visible').getByLabel('다른 색').fill('#123456');
  await expect(page.locator('.oe-colors:visible')).toHaveCount(0);
  expect(await getHTML(page)).toContain('color: rgb(18, 52, 86)');
  await tool(page, '글자색').click();
  await page.locator('.oe-colors:visible').getByLabel('색상 코드').fill('1a66c9');
  await inPanel(page, '적용').click();
  expect(await getHTML(page)).toContain('color: rgb(26, 102, 201)');

  await tool(page, '글자 배경색').click();
  await inPanel(page, '적용').click(); // 마지막에 쓴 색이 골라져 있다
  expect(await getHTML(page)).toContain('background-color: rgb(255, 242, 168)');

  await tool(page, '글자색').click();
  await expect(inPanel(page, '파랑')).toHaveAttribute('aria-pressed', 'true');
  await inPanel(page, '기본 색').click();
  expect(await getHTML(page)).not.toMatch(/[ "]color:/);
  await tool(page, '글자 배경색').click();
  await inPanel(page, '색 없음').click();
  await inPanel(page, '적용').click();
  expect(await getHTML(page)).toBe('<p>가나다</p>');
});

test('테두리 선 색을 고르고, 안쪽 패널부터 Escape로 닫는다', async ({ page }) => {
  await setHTML(page, '<table><tbody><tr><td><p>가</p></td></tr></tbody></table>');
  await page.locator('.oe-content td').click();
  await tool(page, '테두리').click();
  await tool(page, '선 색').click();
  await inPanel(page, '빨강').click();
  await shot(page, 'border-color');
  await inPanel(page, '적용').click();
  await expect(tool(page, '바깥쪽')).toBeVisible();
  await tool(page, '선 색').click();
  await expect(page.locator('.oe-panel:visible')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(page.locator('.oe-panel:visible')).toHaveCount(1);
  await tool(page, '바깥쪽').click();
  await expect(page.locator('.oe-panel:visible')).toHaveCount(0);
  await expect(page.locator('.oe-content td')).toHaveCSS('border-top', '1px solid rgb(192, 0, 0)');
});

test('링크를 넣고 고치고 해제한다', async ({ page }) => {
  await setHTML(page, '<p>가나다</p>');
  await selectAll(page);
  await tool(page, '링크').click();
  await expect(page.locator('.oe-toolbar').getByLabel('주소', { exact: true })).toBeFocused();
  await expect(page.locator('.oe-toolbar').getByLabel('표시할 글자')).toBeHidden();
  for (const bad of ['', 'javascript:alert(1)', 'a b']) {
    await page.locator('.oe-toolbar').getByLabel('주소', { exact: true }).fill(bad);
    await page.keyboard.press('Enter');
    await expect(page.locator('.oe-link:not([hidden]) .oe-link-error')).toHaveText('사용할 수 없는 주소입니다.');
  }
  const { violations } = await new AxeBuilder({ page }).include('.oe-link:not([hidden])').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await page.locator('.oe-toolbar').getByLabel('주소', { exact: true }).fill('example.com/a');
  await page.keyboard.press('Enter');
  const link = page.locator('.oe-content a');
  await expect(link).toHaveText('가나다');
  await expect(link).toHaveAttribute('href', 'https://example.com/a');

  await link.click();
  await expect(tool(page, '링크')).toHaveAttribute('aria-pressed', 'true');
  await tool(page, '링크').click();
  await expect(page.locator('.oe-toolbar').getByLabel('주소', { exact: true })).toHaveValue('https://example.com/a');
  await shot(page, 'link');
  await page.locator('.oe-toolbar').getByLabel('주소', { exact: true }).fill('me@example.com');
  await inPanel(page, '적용').click();
  await expect(link).toHaveAttribute('href', 'mailto:me@example.com');
  await tool(page, '링크').click();
  await inPanel(page, '링크 해제').click();
  expect(await getHTML(page)).toBe('<p>가나다</p>');

  // 선택한 글자가 없으면 표시할 글자와 함께 넣는다
  await setHTML(page, '<p></p>');
  await page.locator('.oe-content').click();
  await tool(page, '링크').click();
  await page.locator('.oe-toolbar').getByLabel('주소', { exact: true }).fill('localhost:3000/x');
  await page.locator('.oe-toolbar').getByLabel('표시할 글자').fill('여기');
  await shot(page, 'link-new');
  await inPanel(page, '적용').click();
  await expect(link).toHaveText('여기');
  await expect(link).toHaveAttribute('href', 'https://localhost:3000/x');
});
