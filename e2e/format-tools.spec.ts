import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openSample } from './sample';

const tool = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const setHTML = (page: Page, html: string) => page.evaluate((value) => (window as any).editor.setHTML(value), html);
const getHTML = (page: Page): Promise<string> => page.evaluate(() => (window as any).editor.getHTML());
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};

test.beforeEach(({ page }) => page.goto('/'));

test('서식 복사로 드래그하거나 클릭한 글자에 서식을 입힌다', async ({ page }) => {
  await setHTML(page, '<p><strong>굵게</strong></p><p>하나 둘</p><p>셋</p><p>넷</p>');
  const p = page.locator('.oe-content p');
  const drag = async (i: number) => {
    const range = await p.nth(i).evaluate((el) => {
      const r = document.createRange();
      r.selectNodeContents(el);
      const { left, right, top, height } = r.getBoundingClientRect();
      return { left, right, y: top + height / 2 };
    });
    await page.mouse.move(range.left + 1, range.y);
    await page.mouse.down();
    await page.mouse.move(range.right + 4, range.y, { steps: 5 });
    await page.mouse.up();
  };
  await p.nth(0).click();
  await tool(page, /^서식 복사/).click();
  await expect(tool(page, /^서식 복사/)).toHaveAttribute('aria-pressed', 'true');
  await p.nth(1).click({ position: { x: 5, y: 10 } });
  await expect(p.nth(1).locator('strong')).toHaveText('하나');
  await expect(tool(page, /^서식 복사/)).toHaveAttribute('aria-pressed', 'false');

  await p.nth(0).click();
  await tool(page, /^서식 복사/).dblclick();
  await drag(2);
  await expect(p.nth(2).locator('strong')).toHaveText('셋');
  await drag(3);
  await expect(p.nth(3).locator('strong')).toHaveText('넷');
  await page.keyboard.press('Escape');
  await expect(tool(page, /^서식 복사/)).toHaveAttribute('aria-pressed', 'false');
  await p.nth(1).click({ position: { x: 45, y: 10 } });
  await page.waitForTimeout(100);
  await expect(p.nth(1).locator('strong')).toHaveText('하나');
});

test('표 스타일을 고르면 표 전체가 바뀐다', async ({ page }) => {
  await openSample(page);
  const cell = page.locator('.oe-content td');
  await cell.last().click();
  await tool(page, '표 스타일').click();
  const { violations } = await new AxeBuilder({ page }).include('.oe-table-styles').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await shot(page, 'table-style');
  await expect(page.locator('.oe-table-styles button')).toHaveCount(25);
  await expect(page.locator('.oe-table-styles button').last()).toHaveText('첫 열과 합계');
  await tool(page, '초록').click();
  await expect(cell.first()).toHaveCSS('background-color', 'rgb(220, 243, 234)');
  await expect(cell.last()).toHaveCSS('border-bottom-color', 'rgb(165, 223, 198)');
  await tool(page, '표 스타일').click();
  await tool(page, '가로선').click();
  await expect(cell.last()).toHaveCSS('border-bottom', '2px solid rgb(64, 64, 64)');
  await expect(cell.last()).toHaveCSS('border-left-style', 'none');
});

test('이미지에 캡션을 달면 메일에도 남는다', async ({ page }) => {
  await openSample(page);
  await expect(tool(page, '이미지 캡션')).toBeDisabled();
  await page.locator('.oe-content img').first().click();
  await tool(page, '이미지 캡션').click();
  await shot(page, 'caption-empty');
  await page.keyboard.type('그림 1. 매출');
  const caption = page.locator('.oe-content p[data-caption]');
  await expect(caption).toHaveText('그림 1. 매출');
  await expect(caption).toHaveCSS('text-align', 'center');
  await shot(page, 'caption');
  const mail: string = await page.evaluate(async () => (await (window as any).editor.exportEmail()).html);
  expect(mail).toMatch(/<p[^>]*font-size:\s*13px[^>]*>그림 1\. 매출/);
  await page.locator('.oe-content img').first().click();
  await tool(page, '왼쪽 정렬').click();
  await expect(caption).toHaveCSS('text-align', 'left');
  await caption.click();
  await tool(page, '이미지 캡션').click();
  await expect(caption).toHaveCount(0);
  expect(await getHTML(page)).toContain('그림 1. 매출');
});
