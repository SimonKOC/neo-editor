import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openDemo } from './demo';

const cells = (page: Page) => page.locator('.oe-content td');
const tool = (page: Page, name: string) => page.locator('.oe-toolbar').getByRole('button', { name, exact: true });
const rows = (page: Page) => page.locator('.oe-content tr').evaluateAll((all) => all.map((row) => [...row.children].map((cell) => cell.textContent)));
const shot = async (page: Page, name: string) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
const TABLE = `<table><tbody>${[['지점', '1월', '2월'], ['서울', '1,200', '1,350'], ['부산', '800', '920'], ['대구', '950', '910']]
  .map((row) => `<tr>${row.map((text) => `<td colwidth="120"><p>${text}</p></td>`).join('')}</tr>`)
  .join('')}</tbody></table><p>끝</p>`;
const drag = async (page: Page, from: number, to: number) => {
  const [a, b] = [(await cells(page).nth(from).boundingBox())!, (await cells(page).nth(to).boundingBox())!];
  await page.mouse.move(a.x + 20, a.y + 10);
  await page.mouse.down();
  await page.mouse.move(b.x + 20, b.y + 10, { steps: 5 });
  await page.mouse.up();
};
const axe = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).include('.oe-list:not([hidden])').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
};

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await page.evaluate((html) => (window as any).editor.setHTML(html), TABLE);
});

test('창을 닫지 않고 행과 열을 여러 칸 옮기고, 단축키로도 옮긴다', async ({ page }) => {
  await cells(page).nth(3).click();
  await tool(page, '행·열 옮기기').click();
  await tool(page, '행 아래로').click();
  await tool(page, '행 아래로').click();
  await expect(tool(page, '행 아래로')).toBeDisabled();
  await expect(tool(page, '열 왼쪽으로')).toBeDisabled();
  await tool(page, '열 오른쪽으로').click();
  await shot(page, 'table-move');
  await axe(page);
  expect(await rows(page)).toEqual([['1월', '지점', '2월'], ['800', '부산', '920'], ['950', '대구', '910'], ['1,200', '서울', '1,350']]);
  await page.keyboard.press('Alt+Shift+ArrowUp');
  await page.keyboard.press('Alt+Shift+ArrowLeft');
  expect(await rows(page)).toEqual([['지점', '1월', '2월'], ['부산', '800', '920'], ['서울', '1,200', '1,350'], ['대구', '950', '910']]);
});

test('열 너비와 행 높이를 같게 맞춘다', async ({ page }) => {
  await page.evaluate(() => (window as any).editor.setHTML('<table><tbody><tr style="height: 30px"><td colwidth="60"><p>가</p></td><td colwidth="240"><p>나</p></td></tr><tr style="height: 40px"><td colwidth="60"><p>다</p><p>라</p><p>마</p><p>바</p></td><td colwidth="240"><p>사</p></td></tr></tbody></table><p></p>'));
  await cells(page).nth(0).click();
  await tool(page, '행·열 크기 맞추기').click();
  await shot(page, 'table-distribute');
  await tool(page, '열 너비 같게').click();
  await tool(page, '행·열 크기 맞추기').click();
  await tool(page, '행 높이 같게').click();
  const boxes = await Promise.all([0, 1, 2, 3].map((i) => cells(page).nth(i).boundingBox()));
  expect(Math.abs(boxes[0]!.width - boxes[1]!.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(boxes[0]!.height - boxes[2]!.height)).toBeLessThanOrEqual(1);
  const html = await page.evaluate(() => (window as any).editor.getHTML());
  await tool(page, '행·열 크기 맞추기').click();
  await tool(page, '행 높이 같게').click();
  expect(await page.evaluate(() => (window as any).editor.getHTML())).toBe(html); // 다시 눌러도 자라지 않는다
  await expect(page.locator('.oe-content table')).toHaveCount(1);
});

test('표를 가운데와 오른쪽에 둔다', async ({ page }) => {
  await cells(page).nth(0).click();
  const gaps = (scope = page.locator('.oe-root')) =>
    scope.locator('.oe-content').first().evaluate((el) => {
      const text = el.querySelector(':scope > p')!.getBoundingClientRect();
      const table = el.querySelector('table')!.getBoundingClientRect();
      return { left: Math.round(table.left - text.left), right: Math.round(text.right - table.right) };
    });
  await page.getByLabel('표 위치').selectOption('center');
  let gap = await gaps();
  expect(gap.left).toBeGreaterThan(100);
  expect(Math.abs(gap.left - gap.right)).toBeLessThanOrEqual(5);
  await shot(page, 'table-center');
  await page.getByLabel('표 위치').selectOption('right');
  gap = await gaps();
  expect(Math.abs(gap.right)).toBeLessThanOrEqual(1);
  // 열 너비를 바꿔도 자리를 지킨다.
  await tool(page, '오른쪽에 열').click();
  expect(Math.abs((await gaps()).right)).toBeLessThanOrEqual(1);
  await page.getByLabel('표 위치').selectOption('left');
  expect((await gaps()).left).toBeLessThanOrEqual(1);
});

test('커서가 있는 열로 정렬하고, 정렬할 수 없으면 이유를 보여준다', async ({ page }) => {
  await cells(page).nth(4).click();
  await tool(page, '행 정렬').click();
  await shot(page, 'table-sort');
  await axe(page);
  await tool(page, '내림차순').click();
  expect((await rows(page)).map((row) => row[0])).toEqual(['지점', '서울', '대구', '부산']);
  await drag(page, 3, 6);
  await tool(page, '셀 병합').click();
  await tool(page, '행 정렬').click();
  await expect(tool(page, '오름차순')).toBeDisabled();
  await expect(page.locator('.oe-list:visible')).toContainText('병합한 셀이 없어야');
});

test('선택한 칸의 합계를 미리 보여주고 새 행에 넣는다', async ({ page }) => {
  await cells(page).nth(0).click();
  await tool(page, '합계와 평균').click();
  await expect(page.locator('.oe-list:visible button').first()).toBeDisabled();
  await expect(page.locator('.oe-list:visible')).toContainText('더할 칸을 선택하거나');
  await page.keyboard.press('Escape');
  await drag(page, 4, 11);
  await expect(page.locator('.selectedCell')).toHaveCount(6);
  await tool(page, '합계와 평균').click();
  const sum = page.locator('.oe-list:visible button').first();
  await expect(sum).toHaveText('합계2,950 / 3,180');
  await expect(page.locator('.oe-list:visible')).toContainText('자동으로 다시 계산합니다');
  await shot(page, 'table-total');
  await axe(page);
  await sum.click();
  expect((await rows(page)).at(-1)).toEqual(['합계', '2,950', '3,180']);
  await shot(page, 'table-total-done');
  await cells(page).nth(4).click();
  await page.keyboard.press('End');
  await page.keyboard.type('0');
  const changed = (await rows(page)).at(-1)![1];
  expect(changed).not.toBe('2,950');
  const mail = await page.evaluate(async () => (await (window as any).editor.exportEmail()).html);
  expect(mail).toContain(changed!);
  expect(mail).not.toContain('data-total');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  expect(await rows(page)).toHaveLength(4);
});

test('숫자 칸에 한글을 조합해도 글자가 깨지지 않고, 조합이 끝나면 합계를 고친다', async ({ page }) => {
  await drag(page, 4, 11);
  await tool(page, '합계와 평균').click();
  await page.locator('.oe-list:visible button').first().click();
  const cdp = await page.context().newCDPSession(page);
  const compose = async (index: number, steps: string[]) => {
    await cells(page).nth(index).click();
    await page.keyboard.press('End');
    for (const text of steps) await cdp.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
    await cdp.send('Input.insertText', { text: steps.at(-1)! });
  };
  await compose(4, ['ㅁ', '미', '미저', '미정']);
  await expect(cells(page).nth(4)).toHaveText('1,200미정');
  await expect(cells(page).nth(13)).toHaveText('1,750');
  await page.keyboard.press('Control+z');
  await expect(cells(page).nth(4)).toHaveText('1,200');
  await expect(cells(page).nth(13)).toHaveText('2,950');
  // 합계 칸에 직접 적으면 자동 계산을 멈춘다
  await compose(13, ['ㅇ', '우', '원']);
  await expect(cells(page).nth(13)).toHaveText('2,950원');
  await expect(cells(page).nth(13)).not.toHaveAttribute('data-total');
  await expect(cells(page).nth(14)).toHaveAttribute('data-total', /^sum up/);
});
