import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('셀 배경색을 고르고 적용하거나 취소한다', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => (window as any).editor.setHTML('<table><tbody><tr><td><p>가</p></td><td><p>나</p></td></tr><tr><td><p>다</p></td><td><p>라</p></td></tr></tbody></table>'));
  const cell = page.locator('.oe-content td');
  const panel = page.locator('.oe-colors:visible');
  const button = (name: string) => panel.getByRole('button', { name, exact: true });
  const open = () => page.getByRole('button', { name: '셀 배경', exact: true }).click();
  const colors = () => cell.evaluateAll((all) => all.map((el) => (el as HTMLElement).style.backgroundColor));

  // 셀 두 개를 끌어서 선택
  await cell.nth(0).hover();
  await page.mouse.down();
  await cell.nth(1).hover();
  await page.mouse.up();
  await open();
  await button('#ffe699').click();
  await expect(button('#ffe699')).toHaveAttribute('aria-pressed', 'true');
  expect(await colors()).toEqual(['', '', '', '']); // 결정하기 전
  const { violations } = await new AxeBuilder({ page }).include('.oe-colors:not([hidden])').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await button('적용').click();
  await expect(panel).toBeHidden();
  expect(await colors()).toEqual(['rgb(255, 230, 153)', 'rgb(255, 230, 153)', '', '']);

  // 추천 색
  await cell.nth(3).click();
  await open();
  await expect(panel.getByRole('group', { name: '추천 색' }).getByRole('button')).toHaveCount(10);
  await button('하늘').click();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/cell-color.png` });
  await button('적용').click();
  expect((await colors())[3]).toBe('rgb(219, 233, 249)');
  await open();
  await expect(button('하늘')).toHaveAttribute('aria-pressed', 'true');
  await button('색 없음').click();
  await button('적용').click();

  // 취소하면 바뀌지 않고, 다시 열면 지금 색이 선택되어 있다
  await cell.nth(0).click();
  await open();
  await expect(button('#ffe699')).toHaveAttribute('aria-pressed', 'true');
  await button('#e06666').click();
  await button('취소').click();
  expect((await colors())[0]).toBe('rgb(255, 230, 153)');

  // 색상 코드. 잘못된 값은 적용되지 않는다
  await open();
  await panel.getByLabel('색상 코드').fill('12');
  await page.keyboard.press('Enter');
  await expect(panel).toBeVisible();
  await panel.getByLabel('색상 코드').fill('0af');
  await page.keyboard.press('Enter');
  expect((await colors())[0]).toBe('rgb(0, 170, 255)');

  // 브라우저의 색 선택 창에서 고른 색도 적용을 눌러야 반영된다
  await open();
  await panel.getByLabel('다른 색').fill('#123456');
  expect((await colors())[0]).toBe('rgb(0, 170, 255)');
  await button('적용').click();
  expect((await colors())[0]).toBe('rgb(18, 52, 86)');

  await open();
  await button('색 없음').click();
  await button('적용').click();
  expect(await colors()).toEqual(['', 'rgb(255, 230, 153)', '', '']);
});
