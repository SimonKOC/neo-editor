import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openDemo } from './demo';

const bar = (page: Page) => page.getByRole('group', { name: '이미지 크기' });
const size = (page: Page, name: string) => bar(page).getByRole('button', { name, exact: true });
const field = (page: Page) => bar(page).getByLabel('이미지 너비 (px)');
const images = (page: Page) => page.locator('.oe-content img');
const getHTML = (page: Page): Promise<string> => page.evaluate(() => (window as any).editor.getHTML());
const shot = async (page: Page, name: string) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
const widths = (page: Page) => images(page).evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().width)));
/** 지정한 크기의 사진을 파일로 넣는다. */
const insert = (page: Page, width: number, height: number, method = 'insertImages') =>
  page.evaluate(async ([w, h, name]) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#5a93c9';
    context.fillRect(0, 0, w, h);
    const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), 'image/png'));
    await (window as any).editor.core[name]([new File([blob], 'photo.png', { type: 'image/png' })]);
  }, [width, height, method] as const);
const recreate = (page: Page, options: Record<string, unknown>) =>
  page.evaluate((value) => {
    const w = window as any;
    const Editor = w.editor.constructor;
    w.editor.destroy();
    w.editor = Editor.create('#editor', value);
  }, options);

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await page.locator('.oe-content').click();
});

test('사진은 작게 들어가고, 누르면 뜨는 메뉴에서 너비를 적거나 고른다', async ({ page }) => {
  await insert(page, 1600, 1000);
  expect(await getHTML(page)).toContain('width="240" height="150"');
  await expect(bar(page)).toHaveCount(0);
  await images(page).click();
  await expect(bar(page)).toBeVisible();
  await expect(page.getByRole('group', { name: '선택한 글자 서식' })).toHaveCount(0);
  await expect(field(page)).toHaveValue('240');
  await shot(page, 'image-size');
  const { violations } = await new AxeBuilder({ page }).include('.oe-selection-bar').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);

  const full = await page.locator('.oe-content').evaluate((el) => el.clientWidth - 28);
  for (const [name, width] of [['480', 480], ['본문 너비', full], ['240', 240], ['원래 크기', full], ['300', 300], ['5000', full], ['5', 24]] as const) {
    if (Number(name)) {
      await field(page).fill(name);
      await field(page).press('Enter');
      await expect(field(page)).toBeFocused();
    } else await size(page, name).click();
    await expect(field(page)).toHaveValue(String(width)); // 본문보다 넓게 적으면 실제 값으로 바뀐다
    expect(await widths(page)).toEqual([width]);
    expect(await getHTML(page)).toContain(`width="${width}" height="${Math.round(width * 0.625)}"`);
    await expect(bar(page)).toBeVisible();
    await shot(page, `image-size-${width}`);
  }
  await field(page).fill('350');
  await size(page, '적용').click();
  await expect(field(page)).toHaveValue('350');
  expect(await widths(page)).toEqual([350]);
  await expect(bar(page)).toBeVisible();
  // 적다가 적용하지 않고 다른 버튼을 누르면 버튼이 우선한다.
  await field(page).fill('333');
  await size(page, '본문 너비').click();
  await expect(field(page)).toHaveValue(String(full));
  await field(page).blur();
  await expect(bar(page)).toHaveCount(0); // 에디터를 벗어나면 메뉴가 닫힌다
  expect(await widths(page)).toEqual([full]);
  await page.locator('.oe-content p').last().click();
  await images(page).click();
  await field(page).fill('24');
  await field(page).press('Enter');
  // 잘못 적으면 그대로 둔다.
  await field(page).fill('');
  await field(page).press('Enter');
  await expect(field(page)).toHaveValue('24');
  await field(page).press('ArrowUp');
  expect(await widths(page)).toEqual([25]);
  await page.keyboard.press('Escape');
  await expect(bar(page)).toHaveCount(0);
});

test('작은 사진은 그대로 들어가고, 원하면 원래보다 키울 수 있다', async ({ page }) => {
  await insert(page, 100, 50);
  expect(await getHTML(page)).toContain('width="100" height="50"');
  await images(page).click();
  await expect(size(page, '원래 크기')).toHaveAttribute('aria-pressed', 'true');
  await field(page).fill('180');
  await field(page).press('Enter');
  expect(await widths(page)).toEqual([180]);
  await size(page, '원래 크기').click();
  expect(await widths(page)).toEqual([100]);
  await size(page, '본문 너비').click();
  expect((await widths(page))[0]).toBeGreaterThan(500);
});

test('끌어서 바꾸면 메뉴가 따라오고, 고른 크기는 실행 취소된다', async ({ page }) => {
  await insert(page, 800, 400);
  await images(page).click();
  await page.waitForTimeout(600); // 0.5초 안에 이어진 편집은 실행 취소가 하나로 묶인다
  const handle = (await page.locator('[data-resize-handle="bottom-right"]').boundingBox())!;
  await page.mouse.move(handle.x + 5, handle.y + 5);
  await page.mouse.down();
  await page.mouse.move(handle.x + 85, handle.y + 45, { steps: 5 });
  await page.mouse.up();
  await expect(bar(page)).toBeVisible();
  const [dragged] = await widths(page);
  expect(dragged).toBeGreaterThan(300);
  await expect(bar(page).locator('.oe-group:first-child [aria-pressed="true"]')).toHaveCount(0);
  await page.waitForTimeout(600);
  await expect(field(page)).toHaveValue(String(dragged));
  await field(page).fill('480');
  await field(page).press('Enter');
  expect(await widths(page)).toEqual([480]);
  await page.locator('.oe-content').focus();
  await page.keyboard.press('Control+z');
  await expect.poll(() => widths(page)).toEqual([dragged]);
});

test('나란히 놓은 사진은 칸도 함께 바뀌고 본문을 넘지 않는다', async ({ page }) => {
  await insert(page, 1200, 800);
  await images(page).click();
  await insert(page, 1200, 800, 'insertImagesBeside');
  await expect(images(page)).toHaveCount(2);
  const before = await widths(page);
  expect(Math.abs(before[0] - 240)).toBeLessThan(3);
  await images(page).last().click();
  await field(page).fill('480');
  await field(page).press('Enter');
  expect(await widths(page)).toEqual([before[0], 480]);
  // 적고 나서 다른 사진을 누르면 누른 사진의 크기는 바뀌지 않는다.
  await field(page).fill('400');
  await images(page).first().click();
  await expect(field(page)).toHaveValue(String(before[0]));
  expect((await widths(page))[0]).toBe(before[0]);
  await images(page).last().click();
  await size(page, '본문 너비').click();
  const [left, right] = await widths(page);
  expect(left).toBe(before[0]);
  expect(right).toBeGreaterThan(600);
  const over = await images(page).last().evaluate((el) => el.closest('table')!.getBoundingClientRect().right - el.closest('.oe-content')!.getBoundingClientRect().right);
  expect(over).toBeLessThanOrEqual(-14);
  await shot(page, 'image-size-row');
});

test('처음 너비와 메뉴를 옵션으로 바꾼다', async ({ page }) => {
  await recreate(page, { imageWidth: 'full', imageToolbar: false });
  await page.locator('.oe-content').click();
  await insert(page, 1600, 1000);
  expect((await widths(page))[0]).toBeGreaterThan(900);
  await images(page).click();
  await page.waitForTimeout(100);
  await expect(bar(page)).toHaveCount(0);
  await recreate(page, { imageWidth: 320 });
  await page.locator('.oe-content').click();
  await insert(page, 1600, 1000);
  expect(await widths(page)).toEqual([320]);
  await images(page).click();
  await expect(bar(page)).toBeVisible();
  await page.evaluate(() => (window as any).editor.setReadOnly(true));
  await expect(bar(page)).toHaveCount(0);
});
