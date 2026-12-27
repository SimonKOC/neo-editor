import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const field = (page: Page) => page.getByLabel('행 높이 (px)');
const rows = (page: Page) => page.locator('.oe-content tr');
const cell = (page: Page, i: number) => page.locator('.oe-content td').nth(i);
const heights = (page: Page): Promise<(string | null)[]> =>
  page.evaluate(() => [...(window as any).editor.getHTML().matchAll(/<tr([^>]*)>/g)].map(([, a]) => /height: (\d+)px/.exec(a)?.[1] ?? null));
const drag = async (page: Page, i: number, by: number) => {
  const box = (await rows(page).nth(i).boundingBox())!;
  const [x, y] = [box.x + 60, box.y + box.height];
  await page.mouse.move(x, y);
  await expect(page.locator('.oe-row-resizing')).toHaveCount(1);
  await page.mouse.down();
  await page.mouse.move(x, y + by / 2);
  await page.mouse.move(x, y + by);
  await expect(page.locator('.oe-row-guide')).toBeVisible();
};

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const row = '<tr><td colwidth="150"><p>가</p></td><td colwidth="150"><p>나</p></td></tr>';
    (window as any).editor.setHTML(`<table><tbody>${row.repeat(3)}</tbody></table>`);
  });
  await cell(page, 0).click();
});

test('가로선을 끌어 높이를 바꾸고, 두 번 누르면 내용에 맞춘다', async ({ page }) => {
  const before = (await rows(page).first().boundingBox())!.height;
  await drag(page, 0, 40);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/row-height.png` });
  await page.mouse.up();
  await expect(page.locator('.oe-row-guide')).toHaveCount(0);
  expect(await heights(page)).toEqual([String(Math.round(before + 40)), null, null]);
  await expect(field(page)).toHaveValue(String(Math.round(before + 40)));
  // 맨 아래 선도 끌 수 있고, Esc를 누르면 그만둔다.
  await drag(page, 2, 30);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect((await heights(page))[2]).toBeNull();
  await drag(page, 2, 30);
  await page.mouse.up();
  expect(Number((await heights(page))[2])).toBeGreaterThan(60);
  const box = (await rows(page).first().boundingBox())!;
  await page.mouse.dblclick(box.x + 60, box.y + box.height);
  expect((await heights(page))[0]).toBeNull();
  // 선에서 먼 곳은 평소처럼 셀을 선택한다.
  await cell(page, 0).dragTo(cell(page, 3));
  await expect(page.locator('.selectedCell')).toHaveCount(4);
});

test('도구에 적은 높이를 선택한 행에 모두 적용한다', async ({ page }) => {
  await expect(field(page)).toHaveValue('');
  await cell(page, 0).dragTo(cell(page, 3));
  await field(page).fill('72');
  await field(page).press('Enter');
  expect(await heights(page)).toEqual(['72', '72', null]);
  expect((await rows(page).nth(1).boundingBox())!.height).toBeCloseTo(72, 0);
  await field(page).fill('');
  await field(page).press('Enter');
  expect(await heights(page)).toEqual([null, null, null]);
  const { violations } = await new AxeBuilder({ page }).include('.oe-table-tools').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
});
