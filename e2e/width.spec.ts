import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** 너비가 800px인 자리에 편집기를 다시 만든다. */
const create = (page: Page, options: Record<string, unknown>, data: Record<string, string> = {}) =>
  page.evaluate(([value, attributes]) => {
    const w = window as any;
    const Editor = w.editor.constructor;
    w.editor.destroy();
    const host = document.querySelector<HTMLElement>('#editor')!;
    for (const name of Object.keys(host.dataset)) delete host.dataset[name];
    Object.assign(host.dataset, attributes);
    host.style.cssText = 'width: 800px; margin: 0';
    w.editor = Editor.create(host, value);
  }, [options, data] as const);
const call = (page: Page, name: string, ...args: unknown[]) => page.evaluate(([n, a]) => (window as any).editor[n as string](...(a as [])), [name, args]);
const width = (page: Page): Promise<number> => call(page, 'getWidth');
const handle = (page: Page) => page.getByRole('separator', { name: /^너비 조절/ });
const shot = async (page: Page, name: string) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
async function drag(page: Page, dx: number) {
  const box = (await handle(page).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + 7, { steps: 5 });
  await page.mouse.up();
}

test.beforeEach(({ page }) => page.goto('/'));

test('데모에서 너비를 줄이고 늘린다', async ({ page }) => {
  expect(await width(page)).toBe(1000);
  await shot(page, 'width-demo');
  await drag(page, 80);
  expect(await width(page)).toBe(1080);
  await drag(page, -500);
  expect(await width(page)).toBe(580);
  await shot(page, 'width-narrow');
});

test('오른쪽 끝을 끌어 너비를 바꾸고, 두 번 누르면 처음으로 돌아간다', async ({ page }) => {
  await create(page, { width: 600 });
  const height = await call(page, 'getHeight');
  await drag(page, 100);
  expect(await width(page)).toBe(700);
  // 너비만 바뀌고, 자동 높이는 고정되지 않는다.
  expect(await call(page, 'getHeight')).toBe(height);
  await expect(page.locator('.oe-root')).not.toHaveClass(/oe-fixed|oe-resizing/);
  await drag(page, 400);
  expect(await width(page)).toBe(800);
  await drag(page, -700);
  expect(await width(page)).toBe(280);
  await handle(page).dblclick();
  expect(await width(page)).toBe(600);
  await handle(page).press('ArrowRight');
  await handle(page).press('ArrowRight');
  await handle(page).press('ArrowLeft');
  expect(await width(page)).toBe(620);
  await expect(handle(page)).toHaveAttribute('aria-valuenow', '620');
  const { violations } = await new AxeBuilder({ page }).include('.oe-footer').analyze();
  expect(violations).toEqual([]);
});

test('최소와 최대 너비를 지키고, 놓인 자리보다 넓어지지 않는다', async ({ page }) => {
  await create(page, {});
  expect(await width(page)).toBe(800);
  await create(page, { width: 2000 });
  expect(await width(page)).toBe(800);
  await create(page, { width: 500, minWidth: 400, maxWidth: 600 });
  await drag(page, 250);
  expect(await width(page)).toBe(600);
  await drag(page, -250);
  expect(await width(page)).toBe(400);
  await call(page, 'setWidth', '50%');
  expect(await width(page)).toBe(400);
  await call(page, 'setWidth', null);
  expect(await width(page)).toBe(600);
  await create(page, { minWidth: 2000 });
  expect(await width(page)).toBe(800);
});

test('태그로도 정하고, 코드의 옵션이 우선한다', async ({ page }) => {
  await create(page, {}, { width: '500' });
  expect(await width(page)).toBe(500);
  await create(page, { width: 450 }, { width: '500' });
  expect(await width(page)).toBe(450);
  await create(page, {}, { minWidth: '300', maxWidth: '50%' });
  expect(await width(page)).toBe(400);
});

test('전체 화면은 너비 제한을 받지 않는다', async ({ page }) => {
  await create(page, { width: 500, maxWidth: 600 });
  await call(page, 'setFullscreen', true);
  expect(await width(page)).toBe(1280);
  await expect(handle(page)).toBeHidden();
  await call(page, 'setFullscreen', false);
  expect(await width(page)).toBe(500);
});

test('손잡이를 한쪽만 두거나 모두 끈다', async ({ page }) => {
  const names = () => page.getByRole('separator').evaluateAll((all) => all.map((el) => el.getAttribute('aria-label')!.slice(0, 2)));
  await create(page, {});
  expect(await names()).toEqual(['높이', '너비']);
  await create(page, { resizable: 'height' });
  expect(await names()).toEqual(['높이']);
  await create(page, { resizable: 'width', width: 500, characterCount: true });
  expect(await names()).toEqual(['너비']);
  await drag(page, 50);
  expect(await width(page)).toBe(550);
  const [grip, root] = [(await handle(page).boundingBox())!, (await page.locator('.oe-root').boundingBox())!];
  expect(root.x + root.width - (grip.x + grip.width)).toBeLessThan(3);
  await create(page, { resizable: false });
  expect(await names()).toEqual([]);
});
