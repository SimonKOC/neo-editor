import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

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
const fold = (page: Page) => page.getByRole('button', { name: '도구 접기' });
const unfold = (page: Page) => page.getByRole('button', { name: '도구 펼치기' });
const bar = (page: Page) => page.locator('.oe-toolbar');
const bold = (page: Page) => page.getByRole('button', { name: '굵게' });
const shot = async (page: Page, name: string) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));

test.beforeEach(({ page }) => page.goto('/'));

test('버튼으로 접고 펴며, 본문 선택은 그대로다', async ({ page }) => {
  await create(page, { height: 300, content: '<p>hello</p>' });
  await shot(page, 'unfolded');
  await page.locator('.oe-content p').dblclick();
  await fold(page).click();
  await expect(bold(page)).toBeHidden();
  expect(await bar(page).evaluate((el: HTMLElement) => el.offsetHeight)).toBe(0);
  expect(await call(page, 'getHeight')).toBe(300);
  expect(await call(page, 'isToolbarCollapsed')).toBe(true);
  await shot(page, 'folded');
  const { violations } = await new AxeBuilder({ page }).include('.oe-root').analyze();
  expect(violations).toEqual([]);
  await page.keyboard.press('Control+b');
  await expect(page.locator('.oe-content strong')).toHaveText('hello');
  await unfold(page).click();
  await expect(bold(page)).toHaveAttribute('aria-pressed', 'true');
  expect(await call(page, 'isToolbarCollapsed')).toBe(false);
});

test('접으면 맨 윗부분을 눌러 바로 글을 쓸 수 있다', async ({ page }) => {
  await create(page, { height: 300, toolbarCollapsed: true, content: '<p>첫 줄</p><p>둘째 줄</p>' });
  const root = (await page.locator('.oe-root').boundingBox())!;
  for (const [x, y] of [[300, 3], [300, 15], [root.width - 60, 15]]) {
    await page.locator('.oe-content p').last().click();
    await page.mouse.click(root.x + x, root.y + y);
    await page.keyboard.press('End');
    await page.keyboard.type('!');
  }
  await expect(page.locator('.oe-content p').first()).toHaveText('첫 줄!!!');
  await shot(page, 'folded-top');
});

test('접기 버튼이 도구와 겹치지 않는다', async ({ page }) => {
  for (const width of [1280, 800, 420]) {
    await page.setViewportSize({ width, height: 900 });
    const overlaps = await bar(page).evaluate((el) => {
      const a = el.querySelector('.oe-fold')!.getBoundingClientRect();
      return [...el.querySelectorAll('.oe-row > .oe-group > *')].filter((tool) => {
        const b = tool.getBoundingClientRect();
        return b.left < a.right && a.left < b.right && b.top < a.bottom && a.top < b.bottom;
      }).length;
    });
    expect(overlaps, String(width)).toBe(0);
  }
});

for (const options of [{}, { height: 300 }, { maxHeight: 300 }]) {
  test(`접었을 때 펼치기 버튼이 글자, 스크롤바, 알림을 가리지 않는다 ${JSON.stringify(options)}`, async ({ page }) => {
    await create(page, { ...options, toolbarCollapsed: true, content: `<p>${'가나다라 '.repeat(2000)}</p>` });
    const button = (await unfold(page).boundingBox())!;
    const area = await page.locator('.oe-area').evaluate((el) => {
      const text = el.querySelector('p')!.getBoundingClientRect();
      return { textRight: text.right, textTop: text.top, inner: el.getBoundingClientRect().left + el.clientLeft + el.clientWidth };
    });
    expect(button.x).toBeGreaterThanOrEqual(area.textRight);
    // 글은 버튼 아래가 아니라 옆에서 시작한다.
    expect(area.textTop).toBeLessThan(button.y + 10);
    expect(button.x + button.width).toBeLessThanOrEqual(area.inner);
    // 페이지를 내려도 버튼은 화면에 남는다.
    if (!Object.keys(options).length) {
      await page.evaluate(() => scrollTo(0, 400));
      expect((await unfold(page).boundingBox())!.y).toBeGreaterThanOrEqual(0);
      await page.evaluate(() => scrollTo(0, 0));
    }
    await page.evaluate(() => (window as any).editor.showNotice('알림'));
    const close = (await page.locator('.oe-notice button').boundingBox())!;
    expect(close.x + close.width).toBeLessThanOrEqual(button.x);
    await shot(page, `folded-notice-${Object.keys(options)[0] ?? 'auto'}`);
    await page.locator('.oe-notice button').click();
    await call(page, 'setView', 'source');
    await shot(page, `folded-source-${Object.keys(options)[0] ?? 'auto'}`);
    await unfold(page).click();
    await expect(fold(page)).toBeVisible();
  });
}

test('전체 높이를 정했으면 접은 만큼 본문이 커진다', async ({ page }) => {
  await create(page, { height: 500, heightIncludesToolbar: true });
  const area = () => page.locator('.oe-area').evaluate((el: HTMLElement) => el.offsetHeight);
  const before = await area();
  await fold(page).click();
  expect(await call(page, 'getHeight')).toBe(500);
  expect(await area()).toBeGreaterThan(before + 20);
});

test('옵션과 태그로 처음 상태를 정하고, 코드의 옵션이 우선한다', async ({ page }) => {
  await expect(fold(page)).toBeVisible();
  await create(page, { toolbarCollapsed: true });
  await expect(unfold(page)).toBeVisible();
  await create(page, {}, { toolbarCollapsed: '' });
  await expect(unfold(page)).toBeVisible();
  await create(page, {}, { toolbarCollapsed: 'false' });
  await expect(fold(page)).toBeVisible();
  await create(page, { toolbarCollapsed: false }, { toolbarCollapsed: 'true' });
  await expect(fold(page)).toBeVisible();
  await create(page, {}, { toolbarCollapsible: 'false' });
  await expect(bold(page)).toBeVisible();
  await expect(page.locator('.oe-fold')).toHaveCount(0);
});

test('접기 버튼을 끄면 메서드로만 접고, 툴바가 완전히 사라진다', async ({ page }) => {
  await create(page, { toolbarCollapsible: false, toolbarCollapsed: true });
  await expect(bar(page)).toBeHidden();
  await call(page, 'setReadOnly', true);
  await call(page, 'setReadOnly', false);
  await expect(bar(page)).toBeHidden();
  await call(page, 'setToolbarCollapsed', false);
  await expect(bold(page)).toBeVisible();
  await call(page, 'setReadOnly', true);
  await call(page, 'setToolbarCollapsed', true);
  await call(page, 'setToolbarCollapsed', false);
  await expect(bar(page)).toBeHidden();
});

test('키보드로 접고 펴며, 열린 패널은 닫힌다', async ({ page }) => {
  await page.locator('.oe-content').click();
  await page.keyboard.press('Alt+F10');
  await page.keyboard.press('End');
  await expect(fold(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(unfold(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.oe-content')).toBeFocused();
  await page.keyboard.press('Alt+F10');
  await expect(unfold(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(fold(page)).toBeFocused();

  await page.getByRole('button', { name: '특수문자', exact: true }).click();
  await expect(page.locator('.oe-symbols')).toBeVisible();
  await page.getByRole('button', { name: '특수문자', exact: true }).focus();
  await call(page, 'setToolbarCollapsed', true);
  await expect(unfold(page)).toBeFocused();
  await call(page, 'setToolbarCollapsed', false);
  await expect(page.locator('.oe-symbols')).toBeHidden();
});
