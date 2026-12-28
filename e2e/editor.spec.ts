import { expect, test, type Page } from '@playwright/test';
import { openSample } from './sample';

const content = (page: Page) => page.locator('.oe-content');
const getHTML = (page: Page): Promise<string> => page.evaluate(() => (window as any).editor.getHTML());
const errors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const list: string[] = [];
  errors.set(page, list);
  page.on('pageerror', (e) => list.push(e.message));
  page.on('console', (m) => m.type() === 'error' && list.push(m.text()));
  await page.goto('/');
  await content(page).click();
});
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]));

/** 두벌식 입력처럼 글자마다 조합 과정을 거친다. */
async function typeHangul(page: Page, syllables: string[][]) {
  const cdp = await page.context().newCDPSession(page);
  for (const steps of syllables) {
    for (const text of steps) await cdp.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
    await cdp.send('Input.insertText', { text: steps.at(-1)! });
  }
}
const HANGUL = [['ㅎ', '하', '한'], ['ㄱ', '그', '글'], ['ㅇ', '이', '입'], ['ㄹ', '려', '력']];

async function insertTable(page: Page, rows: number, cols: number) {
  await page.getByRole('button', { name: '표 넣기', exact: true }).click();
  await page.getByRole('button', { name: `${rows}행 ${cols}열 표 넣기` }).click();
}

async function dragCells(page: Page, from: number, to: number) {
  const a = (await page.locator('.oe-content td').nth(from).boundingBox())!;
  const b = (await page.locator('.oe-content td').nth(to).boundingBox())!;
  await page.mouse.move(a.x + 20, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
}

test('한글 조합 입력이 문단에서 깨지지 않고 Undo/Redo된다', async ({ page }) => {
  await typeHangul(page, HANGUL);
  await expect(content(page)).toHaveText('한글입력');
  await page.keyboard.press('Control+z');
  await expect(content(page)).not.toHaveText('한글입력');
  await page.keyboard.press('Control+y');
  await expect(content(page)).toHaveText('한글입력');
});

test('굵게 상태와 표 셀에서 한글 조합 입력이 된다', async ({ page }) => {
  await page.keyboard.press('Control+b');
  await typeHangul(page, HANGUL);
  expect(await getHTML(page)).toBe('<p><strong>한글입력</strong></p>');
  await page.keyboard.press('Enter');
  await insertTable(page, 2, 2);
  await typeHangul(page, HANGUL);
  await page.keyboard.press('Tab');
  await typeHangul(page, HANGUL);
  await expect(page.locator('.oe-content td').nth(0)).toHaveText('한글입력');
  await expect(page.locator('.oe-content td').nth(1)).toHaveText('한글입력');
});

test('셀을 드래그해 병합하고 다시 분할한다', async ({ page }) => {
  await insertTable(page, 3, 3);
  await expect(page.locator('.oe-content td')).toHaveCount(9);
  await dragCells(page, 0, 4);
  await expect(page.locator('.selectedCell')).toHaveCount(4);
  await page.getByRole('button', { name: '셀 병합' }).click();
  await expect(page.locator('.oe-content td')).toHaveCount(6);
  expect(await getHTML(page)).toContain('colspan="2" rowspan="2"');
  await page.getByRole('button', { name: '셀 분할' }).click();
  // 병합하기 전의 칸 수가 들어 있다.
  await page.locator('.oe-split').getByRole('button', { name: '적용' }).click();
  await expect(page.locator('.oe-content td')).toHaveCount(9);
});

test('열 너비를 끌어서 바꾸고 저장 후에도 유지한다', async ({ page }) => {
  await insertTable(page, 2, 3);
  const cell = page.locator('.oe-content td').first();
  const before = (await cell.boundingBox())!;
  const x = before.x + before.width - 1;
  const y = before.y + before.height / 2;
  await page.mouse.move(x - 10, y);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 100, y, { steps: 5 });
  await page.mouse.up();
  const width = (await cell.boundingBox())!.width;
  expect(Math.abs(before.width - 100 - width)).toBeLessThan(3);
  const saved = await getHTML(page);
  await page.evaluate((html) => (window as any).editor.setHTML(html), saved);
  expect(Math.abs((await cell.boundingBox())!.width - width)).toBeLessThan(1);
  expect(await getHTML(page)).toBe(saved);
});

test('클립보드 이미지를 붙여넣고 비율을 유지하며 크기를 바꾼다', async ({ page }) => {
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 300;
    canvas.height = 150;
    canvas.getContext('2d')!.fillRect(0, 0, 300, 150);
    const blob = await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), 'image/png'));
    const data = new DataTransfer();
    data.items.add(new File([blob], '그림.png', { type: 'image/png' }));
    document.querySelector('.oe-content')!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  const img = page.locator('.oe-content img');
  await expect(img).toBeVisible();
  expect(await getHTML(page)).toContain('width="240" height="120"');
  await img.hover();
  const handle = (await page.locator('[data-resize-handle="bottom-right"]').boundingBox())!;
  await page.mouse.move(handle.x + 5, handle.y + 5);
  await page.mouse.down();
  await page.mouse.move(handle.x - 95, handle.y - 45, { steps: 5 });
  await page.mouse.up();
  const [, w, h] = /width="(\d+)" height="(\d+)"/.exec(await getHTML(page))!.map(Number);
  expect(Math.abs(w - 140)).toBeLessThan(6);
  expect(Math.abs(w / h - 2)).toBeLessThan(0.05);
  await page.getByRole('button', { name: '가운데 정렬' }).click();
  expect(await getHTML(page)).toContain('data-align="center"');
});

test('소스에서 고친 내용을 반영하고, 정리된 항목을 알린다', async ({ page }) => {
  await page.keyboard.type('hello');
  await page.getByRole('tab', { name: 'HTML' }).click();
  const source = page.getByLabel('HTML 소스', { exact: true });
  await expect(source).toHaveValue('<p>hello</p>');
  await source.fill('<p>수정됨<script>alert(1)</script></p><marquee>움직임</marquee>');
  await page.getByRole('tab', { name: '편집' }).click();
  await expect(content(page)).toContainText('수정됨');
  await expect(page.locator('.oe-notice')).toContainText('<script>');
  expect(await getHTML(page)).not.toContain('script');
});

test('예제 문서가 저장 후 똑같이 복원되고 .eml로 내보내진다', async ({ page }) => {
  await openSample(page);
  await expect(page.locator('.oe-content img')).toHaveCount(2);
  const saved = await getHTML(page);
  const result = await page.evaluate((html) => (window as any).editor.setHTML(html), saved);
  expect(result.removed).toEqual([]);
  expect(await getHTML(page)).toBe(saved);
  const eml: string = await page.evaluate(async () => {
    const { editor, toEml } = window as any;
    return toEml(await editor.exportEmail(), { subject: 'test' });
  });
  expect(eml.match(/^Content-ID:/gm)).toHaveLength(1);
  expect(eml).toContain('multipart/related');
});

test('문서를 불러온 뒤 Ctrl+Z로 이전 문서가 돌아오지 않는다', async ({ page }) => {
  await page.keyboard.type('old');
  await page.evaluate(() => (window as any).editor.setHTML('<p>new</p>'));
  await content(page).click();
  await page.keyboard.press('Control+z');
  expect(await getHTML(page)).toBe('<p>new</p>');
  await page.keyboard.press('Control+]');
  expect(await getHTML(page)).toBe('<p style="margin-left: 32px;">new</p>');
});
