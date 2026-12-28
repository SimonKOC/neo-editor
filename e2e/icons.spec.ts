import { expect, test } from '@playwright/test';
import { openSample } from './sample';

test('툴바의 버튼은 모두 아이콘이고 이름을 가진다', async ({ page }) => {
  await page.goto('/');
  await openSample(page);
  await page.locator('.oe-content td').nth(3).click();
  const bad = await page.locator('.oe-toolbar .oe-btn').evaluateAll((all) =>
    all
      .filter((el) => !el.closest('.oe-panel') && !(el as HTMLElement).hidden) // 더보기는 접었을 때만 나온다
      .filter((el) => {
        const icon = el.querySelector('svg.oe-icon');
        const name = el.getAttribute('aria-label') ?? el.querySelector('input, select')?.getAttribute('aria-label');
        return !name || !icon?.childElementCount || icon.getBoundingClientRect().width !== 20;
      })
      .map((el) => el.outerHTML),
  );
  expect(bad).toEqual([]);
  if (process.env.SHOTS) await page.locator('.oe-toolbar').screenshot({ path: `${process.env.SHOTS}/icons.png` });
  await page.getByLabel('세로 정렬').selectOption('bottom');
  await expect(page.locator('.oe-content td').nth(3)).toHaveCSS('vertical-align', 'bottom');
});

test('--oe-accent를 정하면 아이콘과 적용 버튼의 색이 바뀐다', async ({ page }) => {
  await page.goto('/');
  await page.addStyleTag({ content: ':root { --oe-accent: rgb(15, 118, 110); }' });
  await expect(page.locator('.oe-toolbar .oe-i-accent').first()).toHaveCSS('stroke', 'rgb(15, 118, 110)');
  await page.getByRole('button', { name: '링크', exact: true }).click();
  await expect(page.locator('.oe-link:not([hidden]) .oe-primary')).toHaveCSS('background-color', 'rgb(15, 118, 110)');
});

test('줄 끝에는 구분선을 그리지 않는다', async ({ page }) => {
  await page.goto('/');
  for (const width of [1280, 560]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() =>
        page.locator('.oe-toolbar .oe-row > .oe-group').evaluateAll((all) =>
          all.every((el) => {
            const next = el.nextElementSibling as HTMLElement | null;
            const hidden = getComputedStyle(el, '::after').visibility === 'hidden';
            return !next || hidden === next.offsetTop > (el as HTMLElement).offsetTop;
          }),
        ),
      )
      .toBe(true);
  }
});
