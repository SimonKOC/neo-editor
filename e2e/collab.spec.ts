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

test('두 사람이 같은 표의 숫자를 동시에 고쳐도 합계가 맞는다', async ({ browser }) => {
  const url = `/collab.html?doc=e2e-total-${Date.now()}&name=`;
  const contexts = [await browser.newContext({ baseURL: 'http://127.0.0.1:5199' }), await browser.newContext({ baseURL: 'http://127.0.0.1:5199' })];
  const [a, b] = await Promise.all(contexts.map((context) => context.newPage()));
  await a.goto(url + 'Kim');
  await b.goto(url + 'Lee');
  await expect(a.locator('.oe-content[contenteditable=true]')).toBeVisible();
  await expect(b.locator('.oe-content[contenteditable=true]')).toBeVisible();
  await a.evaluate(() => (window as any).editor.core.insertHTML('<table><tbody><tr><td><p>100</p></td></tr><tr><td><p>200</p></td></tr><tr><td data-total="sum up all:300"><p>300</p></td></tr></tbody></table>'));
  const cells = (page: typeof a) => page.locator('.oe-content td');
  // 화면의 칸에는 상대방 커서의 이름표도 있으므로 저장되는 글을 본다.
  const saved = (page: typeof a) =>
    page.evaluate(() => {
      const box = document.createElement('div');
      box.innerHTML = (window as any).editor.getHTML();
      return [...box.querySelectorAll('td')].map((cell) => cell.textContent + (cell.dataset.total ? `|${cell.dataset.total}` : ''));
    });
  await expect.poll(() => saved(b)).toEqual(['100', '200', '300|sum up all:300']);
  for (const [page, index] of [[a, 0], [b, 1]] as const) {
    await cells(page).nth(index).click();
    await page.keyboard.press('End');
  }
  await Promise.all([a.keyboard.type('55', { delay: 30 }), b.keyboard.type('77', { delay: 30 })]);
  const result = ['10055', '20077', '30132|sum up all:30132'];
  for (const page of [a, b]) await expect.poll(() => saved(page)).toEqual(result);
  await a.waitForTimeout(1800); // 서로 고친 것을 되풀이해 고치지 않는다
  for (const page of [a, b]) expect(await saved(page)).toEqual(result);
  for (const context of contexts) await context.close();
});
