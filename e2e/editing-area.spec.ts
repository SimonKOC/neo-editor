import { expect, test } from '@playwright/test';

test('본문의 좌우 여백은 좁고, 접어도 같다', async ({ page }) => {
  await page.goto('/');
  const shot = async (name: string) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
  const margins = () =>
    page.locator('.oe-area').evaluate((el) => {
      const text = el.querySelector('p')!.getBoundingClientRect();
      const left = el.getBoundingClientRect().left;
      return [text.left - left, left + el.clientWidth - text.right];
    });
  await page.locator('.oe-content').click();
  await page.keyboard.type('가나다라 '.repeat(60));
  await shot('area');
  expect(await margins()).toEqual([14, 14]);
  await page.getByRole('button', { name: '도구 접기' }).click();
  await shot('area-folded');
  expect(await margins()).toEqual([14, 14]);
  await page.getByRole('tab', { name: 'HTML' }).click();
  await shot('area-source');
});
