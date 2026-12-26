import { fileURLToPath, pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';

test('Vue 예제에서 저장을 누르면 본문이 contents에 담긴다', async ({ page }) => {
  await page.goto(pathToFileURL(fileURLToPath(new URL('../examples/vue.html', import.meta.url))).href);
  await page.locator('.oe-content').click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('!');
  await expect(page.locator('#contents')).toHaveText('');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.locator('#contents')).toHaveText('<p>안녕하세요!</p>');
});
