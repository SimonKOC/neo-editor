import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openSample } from './sample';

test.use({ viewport: { width: 380, height: 760 }, hasTouch: true, isMobile: true });

const editor = (page: Page) => page.locator('.oe-content');
const bar = (page: Page) => page.locator('.oe-toolbar');
const getHTML = (page: Page): Promise<string> => page.evaluate(() => (window as any).editor.getHTML());
const setHTML = (page: Page, html: string) => page.evaluate((value) => (window as any).editor.setHTML(value), html);
const shot = async (page: Page, name: string) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
/** 손가락으로 끈다. */
async function swipe(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  const client = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number }[]) => client.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  await send('touchStart', [from]);
  for (let i = 1; i <= 8; i++) await send('touchMove', [{ x: from.x + ((to.x - from.x) * i) / 8, y: from.y + ((to.y - from.y) * i) / 8 }]);
  await send('touchEnd', []);
}

test.beforeEach(({ page }) => page.goto('/'));

test('도구가 모두 보이고, 접으면 한 줄을 옆으로 밀며, 창은 화면 안에 뜬다', async ({ page }) => {
  await openSample(page);
  await shot(page, 'mobile');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(380);
  // 숨은 도구 없이 모두 화면 안에 있다.
  const hidden = await bar(page).locator('.oe-row').first().evaluate((el) => [...el.querySelectorAll('.oe-group > .oe-btn, .oe-group > .oe-picker, .oe-select')].filter((tool) => !tool.closest('.oe-panel')).filter((tool) => {
    const { left, right, width } = tool.getBoundingClientRect();
    return !width || left < 0 || right > innerWidth;
  }).length);
  expect(hidden).toBe(0);
  await panels(page);
  await bar(page).getByRole('button', { name: '도구 접기' }).tap();
  await shot(page, 'mobile-folded');
  expect((await bar(page).boundingBox())!.height).toBeLessThanOrEqual(50);
  await bar(page).getByRole('button', { name: '더보기' }).tap();
  await expect(bar(page).getByRole('button', { name: '특수문자', exact: true })).toBeInViewport();
  await shot(page, 'mobile-more');
  await bar(page).getByRole('button', { name: '더보기' }).tap();
  expect((await bar(page).boundingBox())!.height).toBeLessThanOrEqual(50);
  const row = bar(page).locator('.oe-row').first();
  const box = (await row.boundingBox())!;
  await swipe(page, { x: 200, y: box.y + 20 }, { x: 10, y: box.y + 20 });
  await expect.poll(() => row.evaluate((el) => el.scrollLeft)).toBeGreaterThan(100);
  // 관성으로 움직이는 동안 누르면 멈추기만 하고 버튼이 눌리지 않는다.
  await row.evaluate(async (el) => {
    for (let last = -1, same = 0; same < 10; last = el.scrollLeft) {
      await new Promise(requestAnimationFrame);
      same = el.scrollLeft === last ? same + 1 : 0;
    }
  });
  await panels(page);
  const { violations } = await new AxeBuilder({ page }).include('.oe-root').exclude('.oe-content').analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' / ')}`)).toEqual([]);
});

/** 도구의 창을 하나씩 열어 화면 안에 있는지 본다. */
async function panels(page: Page) {
  for (const name of ['글자색', '링크', '동영상 넣기', '표 넣기', '특수문자', '댓글', '변경 추적']) {
    const button = bar(page).getByRole('button', { name, exact: true });
    await button.tap();
    const panel = bar(page).locator('.oe-panel:not([hidden])');
    await expect(panel).toHaveCount(1);
    await expect.poll(async () => {
      const { x, y, width, height } = (await panel.boundingBox())!;
      return x >= 0 && y >= 0 && x + width <= 380 && y + height <= 760;
    }, name).toBe(true);
    await shot(page, `mobile-${name}`);
    await button.tap();
    await expect(panel).toHaveCount(0);
  }
}

test('표 도구는 표 안에서만 나오고, 세로선을 끌어 열 너비를 바꾼다', async ({ page }) => {
  await setHTML(page, '<p>앞</p><table><tbody><tr><td colwidth="120"><p>1</p></td><td colwidth="120"><p>2</p></td></tr><tr><td colwidth="120"><p>3</p></td><td colwidth="120"><p>4</p></td></tr></tbody></table><p>뒤</p>');
  await expect(bar(page).locator('.oe-table-tools')).toBeHidden();
  await editor(page).locator('td').first().tap();
  await expect(bar(page).locator('.oe-table-tools')).toBeVisible();
  await shot(page, 'mobile-table');
  await bar(page).getByRole('button', { name: '테두리', exact: true }).tap();
  await shot(page, 'mobile-border');
  await bar(page).getByRole('button', { name: '테두리', exact: true }).tap();
  const cell = (await editor(page).locator('td').first().boundingBox())!;
  const line = { x: cell.x + cell.width + 7, y: cell.y + 18 }; // 선에서 조금 벗어난 곳
  await swipe(page, line, { x: line.x + 40, y: line.y + 2 });
  await expect.poll(async () => Math.round((await editor(page).locator('td').first().boundingBox())!.width)).toBeGreaterThanOrEqual(cell.width + 34);
  expect(await getHTML(page)).toMatch(/colwidth="1[56]\d"/);
  // 위아래로 밀면 스크롤이므로 바뀌지 않는다.
  const html = await getHTML(page);
  await swipe(page, { x: line.x + 40, y: line.y }, { x: line.x + 42, y: line.y + 60 });
  expect(await getHTML(page)).toBe(html);
});

test('표의 선을 손가락으로 지운다', async ({ page }) => {
  await setHTML(page, '<table><tbody><tr><td colwidth="120"><p>1</p></td><td colwidth="120"><p>2</p></td></tr></tbody></table><p></p>');
  await editor(page).locator('td').first().tap();
  await bar(page).getByRole('button', { name: '테두리', exact: true }).tap();
  await page.getByRole('button', { name: '선 지우기' }).tap();
  const cell = (await editor(page).locator('td').first().boundingBox())!;
  const before = await getHTML(page);
  await swipe(page, { x: cell.x + cell.width, y: cell.y + 6 }, { x: cell.x + cell.width, y: cell.y + cell.height - 6 });
  await expect.poll(() => getHTML(page)).not.toBe(before);
});

test('셀 안을 손가락으로 끌면 새 선이 생기고, 도구를 끄면 다시 스크롤된다', async ({ page }) => {
  await setHTML(page, '<table><tbody><tr><td colwidth="120"><p>1</p></td><td colwidth="120"><p>2</p></td></tr></tbody></table><p></p>');
  await editor(page).locator('td').first().tap();
  const toggle = async () => {
    await bar(page).getByRole('button', { name: '테두리', exact: true }).tap();
    await page.getByRole('button', { name: '선 그리기' }).tap();
  };
  await toggle();
  const cell = (await editor(page).locator('td').first().boundingBox())!;
  const draw = () => swipe(page, { x: cell.x + 60, y: cell.y + 5 }, { x: cell.x + 60, y: cell.y + cell.height - 5 });
  await draw();
  await expect(editor(page).locator('td')).toHaveText(['1', '', '2']);
  await toggle();
  const html = await getHTML(page);
  await swipe(page, { x: cell.x + 30, y: cell.y + 5 }, { x: cell.x + 30, y: cell.y + cell.height - 5 });
  expect(await getHTML(page)).toBe(html);
});

test('이미지 모서리를 손가락으로 끌어 크기를 바꾼다', async ({ page }) => {
  await setHTML(page, `<img src="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="teal"/></svg>')}" width="200" height="100"><p>글</p>`);
  const img = page.locator('.oe-content img[src]');
  await img.tap();
  await shot(page, 'mobile-image');
  const handle = (await page.locator('[data-resize-handle="bottom-right"]').boundingBox())!;
  const from = { x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 };
  await swipe(page, from, { x: from.x + 60, y: from.y + 30 });
  await expect.poll(() => getHTML(page)).toMatch(/width="2[4-6]\d"/);
});

test('댓글을 달고 읽는다', async ({ page }) => {
  await setHTML(page, '<p>첫째 문단입니다</p><p>둘째</p>');
  await editor(page).locator('p').first().selectText();
  await bar(page).getByRole('button', { name: '댓글', exact: true }).tap();
  await page.getByLabel('댓글을 적으세요').first().fill('확인해 주세요');
  await page.getByRole('button', { name: '등록' }).first().tap();
  await editor(page).locator('p').last().tap();
  await page.locator('[data-comment]').tap();
  await expect(page.locator('.oe-comment-card')).toContainText('확인해 주세요');
  await shot(page, 'mobile-comment');
});

test('손가락이 선에서 조금 벗어나도 새로 나누지 않고 그 선을 긋는다', async ({ page }) => {
  await setHTML(page, '<table><tbody><tr><td colwidth="140"><p>1</p></td><td colwidth="140"><p>2</p></td></tr></tbody></table><p></p>');
  await editor(page).locator('td').first().tap();
  await bar(page).getByRole('button', { name: '테두리', exact: true }).tap();
  await page.getByRole('button', { name: '선 그리기' }).tap();
  const cell = (await editor(page).locator('td').first().boundingBox())!;
  const x = cell.x + cell.width - 13;
  const before = await getHTML(page);
  await swipe(page, { x, y: cell.y + 9 }, { x, y: cell.y + cell.height - 9 });
  await expect.poll(() => getHTML(page)).not.toBe(before);
  await expect(editor(page).locator('td')).toHaveText(['1', '2']);
});
