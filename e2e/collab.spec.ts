import { expect, test } from '@playwright/test';

test('두 창에서 함께 편집하고, 다시 열어도 내용이 남아 있다', async ({ browser }) => {
  const url = `/collab.html?doc=e2e-${Date.now()}&name=`;
  const context = await browser.newContext({ baseURL: 'http://127.0.0.1:5199' });
  const other = await browser.newContext({ baseURL: 'http://127.0.0.1:5199' }); // 창 사이의 직접 통신이 아니라 서버를 거치게 한다
  const [a, b] = [await context.newPage(), await other.newPage()];
  await a.goto(url + 'Kim');
  await b.goto(url + 'Lee');
  const body = '.oe-content[contenteditable=true]';
  await a.locator(body).click();
  await a.keyboard.type('from A');
  await expect(b.locator('.oe-content')).toContainText('from A');
  await expect(b.locator('.collaboration-carets__label')).toHaveText('Kim');
  await b.locator(body).click();
  await b.keyboard.press('Control+End');
  await b.keyboard.press('Enter');
  await b.keyboard.type('from B');
  await a.keyboard.press('Control+z'); // 내 것만 취소된다
  await expect(a.locator('.oe-content')).toContainText('from B');
  await expect(b.locator('.oe-content')).not.toContainText('from A');
  await context.close();
  await other.close();

  const again = await browser.newPage({ baseURL: 'http://127.0.0.1:5199' });
  await again.goto(url + 'Park');
  await expect(again.locator('.oe-content')).toContainText('from B');
  await again.close();
});
