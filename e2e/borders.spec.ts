import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const tool = (page: Page, name: string) => page.locator('.oe-toolbar').getByRole('button', { name, exact: true });
const cell = (page: Page, i: number) => page.locator('.oe-content :is(td, th)').nth(i);
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};
const row = (cells: string[]) => `<tr>${cells.map((c) => `<td colwidth="150"><p>${c}</p></td>`).join('')}</tr>`;
const table = (rows: string) => `<table><tbody>${rows}</tbody></table>`;
const setHTML = (page: Page, html: string) => page.evaluate((value) => (window as any).editor.setHTML(value), html);
const side = (page: Page, i: number, name: string) =>
  cell(page, i).evaluate((el, s) => {
    const css = getComputedStyle(el);
    return css.getPropertyValue(`border-${s}-style`) === 'none' ? 'none' : css.getPropertyValue(`border-${s}`);
  }, name);
const DARK = 'rgb(31, 35, 40)';
const GRAY = '1px solid rgb(191, 191, 191)';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await setHTML(page, table(row(['가', '나', '다']) + row(['라', '마', '바']) + row(['사', '아', '자'])));
  await cell(page, 0).click();
});

test('한쪽 선을 이어서 고르고, 다시 누르면 지운다', async ({ page }) => {
  await tool(page, '테두리').click();
  await expect(tool(page, '안쪽')).toBeDisabled(); // 셀이 하나면 안쪽 선이 없다
  const { violations } = await new AxeBuilder({ page }).include('.oe-borders').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await tool(page, '이중선').click();
  await expect(tool(page, '1px')).toBeDisabled();
  await tool(page, '아래쪽').click();
  await tool(page, '실선').click();
  await tool(page, '2px').click();
  await expect(tool(page, '아래쪽')).toHaveAttribute('aria-pressed', 'false');
  await tool(page, '위쪽').click();
  await expect(tool(page, '위쪽')).toHaveAttribute('aria-pressed', 'true');
  await shot(page, 'border-panel');
  expect(await side(page, 0, 'bottom')).toBe(`3px double ${DARK}`);
  expect(await side(page, 3, 'top')).toBe(`3px double ${DARK}`);
  expect(await side(page, 0, 'top')).toBe(`2px solid ${DARK}`);
  expect(await side(page, 0, 'left')).toBe(GRAY);
  await tool(page, '위쪽').click();
  await expect(tool(page, '위쪽')).toHaveAttribute('aria-pressed', 'false');
  expect(await side(page, 0, 'top')).toBe('none');
  // 고른 선은 창을 닫아도 남는다
  await page.keyboard.press('Escape');
  await expect(page.locator('.oe-borders')).toBeHidden();
  await tool(page, '테두리').click();
  await expect(tool(page, '2px')).toHaveAttribute('aria-pressed', 'true');
});

test('선을 따라 끌어서 긋고 지운다', async ({ page }) => {
  await tool(page, '테두리').click();
  await tool(page, '2px').click();
  await tool(page, '선 그리기').click();
  await expect(tool(page, '테두리')).toHaveAttribute('aria-pressed', 'true');
  const [first, last] = [(await cell(page, 0).boundingBox())!, (await cell(page, 6).boundingBox())!];
  const x = first.x + first.width;
  const drag = async () => {
    await page.mouse.move(x + 2, first.y + 12);
    await page.mouse.down();
    await page.mouse.move(x - 2, last.y + last.height - 12, { steps: 4 });
    await shot(page, 'border-pen');
    await page.mouse.up();
  };
  await drag();
  const right = async () => [await side(page, 0, 'right'), await side(page, 3, 'right'), await side(page, 6, 'right')];
  expect(await right()).toEqual(Array(3).fill(`2px solid ${DARK}`));
  expect(await side(page, 4, 'left')).toBe(`2px solid ${DARK}`);
  // 지나간 가로선과 열 너비, 셀 선택은 그대로다
  expect(await side(page, 0, 'bottom')).toBe(GRAY);
  expect(Math.abs((await cell(page, 0).boundingBox())!.width - first.width)).toBeLessThan(2);
  await expect(page.locator('.selectedCell')).toHaveCount(0);
  await page.keyboard.press('Control+z');
  expect((await right()).filter((v) => v.startsWith('2px'))).toEqual([]);

  await tool(page, '테두리').click();
  await tool(page, '선 지우기').click();
  await drag();
  expect(await right()).toEqual(Array(3).fill('none'));
  // 선에서 먼 곳은 평소처럼 커서를 옮긴다
  await cell(page, 8).click();
  await page.keyboard.press('End');
  await page.keyboard.type('!');
  await expect(cell(page, 8)).toHaveText('자!');
  await page.keyboard.press('Escape');
  await expect(tool(page, '테두리')).toHaveAttribute('aria-pressed', 'false');
  await page.mouse.click(first.x + 40, first.y + first.height);
  expect(await side(page, 0, 'bottom')).toBe(GRAY);
});

test('표의 바깥 선과 병합된 셀의 선도 긋는다', async ({ page }) => {
  await setHTML(page, `<p>앞</p>${table(`<tr><td colspan="2" colwidth="150,150"><p>가</p></td></tr>${row(['나', '다'])}`)}`);
  await cell(page, 0).click();
  await tool(page, '테두리').click();
  await tool(page, '선 그리기').click();
  const [top, below] = [(await cell(page, 0).boundingBox())!, (await cell(page, 1).boundingBox())!];
  await page.mouse.click(top.x + 60, top.y - 3); // 표 밖에서 눌러도 된다
  expect(await side(page, 0, 'top')).toBe(`1px solid ${DARK}`);
  await page.mouse.click(below.x + 60, below.y + 3); // 아래 셀에서 눌러도 병합된 셀의 선 전체가 바뀐다
  expect([await side(page, 0, 'bottom'), await side(page, 1, 'top'), await side(page, 2, 'top')]).toEqual(Array(3).fill(`1px solid ${DARK}`));
});

test('셀 안을 끌면 그 자리에 새 선이 생기며 셀이 나뉜다', async ({ page }) => {
  await tool(page, '테두리').click();
  await tool(page, '2px').click();
  await tool(page, '선 그리기').click();
  const rows = () => page.locator('.oe-content tr').evaluateAll((all) => all.map((el) => [...(el as HTMLTableRowElement).cells].map((c) => c.textContent + (c.colSpan * c.rowSpan > 1 ? `${c.colSpan}x${c.rowSpan}` : ''))));
  const drag = async (from: [number, number], to: [number, number]) => {
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps: 5 });
    await shot(page, 'border-draw');
    await page.mouse.up();
  };
  // 윗선에서 시작해 두 행을 세로로 가로지른다
  const [a, d] = [(await cell(page, 0).boundingBox())!, (await cell(page, 3).boundingBox())!];
  await drag([a.x + 60, a.y + 2], [a.x + 63, d.y + d.height - 3]);
  expect(await rows()).toEqual([['가', '', '나', '다'], ['라', '', '마', '바'], ['사2x1', '아', '자']]);
  expect(Math.abs((await cell(page, 0).boundingBox())!.width - 60)).toBeLessThan(3);
  expect([await side(page, 0, 'right'), await side(page, 4, 'right')]).toEqual(Array(2).fill(`2px solid ${DARK}`));
  await expect(page.locator('.selectedCell')).toHaveCount(0);
  await page.keyboard.press('Control+z');
  expect(await rows()).toEqual([['가', '나', '다'], ['라', '마', '바'], ['사', '아', '자']]);

  // 셀 안에서 시작해 가로로 긋는다
  const e = (await cell(page, 4).boundingBox())!;
  await drag([e.x + 20, e.y + e.height / 2], [e.x + e.width - 20, e.y + e.height / 2]);
  expect(await rows()).toEqual([['가', '나', '다'], ['라1x2', '마', '바1x2'], [''], ['사', '아', '자']]);
  expect(await side(page, 4, 'bottom')).toBe(`2px solid ${DARK}`);

  // 누르기만 하면 커서가 가고, 조금만 끌면 바뀌지 않는다
  const last = (await cell(page, 9).boundingBox())!;
  await drag([last.x + 50, last.y + 18], [last.x + 65, last.y + 18]);
  expect((await rows()).flat()).toHaveLength(10);
  await page.mouse.click(last.x + 50, last.y + 18);
  await page.keyboard.type('!');
  await expect(cell(page, 9)).toHaveText('자!');
});

test('끄는 동안 화면이 밀려도 보이던 자리에 긋는다', async ({ page }) => {
  await tool(page, '테두리').click();
  await tool(page, '선 그리기').click();
  const box = (await cell(page, 0).boundingBox())!;
  await page.mouse.move(box.x + 60, box.y + 4);
  await page.mouse.down();
  await page.mouse.move(box.x + 60, box.y + box.height - 4, { steps: 4 });
  // 다른 사람이 표 위에 글을 넣은 것처럼 표가 아래로 밀린다
  await page.locator('.oe-content').evaluate((el) => ((el as HTMLElement).style.paddingTop = '60px'));
  await page.mouse.up();
  const rows = await page.locator('.oe-content tr').evaluateAll((all) => all.map((el) => (el as HTMLTableRowElement).cells.length));
  expect(rows).toEqual([4, 3, 3]);
});
