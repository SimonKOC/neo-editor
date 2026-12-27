import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openSample } from './sample';

const shot = async (page: Page, name: string) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
const root = (page: Page) => page.locator('.oe-root');
const violations = async (page: Page, selector = '.oe-root') =>
  (await new AxeBuilder({ page }).include(selector).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' / ')}`);

test('기기 설정을 따르고, setTheme으로 바꾼다', async ({ page }) => {
  await page.goto('/');
  await expect(root(page)).not.toHaveClass(/oe-dark/);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(root(page)).toHaveClass(/oe-dark/);
  await page.evaluate(() => (window as any).editor.setTheme('light'));
  await expect(root(page)).not.toHaveClass(/oe-dark/);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.evaluate(() => (window as any).editor.setTheme('dark'));
  await expect(root(page)).toHaveClass(/oe-dark/);
});

test('어두운 화면에서도 모두 읽을 수 있고, 저장하는 HTML은 같다', async ({ page }) => {
  await page.goto('/');
  await openSample(page);
  await page.evaluate(() => {
    const { editor } = window as any;
    editor.setHTML(`${editor.getHTML()}<p><span style="color: #000000">검정</span> <span style="color: #1e3a8a">남색 <strong>굵게</strong></span> <span style="background-color: #fff2a8">형광펜</span> <a href="https://example.com">링크</a></p>`);
  });
  const html = await page.evaluate(() => (window as any).editor.getHTML());
  await page.evaluate(() => (window as any).editor.setTheme('dark'));
  expect(await page.evaluate(() => (window as any).editor.getHTML())).toBe(html);
  // 진한 글자는 밝혀 보여준다.
  const shown = (text: string) => page.locator('.oe-content span', { hasText: text }).first().evaluate((el) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d')!;
    canvas.fillStyle = getComputedStyle(el).webkitTextFillColor;
    canvas.fillRect(0, 0, 1, 1);
    return Math.max(...canvas.getImageData(0, 0, 1, 1).data.slice(0, 3));
  });
  expect(await shown('검정')).toBeGreaterThan(150);
  expect(await shown('남색')).toBeGreaterThan(150);
  await expect(page.locator('.oe-content span', { hasText: '형광펜' })).toHaveCSS('color', 'rgb(31, 35, 40)');
  await page.locator('.oe-content td').nth(3).click();
  await shot(page, 'dark');
  expect(await violations(page, '.oe-toolbar')).toEqual([]);
  expect(await violations(page, '.oe-footer')).toEqual([]);
  for (const name of ['글자색', '링크', '표 스타일', '테두리', '댓글', '변경 추적', '표 넣기', '특수문자']) {
    const button = page.locator('.oe-toolbar').getByRole('button', { name, exact: true });
    if (!(await button.count())) throw new Error(name);
    await button.click();
    await shot(page, `dark-${name}`);
    expect(await violations(page, '.oe-toolbar .oe-panel:not([hidden])'), name).toEqual([]);
    await page.keyboard.press('Escape');
  }
  await page.keyboard.press('Control+f');
  expect(await violations(page, '.oe-find')).toEqual([]);
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: '미리보기' }).click();
  await shot(page, 'dark-preview');
  await page.getByRole('tab', { name: 'HTML' }).click();
  await shot(page, 'dark-source');
  expect(await violations(page, '.oe-source')).toEqual([]);
});
