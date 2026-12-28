import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const cells = (page: Page) => page.locator('.oe-content td');
const split = (page: Page) => page.locator('.oe-toolbar').getByRole('button', { name: '셀 분할', exact: true });
const panel = (page: Page) => page.locator('.oe-split');
const shot = async (page: Page, name: string) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const editor = (window as any).editor;
    editor.setHTML('<p></p>');
    editor.focus();
    editor.core.insertTable(2, 3);
  });
});

test('보통 셀에 커서를 두고 칸 수를 적어 나눈다', async ({ page }) => {
  await cells(page).nth(4).click();
  await page.keyboard.type('내용');
  const width = () => page.locator('.oe-content table').evaluate((el) => Math.round(el.getBoundingClientRect().width));
  const before = await width();
  await split(page).click();
  await expect(panel(page).getByLabel('열 수')).toHaveValue('2');
  await expect(panel(page).getByLabel('열 수')).toBeFocused();
  await expect(panel(page).getByLabel('행 수')).toHaveValue('1');
  await shot(page, 'split-panel');
  const { violations } = await new AxeBuilder({ page }).include('.oe-split').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await panel(page).getByLabel('열 수').fill('3');
  await panel(page).getByLabel('행 수').fill('2');
  await panel(page).getByRole('button', { name: '적용' }).click();
  await expect(panel(page)).toBeHidden();
  await expect(cells(page)).toHaveCount(11);
  await expect(cells(page).nth(4)).toHaveText('내용');
  expect(Math.abs((await width()) - before)).toBeLessThanOrEqual(1);
  await shot(page, 'split-done');
  await page.keyboard.type('!'); // 커서는 나누기 전 자리에 있다
  await expect(cells(page).nth(4)).toHaveText('내용!');
  // 세 칸의 너비가 같다.
  const boxes = await Promise.all([4, 5, 6].map((i) => cells(page).nth(i).boundingBox()));
  for (const box of boxes) expect(Math.abs(box!.width - boxes[0]!.width)).toBeLessThanOrEqual(1);
});

test('셀을 드래그해 선택하고 Enter로 나눈다', async ({ page }) => {
  const [a, b] = [(await cells(page).nth(0).boundingBox())!, (await cells(page).nth(3).boundingBox())!];
  await page.mouse.move(a.x + 20, a.y + 10);
  await page.mouse.down();
  await page.mouse.move(b.x + 20, b.y + 10, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator('.selectedCell')).toHaveCount(2);
  await expect(split(page)).toBeEnabled();
  await split(page).click();
  await page.keyboard.press('Enter');
  await expect(cells(page)).toHaveCount(8);
  await expect(page.locator('.selectedCell')).toHaveCount(4);
  await page.keyboard.press('Control+z');
  await expect(cells(page)).toHaveCount(6);
});

test('좁은 칸을 많이 나눠도 표가 본문 밖으로 나가지 않는다', async ({ page }) => {
  await cells(page).nth(0).click();
  await split(page).click();
  await panel(page).getByLabel('열 수').fill('10');
  await page.keyboard.press('Enter');
  await cells(page).nth(0).click();
  await split(page).click();
  await panel(page).getByLabel('열 수').fill('3');
  await page.keyboard.press('Enter');
  const [table, area] = await Promise.all(['.oe-content table', '.oe-content'].map((s) => page.locator(s).first().boundingBox()));
  expect(table!.x + table!.width).toBeLessThanOrEqual(area!.x + area!.width);
  await shot(page, 'split-many');
});
