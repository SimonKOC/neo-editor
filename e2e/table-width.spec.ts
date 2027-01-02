import { expect, test, type Page } from '@playwright/test';
import { openDemo } from './demo';

/** 표마다 스크롤이 없고 오른쪽 테두리까지 담는 영역 안에 있는지 */
const overflow = (page: Page) =>
  page.locator('.oe-content .tableWrapper').evaluateAll((all) =>
    all.flatMap((wrap) => {
      const table = wrap.querySelector('table')!.getBoundingClientRect();
      const over = wrap.scrollWidth - wrap.clientWidth;
      const right = table.right - (wrap.getBoundingClientRect().right - 4);
      return over > 0 || right > 0.5 ? [{ over, right }] : [];
    }),
  );
const insert = async (page: Page, rows: number, cols: number) => {
  await page.getByRole('button', { name: '표 넣기', exact: true }).click();
  await page.getByRole('button', { name: `${rows}행 ${cols}열 표 넣기` }).click();
};

/** 높이를 고정하면 본문 안에, 아니면 페이지에 스크롤이 생긴다. 스크롤바 자리만큼 본문 너비가 다르다. */
const open = async (page: Page, height: number | null = null) => {
  await openDemo(page);
  await page.evaluate((value) => (window as any).editor.setHeight(value), height);
};

for (const [width, height] of [[1280, null], [700, null], [1280, 300]] as const) {
  test(`새 표와 열 추가가 본문 안에 들어온다 (창 너비 ${width}, 높이 ${height ?? '자동'})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 600 });
    await open(page, height);
    for (const cols of [1, 3, 7, 8]) {
      await page.evaluate(() => (window as any).editor.setHTML(''));
      await page.locator('.oe-content').click();
      await insert(page, 8, cols); // 세로 스크롤이 생긴다
      expect(await overflow(page), `${cols}열`).toEqual([]);
      await page.getByRole('button', { name: '오른쪽에 열' }).click();
      await page.getByRole('button', { name: '왼쪽에 열' }).click();
      await expect(page.locator('.oe-content tr').first().locator('td')).toHaveCount(cols + 2);
      expect(await overflow(page), `${cols}열에 추가`).toEqual([]);
    }
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/tw-${width}-${height}.png` });
  });
}

test('목록과 셀 안의 표, 예전 표, 굵은 테두리도 넘치지 않는다', async ({ page }) => {
  await open(page);
  const set = (html: string) => page.evaluate((h) => (window as any).editor.setHTML(h), html);
  await set('<ul><li><p>목록</p></li></ul>');
  await page.locator('.oe-content li p').click();
  await insert(page, 2, 3);
  expect(await overflow(page)).toEqual([]);
  await page.locator('.oe-content td').first().click();
  await insert(page, 2, 2);
  await expect(page.locator('.oe-content td table')).toHaveCount(1);
  expect(await overflow(page)).toEqual([]);

  const border = 'border: 3px solid #ff0000';
  await set(`<table><tbody><tr><td colwidth="471" style="${border}"><p>1</p></td><td colwidth="471" style="${border}"><p>2</p></td></tr></tbody></table>`);
  expect(await overflow(page).then((all) => all.filter((o) => o.over > 0))).toEqual([]);
});

test('일부러 넓힌 표는 열을 추가해도 줄이지 않고, 한 번에 실행 취소된다', async ({ page }) => {
  await open(page);
  const html = () => page.evaluate(() => (window as any).editor.getHTML());
  const table = (w: number) => `<table><tbody><tr><td colwidth="${w}"><p>1</p></td><td colwidth="100"><p>2</p></td></tr></tbody></table>`;
  for (const [w, kept] of [[1500, true], [842, false]] as const) {
    await page.evaluate((h) => (window as any).editor.setHTML(h), table(w));
    await page.locator('.oe-content td').first().click();
    const before = await html();
    await page.getByRole('button', { name: '오른쪽에 열' }).click();
    expect((await html()).includes(`colwidth="${w}"`)).toBe(kept);
    await page.keyboard.press('Control+z');
    expect(await html()).toBe(before);
  }
});

test('종이보다 넓은 표는 인쇄할 때 비율대로 줄고, 좁은 표는 그대로다', async ({ page }) => {
  await page.goto('/');
  const widths = await page.evaluate(async () => {
    const { editor } = window as any;
    const table = (...cols: number[]) => `<table style="width:${cols.reduce((a, b) => a + b)}px;border-collapse:collapse"><colgroup>${cols.map((w) => `<col style="width:${w}px">`).join('')}</colgroup><tbody><tr>${cols.map((w) => `<td colwidth="${w}">칸</td>`).join('')}</tr></tbody></table>`;
    editor.setHTML(table(300, 900) + '<p>사이</p>' + table(100, 200));
    const before = editor.getHTML();
    const frame = document.createElement('iframe');
    frame.style.width = '680px';
    document.body.append(frame);
    await new Promise((done) => ((frame.onload = done), (frame.srcdoc = editor.getPrintHTML())));
    const cells = [...frame.contentDocument!.querySelectorAll('td')].map((cell) => Math.round(cell.getBoundingClientRect().width));
    return { cells, scroll: frame.contentDocument!.documentElement.scrollWidth, isSame: editor.getHTML() === before };
  });
  expect(widths.scroll).toBeLessThanOrEqual(680);
  expect(widths.cells[1] / widths.cells[0]).toBeCloseTo(3, 1);
  expect(widths.cells[0] + widths.cells[1]).toBeGreaterThan(670);
  expect(Math.abs(widths.cells[2] - 100)).toBeLessThanOrEqual(1);
  expect(Math.abs(widths.cells[3] - 200)).toBeLessThanOrEqual(1);
  expect(widths.isSame).toBe(true); // 저장하는 글은 바뀌지 않는다
});
