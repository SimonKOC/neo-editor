import { expect, test } from '@playwright/test';
import { openSample } from './sample';

test('툴바의 버튼은 모두 아이콘이고 이름을 가진다', async ({ page }) => {
  await page.goto('/');
  await openSample(page);
  await page.locator('.oe-content td').nth(3).click();
  const bad = await page.locator('.oe-toolbar .oe-btn').evaluateAll((all) =>
    all
      .filter((el) => !el.closest('.oe-panel'))
      .filter((el) => {
        const icon = el.querySelector('svg.oe-icon');
        const name = el.getAttribute('aria-label') ?? el.querySelector('input, select')?.getAttribute('aria-label');
        return !name || !icon?.childElementCount || icon.getBoundingClientRect().width !== 18;
      })
      .map((el) => el.outerHTML),
  );
  expect(bad).toEqual([]);
  if (process.env.SHOTS) await page.locator('.oe-toolbar').screenshot({ path: `${process.env.SHOTS}/icons.png` });
  await page.getByLabel('세로 정렬').selectOption('bottom');
  await expect(page.locator('.oe-content td').nth(3)).toHaveCSS('vertical-align', 'bottom');
});
