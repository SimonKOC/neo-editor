import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('저장을 누르면 본문 HTML이 팝업 페이지에 글자 그대로 보인다', async ({ page }) => {
  await page.goto('/');
  const save = page.getByRole('button', { name: '저장', exact: true });
  const open = async () => {
    const opened = page.waitForEvent('popup');
    await save.click();
    return opened;
  };
  let popup = await open();
  await expect(popup).toHaveURL(/\/saved\.html$/);
  await expect(popup.locator('#contents')).toHaveText('(내용 없음)');
  const closed = popup.waitForEvent('close');
  await popup.getByRole('button', { name: '닫기' }).click();
  await closed;

  await page.locator('.oe-content').click();
  await page.keyboard.press('Control+b');
  await page.keyboard.type('a < b');
  popup = await open();
  await expect(popup.locator('#contents')).toHaveText('<p><strong>a &lt; b</strong></p>');
  const { violations } = await new AxeBuilder({ page: popup }).analyze();
  expect(violations).toEqual([]);
  if (process.env.SHOTS) await popup.screenshot({ path: `${process.env.SHOTS}/save.png` });

  // 창을 닫지 않고 다시 저장해도 새 내용으로 바뀐다. HTML 화면에서 고치던 내용도 들어간다.
  await page.getByRole('tab', { name: 'HTML' }).click();
  await page.getByLabel('HTML 소스', { exact: true }).fill('<p>고침</p>');
  await save.click();
  await expect(popup.locator('#contents')).toHaveText('<p>고침</p>');
});

test('팝업 페이지를 직접 열면 안내가 보인다', async ({ page }) => {
  await page.goto('/saved.html');
  await expect(page.locator('#contents')).toHaveText('편집 화면에서 저장 버튼을 눌러 주세요.');
});
