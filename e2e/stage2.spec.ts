import { expect, test, type Page } from '@playwright/test';

const content = (page: Page) => page.locator('.oe-content');
const getHTML = (page: Page): Promise<string> => page.evaluate(() => (window as any).editor.getHTML());
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await content(page).click();
});

test('업로드 중에 글을 쓰고 커서를 옮겨도 이미지가 원래 자리에 순서대로 들어간다', async ({ page }) => {
  await page.evaluate(() => {
    const w = window as any;
    w.finish = [];
    w.editor.core.options.uploadImage = (file: File) =>
      new Promise((resolve, reject) => w.finish.push((ok: boolean) => (ok ? resolve({ url: `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><title>${file.name}</title></svg>` }) : reject(new Error('업로드 실패')))));
    w.editor.setHTML('<p>앞</p><p>자리</p><p>뒤</p>');
    w.editor.core.engine.commands.setTextSelection(6); // '자리' 끝
    const png = (name: string) => new File(['x'], name, { type: 'image/png' });
    w.done = w.editor.core.insertImages([png('one.png'), png('bad.png'), png('two.png')]);
  });
  await expect(page.locator('.oe-uploading')).toHaveCount(3);
  expect(await page.evaluate(() => (window as any).editor.isUploading())).toBe(true);
  const cursor = () => page.evaluate(() => (window as any).editor.core.engine.state.selection.from);
  await content(page).locator('p').first().click();
  await expect.poll(cursor).toBeLessThan(3);
  // 엔진은 포커스를 받고 20ms 뒤 커서를 다시 맞추므로, 그 사이에 누른 Home은 되돌려질 수 있다.
  await expect(async () => {
    await page.keyboard.press('Home');
    expect(await cursor()).toBe(1);
  }).toPass();
  await page.keyboard.type('new ');
  await page.evaluate(async () => {
    const w = window as any;
    w.finish[2](true); // 마지막 파일이 먼저 끝나도 순서를 지킨다
    w.finish[1](false);
    w.finish[0](true);
    await w.done;
  });
  await page.keyboard.type('text ');
  await expect(page.locator('.oe-uploading')).toHaveCount(0);
  await expect(page.locator('.oe-notice')).toContainText('업로드 실패');
  const html = (await getHTML(page)).replace(/<img[^>]*alt="(\w+)"[^>]*>/g, '[$1]');
  expect(html).toBe('<p>new text 앞</p><p>자리</p>[one][two]<p>뒤</p>');
});

test('업로드 중 다른 문서를 불러오면 이미지를 넣지 않는다', async ({ page }) => {
  await page.evaluate(async () => {
    const w = window as any;
    let finish = (_: unknown) => {};
    w.editor.core.options.uploadImage = () => new Promise((resolve) => (finish = resolve));
    const done = w.editor.core.insertImages([new File(['x'], 'a.png', { type: 'image/png' })]);
    w.editor.setHTML('<p>다른 문서</p>');
    finish({ url: 'data:,' });
    await done;
  });
  expect(await getHTML(page)).toBe('<p>다른 문서</p>');
});

test('찾기 막대로 찾고 바꾼다', async ({ page }) => {
  await page.evaluate(() => (window as any).editor.setHTML('<p>사과 배 사과</p><p>사과</p>'));
  await content(page).click();
  await page.keyboard.press('Control+Home');
  await page.keyboard.press('Control+f');
  await expect(page.getByLabel('찾을 내용')).toBeFocused();
  await page.keyboard.insertText('사과');
  await expect(page.locator('.oe-find-count')).toHaveText('1 / 3');
  await expect(page.locator('.oe-match')).toHaveCount(3);
  await page.keyboard.press('Enter');
  await expect(page.locator('.oe-find-count')).toHaveText('2 / 3');
  await page.getByLabel('바꿀 내용').fill('감');
  await button(page, '바꾸기').click();
  await expect(content(page).locator('p').first()).toHaveText('사과 배 감');
  await button(page, '모두 바꾸기').click();
  await expect(page.locator('.oe-find-count')).toHaveText('2개를 바꿨습니다');
  await page.getByLabel('찾을 내용').press('Escape');
  await expect(page.locator('.oe-find')).toBeHidden();
  expect(await getHTML(page)).toBe('<p>감 배 감</p><p>감</p>');
});

test('특수문자를 커서 자리에 넣는다', async ({ page }) => {
  await page.keyboard.type('ab');
  await page.keyboard.press('ArrowLeft');
  await button(page, '특수문자').click();
  await button(page, '※').click();
  await button(page, '㎡').click();
  await expect(content(page)).toHaveText('a※㎡b');
  await expect(button(page, '※')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button(page, '※')).toBeHidden();
});

test('드래그로 고른 셀에 테두리와 세로 정렬을 적용한다', async ({ page }) => {
  await button(page, '표 넣기').click();
  await page.getByRole('button', { name: '3행 3열 표 넣기' }).click();
  const cell = (i: number) => page.locator('.oe-content td').nth(i);
  const [a, b] = [(await cell(0).boundingBox())!, (await cell(4).boundingBox())!];
  await page.mouse.move(a.x + 20, a.y + 10);
  await page.mouse.down();
  await page.mouse.move(b.x + 40, b.y + 15, { steps: 6 });
  await page.mouse.up();
  await page.getByLabel('세로 정렬').selectOption('middle');
  await button(page, '테두리').click();
  await button(page, '선 색').click();
  await page.locator('.oe-colors:visible').getByLabel('색상 코드').fill('#ff0000');
  await page.keyboard.press('Enter');
  await page.getByLabel('선 두께').selectOption('2');
  await button(page, '바깥쪽').click();
  await expect(cell(0)).toHaveCSS('border-top', '2px solid rgb(255, 0, 0)');
  await expect(cell(4)).toHaveCSS('border-right', '2px solid rgb(255, 0, 0)');
  await expect(cell(5)).toHaveCSS('border-left', '2px solid rgb(255, 0, 0)');
  await expect(cell(8)).toHaveCSS('border-top', '1px solid rgb(191, 191, 191)');
  await expect(cell(4)).toHaveCSS('vertical-align', 'middle');
  const saved = await getHTML(page);
  await page.evaluate((html) => (window as any).editor.setHTML(html), saved);
  expect(await getHTML(page)).toBe(saved);
});

for (const [name, html, pos, expected] of [
  ['빈 문단', '<p>앞</p><p><br></p><p>뒤</p>', 4, '<p>앞</p>[a][b]<p>뒤</p>'],
  ['문단 가운데', '<p>가나</p>', 2, '<p>가</p>[a][b]<p>나</p>'],
  ['목록 항목', '<ul><li><p>가</p></li></ul>', 3, '<ul><li><p>가</p>[a][b]<p><br></p></li></ul>'],
  ['빈 표 셀', '<table><tbody><tr><td><p><br></p></td></tr></tbody></table><p>끝</p>', 4, '[a][b]<p><br></p></td>'],
  ['문단 처음', '<p>가나</p>', 1, '[a][b]<p>가나</p>'],
] as const) {
  test(`이미지 두 장을 ${name}에 넣는다`, async ({ page }) => {
    await page.evaluate(async ([html, pos]) => {
      const { editor } = window as any;
      const canvas = document.createElement('canvas');
      const blob = await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), 'image/png'));
      editor.setHTML(html);
      editor.core.engine.commands.setTextSelection(pos);
      await editor.core.insertImages(['a.png', 'b.png'].map((n) => new File([blob], n, { type: 'image/png' })));
    }, [html, pos] as const);
    expect((await getHTML(page)).replace(/<img[^>]*alt="(\w+)"[^>]*>/g, '[$1]')).toContain(expected);
    await page.evaluate(() => {
      const { engine } = (window as any).editor.core;
      while (engine.commands.undo());
    });
    expect(await getHTML(page)).not.toContain('<img');
    if (!html.includes('table')) expect(await getHTML(page)).toBe(html);
  });
}
