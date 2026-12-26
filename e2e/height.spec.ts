import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const LONG = '<p>줄</p>'.repeat(80);
/** 데모의 편집기를 없애고 옵션을 바꿔 다시 만든다. */
const create = (page: Page, options: Record<string, unknown>, data: Record<string, string> = {}) =>
  page.evaluate(([value, attributes]) => {
    const w = window as any;
    const Editor = w.editor.constructor;
    w.editor.destroy();
    const host = document.querySelector<HTMLElement>('#editor')!;
    for (const name of Object.keys(host.dataset)) delete host.dataset[name];
    Object.assign(host.dataset, attributes);
    w.editor = Editor.create(host, value);
  }, [options, data] as const);
const call = (page: Page, name: string, ...args: unknown[]) => page.evaluate(([n, a]) => (window as any).editor[n as string](...(a as [])), [name, args]);
const height = (page: Page): Promise<number> => call(page, 'getHeight');
const total = (page: Page) => page.locator('.oe-root').evaluate((el: HTMLElement) => el.offsetHeight);
const handle = (page: Page) => page.getByRole('separator', { name: /^높이 조절/ });
async function drag(page: Page, dy: number) {
  const box = (await handle(page).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + dy, { steps: 5 });
  await page.mouse.up();
}

test.beforeEach(({ page }) => page.goto('/'));

test('아래쪽을 끌어 높이를 바꾸고, 두 번 누르면 처음으로 돌아간다', async ({ page }) => {
  await create(page, { height: 300 });
  await drag(page, 120);
  expect(await height(page)).toBe(420);
  await drag(page, -200);
  expect(await height(page)).toBe(220);
  await drag(page, -400);
  expect(await height(page)).toBe(100);
  await handle(page).dblclick();
  expect(await page.evaluate(() => getSelection()!.toString())).toBe('');
  expect(await height(page)).toBe(300);
  await handle(page).press('ArrowDown');
  expect(await height(page)).toBe(320);
  await expect(handle(page)).toHaveAttribute('aria-valuenow', '320');
  const { violations } = await new AxeBuilder({ page }).include('.oe-footer').analyze();
  expect(violations).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/height.png` });
});

test('HTML과 미리보기에서도 끌 수 있고 높이가 이어진다', async ({ page }) => {
  await create(page, { height: 300 });
  for (const view of ['source', 'preview']) {
    await call(page, 'setView', view);
    const before = await height(page);
    await drag(page, 50);
    expect(await height(page)).toBe(before + 50);
  }
  await call(page, 'setView', 'edit');
  expect(await height(page)).toBe(400);
});

test('글이 길어 화면에 붙은 막대를 끌어도 끝이 마우스를 따라온다', async ({ page }) => {
  await create(page, { content: LONG });
  expect(await height(page)).toBeGreaterThan(1000);
  await drag(page, -300);
  const box = (await page.locator('.oe-root').boundingBox())!;
  expect(box.y + box.height).toBeCloseTo(600, -1);
});

test('최소와 최대 높이 사이에서만 늘어나고 줄어든다', async ({ page }) => {
  await create(page, { minHeight: 200, maxHeight: 400 });
  expect(await height(page)).toBe(200);
  await call(page, 'setView', 'source');
  expect(await height(page)).toBe(200);
  await call(page, 'setView', 'edit');
  await call(page, 'setHTML', LONG);
  expect(await height(page)).toBe(400);
  await call(page, 'setView', 'preview');
  expect(await height(page)).toBe(400);
  await call(page, 'setView', 'edit');
  await drag(page, 200);
  expect(await height(page)).toBe(400);
  await drag(page, -350);
  expect(await height(page)).toBe(200);
  await call(page, 'setHeight', 250);
  expect(await height(page)).toBe(250);
  await call(page, 'setHeight', null);
  expect(await height(page)).toBe(400);
});

test('툴바까지 포함한 전체 높이를 지정한다', async ({ page }) => {
  await create(page, { height: 500, heightIncludesToolbar: true, content: LONG });
  for (const view of ['edit', 'source', 'preview']) {
    await call(page, 'setView', view);
    expect(await total(page)).toBe(500);
  }
  await call(page, 'setView', 'edit');
  // 찾기 막대가 열리거나 툴바가 여러 줄이 되어도 전체 높이는 그대로다.
  await page.getByRole('button', { name: /^찾기/ }).click();
  await page.setViewportSize({ width: 600, height: 900 });
  expect(await total(page)).toBe(500);
  await drag(page, 60);
  expect(await total(page)).toBe(560);

  await page.setViewportSize({ width: 1280, height: 900 });
  await create(page, { minHeight: 300, maxHeight: 600, heightIncludesToolbar: true });
  expect(await total(page)).toBe(300);
  // 빈 곳을 눌러도 입력할 수 있게 본문이 남는 자리를 채운다.
  const fill = await page.locator('.oe-area').evaluate((el) => el.clientHeight - el.querySelector<HTMLElement>('.oe-content')!.offsetHeight);
  expect(fill).toBe(0);
  await call(page, 'setHTML', LONG);
  expect(await total(page)).toBe(600);
});

for (const whole of [false, true]) {
  test(`전체 화면은 높이 제한을 받지 않는다 (전체 높이 ${whole})`, async ({ page }) => {
    await create(page, { height: 300, maxHeight: 400, heightIncludesToolbar: whole });
    await call(page, 'setFullscreen', true);
    expect(await total(page)).toBe(900);
    expect(await page.locator('.oe-area').evaluate((el: HTMLElement) => el.offsetHeight)).toBeGreaterThan(600);
    await expect(handle(page)).toBeHidden();
    await call(page, 'setFullscreen', false);
    expect(await height(page)).toBe(300);
  });
}

test('태그의 data 속성으로 높이를 주고, 코드의 옵션이 우선한다', async ({ page }) => {
  expect(await height(page)).toBe(500); // 데모의 index.html
  await create(page, {}, { height: '50vh' });
  expect(await height(page)).toBe(450);
  await create(page, { height: 320 }, { height: '500' });
  expect(await height(page)).toBe(320);
  await create(page, {}, { minHeight: '200', maxHeight: '400' });
  expect(await height(page)).toBe(200);
  await call(page, 'setHTML', LONG);
  expect(await height(page)).toBe(400);
  await create(page, {}, { height: ' ' });
  expect(await height(page)).toBe(460);
});

test('탭이 없으면 얇은 손잡이만 보이고, 끄면 아무것도 없다', async ({ page }) => {
  await create(page, { tabs: false, height: 200 });
  expect((await page.locator('.oe-footer').boundingBox())!.height).toBeLessThan(16);
  await drag(page, 40);
  expect(await height(page)).toBe(240);
  await create(page, { tabs: false, height: 200, resizable: false });
  await expect(page.locator('.oe-footer')).toHaveCount(0);
});
