import { expect, test, type Page } from '@playwright/test';
import { openDemo } from './demo';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const wrap = (page: Page, side: string) => page.locator('.oe-selection-bar').getByRole('button', { name: `${side}에 두고 글 흘리기` });
const image = (page: Page) => page.locator('.oe-content img');
const text = (page: Page) => page.locator('.oe-content p').first();
const top = async (locator: ReturnType<typeof image>) => (await locator.boundingBox())!.y;
/** 문단의 첫 글자가 놓인 왼쪽 위치 */
const textLeft = (page: Page) => text(page).evaluate((el) => {
  const range = document.createRange();
  range.setStart(el.firstChild!, 0);
  range.setEnd(el.firstChild!, 1);
  return range.getBoundingClientRect().left;
});

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await page.evaluate((src) => (window as any).editor.setHTML(`<img src="${src}" width="200" height="120"><p>${'이미지 옆으로 흐르는 글입니다. '.repeat(20)}</p>`), PNG);
  await image(page).click();
});

test('이미지를 한쪽에 두면 글이 옆으로 흐르고, 다시 누르면 풀린다', async ({ page }) => {
  const before = await textLeft(page);
  const ownLine = page.locator('.oe-selection-bar').getByRole('button', { name: '한 줄 전체 차지' });
  await expect(ownLine).toHaveAttribute('aria-pressed', 'true');
  await wrap(page, '왼쪽').click();
  await expect(wrap(page, '왼쪽')).toHaveAttribute('aria-pressed', 'true');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/image-wrap.png` });
  expect(await textLeft(page)).toBeGreaterThan(before + 200);
  expect(Math.abs((await top(text(page))) - (await top(image(page))))).toBeLessThan(10);
  await wrap(page, '오른쪽').click();
  expect(await textLeft(page)).toBeCloseTo(before, 0);
  expect((await image(page).boundingBox())!.x).toBeGreaterThan(900);
  await expect(page.locator('.oe-toolbar').getByRole('button', { name: '이미지 캡션' })).toBeDisabled();
  // 좁은 화면에서는 이미지가 한 줄을 차지한다.
  await page.setViewportSize({ width: 400, height: 800 });
  expect(await top(text(page))).toBeGreaterThan((await top(image(page))) + 119);
  await page.setViewportSize({ width: 1280, height: 900 });
  await image(page).click();
  await expect(ownLine).toHaveAttribute('aria-pressed', 'false');
  await ownLine.click();
  await expect(ownLine).toHaveAttribute('aria-pressed', 'true');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/image-own-line.png` });
  expect(await top(text(page))).toBeGreaterThan((await top(image(page))) + 119);
  await wrap(page, '왼쪽').click();
  await wrap(page, '왼쪽').click(); // 켜진 버튼을 다시 눌러도 풀린다
  expect(await page.evaluate(() => (window as any).editor.getHTML())).not.toContain('float');
});

test('미리보기와 저장한 글에서도 같은 자리에 놓인다', async ({ page }) => {
  await wrap(page, '왼쪽').click();
  const left = await textLeft(page) - (await image(page).boundingBox())!.x;
  await page.getByRole('tab', { name: '미리보기' }).click();
  const frame = page.frameLocator('.oe-preview');
  const shown = await frame.locator('p').evaluate((el) => {
    const range = document.createRange();
    range.setStart(el.firstChild!, 0);
    range.setEnd(el.firstChild!, 1);
    return range.getBoundingClientRect().left - document.querySelector('img')!.getBoundingClientRect().left;
  });
  expect(Math.abs(shown - left)).toBeLessThan(1);
});
