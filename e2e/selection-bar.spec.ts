import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const bar = (page: Page) => page.getByRole('group', { name: '선택한 글자 서식' });
const setHTML = (page: Page, html: string) => page.evaluate((value) => (window as any).editor.setHTML(value), html);
const getHTML = (page: Page): Promise<string> => page.evaluate(() => (window as any).editor.getHTML());
const shot = async (page: Page, name: string) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
const recreate = (page: Page, options: Record<string, unknown>) =>
  page.evaluate((value) => {
    const w = window as any;
    const Editor = w.editor.constructor;
    w.editor.destroy();
    w.editor = Editor.create('#editor', value);
  }, options);

test.beforeEach(({ page }) => page.goto('/'));

test('글자를 선택하면 메뉴가 뜨고, 크기와 서식을 이어서 바꾼다', async ({ page }) => {
  await setHTML(page, '<p>첫째</p><p>둘째</p><p>셋째</p><p>넷째 문단입니다</p>');
  const text = page.locator('.oe-content p').last();
  await text.click();
  await expect(bar(page)).toHaveCount(0);
  await text.dblclick({ position: { x: 10, y: 10 } });
  await expect(bar(page)).toBeVisible();
  const [menu, line] = [(await bar(page).boundingBox())!, (await text.boundingBox())!];
  expect(menu.y + menu.height).toBeLessThanOrEqual(line.y);
  // 글을 덜 가리도록 툴바보다 작다.
  expect(menu.height).toBeLessThanOrEqual(30);
  expect(menu.width).toBeLessThanOrEqual(460);
  await shot(page, 'selection-bar');
  const { violations } = await new AxeBuilder({ page }).include('.oe-selection-bar').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);

  await bar(page).getByLabel('글자 크기').selectOption('20');
  await expect(bar(page)).toBeVisible();
  await bar(page).getByRole('button', { name: '굵게' }).click();
  await expect(bar(page).getByRole('button', { name: '굵게' })).toHaveAttribute('aria-pressed', 'true');
  await bar(page).getByRole('button', { name: '글자색' }).click();
  await shot(page, 'selection-bar-color');
  await bar(page).getByRole('button', { name: '파랑', exact: true }).click();
  const strong = page.locator('.oe-content strong');
  await expect(strong).toHaveText('넷째');
  const html = await getHTML(page);
  expect(html).toContain('font-size: 20pt');
  expect(html).toContain('color: rgb(26, 102, 201)');

  await bar(page).getByRole('button', { name: '링크' }).click();
  await bar(page).getByLabel('주소').fill('example.com');
  await page.keyboard.press('Enter');
  await expect(page.locator('.oe-content a')).toHaveText('넷째');

  await page.keyboard.press('Escape');
  await expect(bar(page)).toHaveCount(0);
  await page.keyboard.press('Shift+ArrowRight');
  await expect(bar(page)).toBeVisible();
  await page.keyboard.type('글');
  await expect(bar(page)).toHaveCount(0);
});

test('끄는 동안에는 숨고, 첫 줄에서는 아래에 떠서 툴바와 글을 가리지 않는다', async ({ page }) => {
  await setHTML(page, '<p>첫째 문단입니다</p><p>둘째</p>');
  const box = (await page.locator('.oe-content p').first().boundingBox())!;
  await page.mouse.move(box.x + 2, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 60, box.y + 10, { steps: 4 });
  await expect(bar(page)).toHaveCount(0);
  await page.mouse.up();
  await expect(bar(page)).toBeVisible();
  const menu = (await bar(page).boundingBox())!;
  expect(menu.y).toBeGreaterThanOrEqual(box.y + box.height);
  const root = (await page.locator('.oe-root').boundingBox())!;
  expect(menu.x).toBeGreaterThanOrEqual(root.x);
  await page.getByRole('heading', { name: 'Neo Editor' }).click();
  await expect(bar(page)).toHaveCount(0);
});

test('셀이나 이미지, 읽기 전용, HTML 화면에서는 뜨지 않는다', async ({ page }) => {
  await setHTML(page, '<table><tbody><tr><td><p>가</p></td><td><p>나</p></td></tr></tbody></table><p>글자</p>');
  await page.locator('.oe-content td').first().hover();
  await page.mouse.down();
  await page.locator('.oe-content td').last().hover();
  await page.mouse.up();
  await expect(page.locator('.selectedCell')).toHaveCount(2);
  await page.waitForTimeout(100);
  await expect(bar(page)).toHaveCount(0);
  await page.locator('.oe-content > p').last().dblclick({ position: { x: 5, y: 5 } });
  await expect(bar(page)).toBeVisible();
  await page.getByRole('tab', { name: 'HTML' }).click();
  await expect(bar(page)).toHaveCount(0);
  await page.getByRole('tab', { name: '편집', exact: true }).click();
  await page.evaluate(() => (window as any).editor.setReadOnly(true));
  await page.locator('.oe-content > p').last().dblclick({ position: { x: 5, y: 5 } });
  await page.waitForTimeout(100);
  await expect(bar(page)).toHaveCount(0);
});

test('옵션으로 구성을 바꾸거나 끄고, 툴바에서 뺀 도구는 나오지 않는다', async ({ page }) => {
  const select = async () => {
    await page.locator('.oe-content').click();
    await page.keyboard.press('Control+a');
    await page.waitForTimeout(100);
  };
  const tools = () => bar(page).locator('button, select').evaluateAll((all) => all.filter((el) => !el.closest('.oe-panel')).map((el) => el.getAttribute('aria-label')));
  await recreate(page, { content: '<p>글자</p>', toolbar: ['bold', 'undo'] });
  await select();
  expect(await tools()).toEqual(['굵게 (Ctrl+B)']);
  await recreate(page, { content: '<p>글자</p>', toolbar: false });
  await select();
  await expect(bar(page)).toHaveCount(0);
  await recreate(page, { content: '<p>글자</p>', toolbar: false, selectionToolbar: ['italic', 'color'] });
  await select();
  expect(await tools()).toEqual(['기울임 (Ctrl+I)', '글자색']);
  await bar(page).getByRole('button', { name: '글자색' }).click();
  const panel = (await page.locator('.oe-colors:visible').boundingBox())!;
  const root = (await page.locator('.oe-root').boundingBox())!;
  expect(panel.x).toBeGreaterThanOrEqual(root.x);
  await recreate(page, { content: '<p>글자</p>', selectionToolbar: false });
  await select();
  await expect(bar(page)).toHaveCount(0);
});
