import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { openSample } from './sample';

test('자동 접근성 검사를 통과한다', async ({ page }) => {
  await page.goto('/');
  await openSample(page);
  const check = async (label: string) => {
    const { violations } = await new AxeBuilder({ page }).include('.oe-root').analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`), label).toEqual([]);
  };
  await page.locator('.oe-content td').first().click();
  await check('편집');
  await page.keyboard.press('Control+f');
  await check('찾기');
  await page.getByRole('button', { name: '특수문자', exact: true }).click();
  await check('특수문자');
  await page.getByRole('tab', { name: 'HTML' }).click();
  await check('소스');
  await page.getByRole('tab', { name: '미리보기' }).click();
  await check('미리보기');
});

test('키보드만으로 툴바를 쓴다', async ({ page }) => {
  await page.goto('/');
  await page.locator('.oe-content').click();
  await page.keyboard.press('Alt+F10');
  await expect(page.getByRole('button', { name: '이전 버전' })).toBeFocused(); // 실행 취소는 아직 쓸 수 없다
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('button', { name: '굵게' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.oe-content')).toBeFocused();
  await page.keyboard.type('bold');
  await expect(page.locator('.oe-content strong')).toHaveText('bold');
  await page.keyboard.press('Alt+F10');
  await expect(page.getByRole('button', { name: '굵게' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.oe-content')).toBeFocused();
  expect(await page.locator('.oe-toolbar [tabindex="0"]').count()).toBe(1);
});
