import { expect, test, type Page } from '@playwright/test';
import { openSample } from './sample';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('변경을 추적하고 목록에서 적용하거나 취소한다', async ({ page }) => {
  const content = page.locator('.oe-content');
  await content.click();
  await page.keyboard.type('hello world');
  await button(page, '변경 추적').click();
  await page.getByLabel('변경 내용 추적하기').check();
  await page.keyboard.press('Escape');
  await content.click();
  await page.keyboard.press('End');
  for (let i = 0; i < 5; i++) await page.keyboard.press('Backspace');
  await page.keyboard.type('there');
  await expect(content.locator('del')).toHaveText('world');
  await expect(content.locator('ins')).toHaveText('there');
  await page.keyboard.press('Enter');
  await page.keyboard.type('next');
  await button(page, '변경 추적').click();
  await expect(page.locator('.oe-changes li').first()).toContainText('삭제: world');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/track.png` });
  await button(page, '모두 적용').click();
  await expect(content.locator('ins, del')).toHaveCount(0);
  expect((await content.innerText()).replace(/\u200b/g, '').replace(/\n+/g, '|')).toBe('hello there|next');
});

test('인쇄 문서에 본문만 들어가고, 인쇄가 끝나면 정리된다', async ({ page }) => {
  await page.addInitScript(() => {
    // 인쇄 창은 테스트에서 닫을 수 없으므로 부르는지만 확인한다
    window.print = function () {
      (window.top as any).printed = document.body.innerText;
    };
  });
  await page.reload();
  await openSample(page);
  await button(page, '인쇄 / PDF로 저장').click();
  await expect.poll(() => page.evaluate(() => (window as any).printed ?? '')).not.toBe('');
  expect(await page.evaluate(() => (window as any).printed)).not.toContain('굵게\n');
  const frame = page.locator('iframe[data-oe-print]');
  await expect(frame).toHaveCount(1);
  await frame.evaluate((el) => (el as HTMLIFrameElement).contentWindow!.dispatchEvent(new Event('afterprint')));
  await expect(frame).toHaveCount(0);
});

test('Word로 저장하고 다시 연다', async ({ page }) => {
  await openSample(page);
  const before = await page.evaluate(() => (window as any).editor.getHTML());
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Word 저장').click()]);
  const file = process.env.SHOTS ? `${process.env.SHOTS}/export.docx` : await download.path();
  if (process.env.SHOTS) await download.saveAs(file);
  const open = async (path: string) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button(page, 'Word 열기').click()]);
    await chooser.setFiles(path);
  };
  await page.evaluate(() => (window as any).editor.setHTML(''));
  await open(file);
  await expect.poll(() => page.evaluate(() => (window as any).editor.getHTML().length)).toBeGreaterThan(1000);
  const count = (html: string, tag: string) => html.split(`<${tag}`).length;
  const after = await page.evaluate(() => (window as any).editor.getHTML());
  for (const tag of ['h1', 'h2', 'table', 'tr', 'td', 'img', 'li', 'ol', 'ul', 'a ', 'strong']) expect(count(after, tag), tag).toBe(count(before, tag));

  // 실제 Word가 만든 파일
  await open('packages/docx/test/fixtures/word.docx');
  await expect(page.locator('.oe-content h1')).toHaveText('제목 하나');
  await expect(page.locator('.oe-content img')).toHaveCount(1);
  await expect.poll(() => page.locator('.oe-content img').evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/docx-word.png` });
});

test('전체 화면, 자간, 글자 수', async ({ page }) => {
  await page.locator('.oe-content').click();
  await page.keyboard.type('ab cd');
  await expect(page.locator('.oe-count')).toHaveText('글자 수 5 (공백 제외 4)');
  await page.evaluate(() => (window as any).editor.setHTML('<p>문서 열기</p>'));
  await expect(page.locator('.oe-count')).toHaveText('글자 수 5 (공백 제외 4)');
  await page.evaluate(() => (window as any).editor.setHTML('<p>셋글자</p>'));
  await expect(page.locator('.oe-count')).toHaveText('글자 수 3 (공백 제외 3)');
  await page.locator('.oe-content').click();
  await page.keyboard.press('Control+a');
  await page.getByLabel('자간').selectOption('2px');
  await expect(page.locator('.oe-content span')).toHaveCSS('letter-spacing', '2px');
  await button(page, '전체 화면').click();
  await expect(button(page, '전체 화면')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.locator('.oe-root').boundingBox()).toEqual({ x: 0, y: 0, width: 1280, height: 900 });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/full.png` });
  await button(page, '전체 화면').click();
  expect((await page.locator('.oe-root').boundingBox())!.width).toBeLessThan(1280);
});
