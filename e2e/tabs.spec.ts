import { expect, test } from '@playwright/test';
import { openSample } from './sample';

test('아래쪽 탭으로 편집, HTML, 미리보기를 오간다', async ({ page }) => {
  await page.goto('/');
  await openSample(page);
  const tab = (name: string) => page.getByRole('tab', { name, exact: true });
  const shot = async (name: string) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/tab-${name}.png`, fullPage: true }));
  const height = (await page.locator('.oe-area').boundingBox())!.height;
  await shot('edit');

  await tab('HTML').click();
  const source = page.getByLabel('HTML 소스', { exact: true });
  await expect(source).toBeFocused();
  await source.fill('<h1>고친 제목</h1><p><a href="https://example.com/">링크</a></p><script>top.hacked = 1</script>' + '<p>줄</p>'.repeat(5));
  await shot('html');

  // 편집을 거치지 않고 미리보기로 가도 고친 소스가 반영된다
  await tab('미리보기').click();
  const preview = page.frameLocator('.oe-preview');
  await expect(preview.locator('h1')).toHaveText('고친 제목');
  await expect(preview.locator('h1')).toHaveCSS('font-size', '28px');
  await expect(page.locator('.oe-area')).toBeHidden();
  await expect(page.getByRole('button', { name: '전체 화면' })).toBeEnabled();
  expect(await page.locator('.oe-toolbar button').first().evaluate((el) => !!el.closest('[inert]'))).toBe(true);
  expect(Math.abs((await page.locator('.oe-preview').boundingBox())!.height - height)).toBeLessThan(3);
  await shot('preview');
  expect(await page.evaluate(() => (window as any).hacked)).toBeUndefined();

  await tab('미리보기').press('ArrowRight'); // 끝에서 처음으로
  await expect(tab('편집')).toBeFocused();
  await expect(page.locator('.oe-area h1')).toHaveText('고친 제목');
  await page.locator('.oe-content h1').click();
  await page.keyboard.press('End');
  await page.keyboard.type('!');
  await tab('미리보기').click();
  await expect(preview.locator('h1')).toHaveText('고친 제목!');

  await page.evaluate(() => (window as any).editor.setReadOnly(true));
  await expect(page.locator('.oe-area')).toBeVisible();
  await expect(page.getByRole('tablist')).toBeHidden();
});
