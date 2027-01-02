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
const undo = (page: Page) => bar(page).getByRole('button', { name: '실행 취소' });
const symbol = (page: Page) => bar(page).getByRole('button', { name: '특수문자', exact: true });
const mergeCells = (page: Page) => bar(page).getByRole('button', { name: '셀 병합' });
const bold = (page: Page) => bar(page).getByRole('button', { name: '굵게' });
const shot = async (page: Page, name: string) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));

test.beforeEach(({ page }) => page.goto('/'));

test('버튼으로 접고 펴며, 본문 선택은 그대로다', async ({ page }) => {
  await create(page, { height: 300, content: '<p>hello</p>' });
  await shot(page, 'unfolded');
  await page.locator('.oe-content p').dblclick();
  await fold(page).click();
  await expect(undo(page)).toBeVisible();
  await expect(symbol(page)).toBeHidden();
  await expect(mergeCells(page)).toBeHidden();
  expect(await bar(page).evaluate((el: HTMLElement) => el.offsetHeight)).toBe(41);
  expect(await call(page, 'getHeight')).toBe(300);
  expect(await call(page, 'isToolbarCollapsed')).toBe(true);
  await shot(page, 'folded');
  const { violations } = await new AxeBuilder({ page }).include('.oe-root').analyze();
  expect(violations).toEqual([]);
  await page.keyboard.press('Control+b');
  await expect(page.locator('.oe-content strong')).toHaveText('hello');
  await unfold(page).click();
  await expect(symbol(page)).toBeVisible();
  await expect(mergeCells(page)).toBeVisible();
  await expect(bold(page)).toHaveAttribute('aria-pressed', 'true');
  expect(await call(page, 'isToolbarCollapsed')).toBe(false);
});

test('너비가 바뀌어도 맨 윗줄만 남고, 그 자리는 펼쳤을 때와 같다', async ({ page }) => {
  await create(page, { toolbarCollapsed: true });
  const tools = () =>
    bar(page).evaluate((el) =>
      [...el.querySelectorAll<HTMLElement>('.oe-row:first-child > .oe-group')]
        .filter((group) => group.checkVisibility({ visibilityProperty: true }))
        .map((group) => [group.offsetLeft, group.offsetTop]),
    );
  const counts: number[] = [];
  for (const width of [420, 800, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForFunction((value) => innerWidth === value, width);
    // 너비가 바뀐 다음 프레임에 다시 접는다.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    expect((await tools()).every(([, top]) => top === 5)).toBe(true);
    await shot(page, `folded-${width}`);
    const folded = await tools();
    counts.push(folded.length);
    await unfold(page).click();
    const all = await tools();
    expect(all.length).toBeGreaterThan(folded.length);
    // 펼치면 더보기 버튼의 자리가 비어 맨 윗줄에 도구가 더 들어갈 수 있다.
    expect(all.slice(0, folded.length)).toEqual(folded);
    await fold(page).click();
  }
  expect(counts[2]).toBeGreaterThan(counts[0]);
});

test('접어도 맨 윗줄의 도구와 창을 쓸 수 있고, 화살표는 보이는 도구만 지나간다', async ({ page }) => {
  await create(page, { toolbarCollapsed: true, content: '<p>hello</p>' });
  await page.locator('.oe-content p').dblclick();
  await bar(page).getByRole('button', { name: '글자색', exact: true }).click();
  const panel = bar(page).locator('.oe-colors:not([hidden])');
  await expect(panel).toBeVisible();
  await shot(page, 'folded-panel');
  await page.keyboard.press('Escape');
  await page.locator('.oe-content').click();
  await page.keyboard.press('Alt+F10');
  await page.keyboard.press('End');
  await expect(unfold(page)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(bar(page).getByRole('button', { name: '전체 화면', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(bar(page).getByRole('button', { name: '더보기' })).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  expect(await page.evaluate(() => document.activeElement!.checkVisibility({ visibilityProperty: true }))).toBe(true);
  expect(await page.evaluate(() => !!document.activeElement!.closest('.oe-row'))).toBe(true);
});

test('접으면 더보기가 마지막 도구 뒤에 나오고, 누르면 나머지 도구가 본문 위에 뜬다', async ({ page }) => {
  await create(page, { height: 300, content: '<p>hello</p>' });
  const more = bar(page).getByRole('button', { name: '더보기' });
  await expect(more).toBeHidden();
  await fold(page).click();
  await expect(more).toBeVisible();
  // 맨 윗줄에서 보이는 마지막 도구의 바로 오른쪽이다.
  const gap = async () => {
    const right = await bar(page).evaluate((el) => Math.max(...[...el.querySelectorAll('.oe-row:first-child > .oe-group:not(.oe-folded)')].map((g) => g.getBoundingClientRect().right)));
    return (await more.boundingBox())!.x - right;
  };
  expect(Math.abs(await gap())).toBeLessThanOrEqual(1);
  expect((await more.locator('svg').boundingBox())!.width).toBe(20);
  const top = () => page.locator('.oe-area').evaluate((el) => el.getBoundingClientRect().top);
  const before = await top();
  await page.locator('.oe-content p').dblclick();
  await more.click();
  await expect(symbol(page)).toBeVisible();
  await expect(mergeCells(page)).toBeVisible();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  expect(await top()).toBe(before);
  expect(await call(page, 'isToolbarCollapsed')).toBe(true);
  await shot(page, 'more');
  const { violations } = await new AxeBuilder({ page }).include('.oe-toolbar').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  // 고른 글자가 그대로여서 이어서 쓸 수 있고, 안쪽 창은 Esc로 먼저 닫힌다.
  await bar(page).getByRole('button', { name: '글머리 목록' }).click();
  await expect(page.locator('.oe-content li')).toHaveText('hello');
  await bar(page).getByRole('button', { name: '특수문자', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(bar(page).locator('.oe-panel:not([hidden])')).toHaveCount(0);
  await expect(symbol(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(symbol(page)).toBeHidden();
  await expect(page.locator('.oe-content')).toBeFocused(); // 커서는 본문에 그대로 있다
  // 본문을 누르거나, 글을 쓰거나, 찾기를 열거나, 창 너비가 바뀌면 닫힌다.
  const reopen = async () => {
    await more.click();
    await expect(symbol(page)).toBeVisible();
  };
  await reopen();
  await page.mouse.click(400, 500);
  await expect(symbol(page)).toBeHidden();
  await page.locator('.oe-content p').click();
  await reopen();
  await page.keyboard.type('a');
  await expect(symbol(page)).toBeHidden();
  await expect(page.locator('.oe-content')).toContainText('a');
  await reopen();
  await bar(page).getByRole('button', { name: /찾기/ }).click();
  await expect(symbol(page)).toBeHidden();
  await expect(page.locator('.oe-find')).toBeVisible();
  await reopen();
  await page.setViewportSize({ width: 800, height: 900 });
  await expect(symbol(page)).toBeHidden();
  await expect.poll(gap).toBeLessThanOrEqual(1);
  expect(await top()).toBeGreaterThanOrEqual(await bar(page).evaluate((el) => el.getBoundingClientRect().bottom));
  // 펼치면 사라지고, 도구가 한 줄뿐이면 나오지 않는다.
  await reopen();
  await unfold(page).click();
  await expect(more).toBeHidden();
  await expect(symbol(page)).toBeVisible();
  await create(page, { toolbar: ['bold', 'italic'], toolbarCollapsed: true });
  await expect(more).toBeHidden();
});

test('전체 화면 버튼은 접기 버튼 바로 왼쪽에 있고, 접어도 HTML 화면에서도 쓸 수 있다', async ({ page }) => {
  const full = bar(page).getByRole('button', { name: '전체 화면', exact: true });
  const beside = async (other: ReturnType<typeof fold>) => {
    const [a, b] = [(await full.boundingBox())!, (await other.boundingBox())!];
    expect(a.y).toBe(b.y);
    expect(b.x - a.x - a.width).toBe(2);
  };
  for (const width of [1280, 420]) {
    await page.setViewportSize({ width, height: 900 });
    await beside(fold(page));
    await shot(page, `corner-${width}`);
  }
  await fold(page).click();
  await beside(unfold(page));
  await call(page, 'setView', 'source');
  await full.click();
  expect(await call(page, 'isFullscreen')).toBe(true);
  await full.click();
  expect(await call(page, 'isFullscreen')).toBe(false);
  // 접기 버튼을 끄면 그 자리에 오고, 도구가 이것뿐이면 줄에 들어간다. 빼면 없다.
  await create(page, { toolbarCollapsible: false });
  expect(await bar(page).locator('.oe-corner > *').count()).toBe(1);
  await create(page, { toolbar: ['fullscreen'], toolbarCollapsible: false });
  await expect(bar(page).locator('.oe-row').getByRole('button', { name: '전체 화면' })).toBeVisible();
  await create(page, { toolbar: ['bold'], toolbarCollapsible: false });
  await expect(bar(page).locator('.oe-corner')).toHaveCount(0);
});

test('오른쪽 위 버튼이 도구와 겹치지 않는다', async ({ page }) => {
  for (const width of [1280, 800, 420]) {
    await page.setViewportSize({ width, height: 900 });
    const overlaps = await bar(page).evaluate((el) => {
      const a = el.querySelector('.oe-corner')!.getBoundingClientRect();
      return [...el.querySelectorAll('.oe-row > .oe-group > *')].filter((tool) => {
        const b = tool.getBoundingClientRect();
        return b.left < a.right && a.left < b.right && b.top < a.bottom && a.top < b.bottom;
      }).length;
    });
    expect(overlaps, String(width)).toBe(0);
  }
});

test('접은 툴바는 본문, 알림, 소스를 가리지 않고, 페이지를 내려도 남는다', async ({ page }) => {
  await create(page, { toolbarCollapsed: true, content: `<p>${'가나다라 '.repeat(2000)}</p>` });
  const bottom = async () => bar(page).evaluate((el) => el.getBoundingClientRect().bottom);
  const top = (selector: string) => page.locator(selector).evaluate((el) => el.getBoundingClientRect().top);
  expect(await top('.oe-area')).toBeGreaterThanOrEqual(await bottom());
  await page.evaluate(() => scrollTo(0, 400));
  expect((await unfold(page).boundingBox())!.y).toBeGreaterThanOrEqual(0);
  await page.evaluate(() => scrollTo(0, 0));
  await page.evaluate(() => (window as any).editor.showNotice('알림'));
  expect(await top('.oe-notice')).toBeGreaterThanOrEqual(await bottom());
  await page.locator('.oe-notice button').click();
  await call(page, 'setView', 'source');
  await page.evaluate(() => scrollTo(0, 0)); // 커서가 글 끝에 있어 페이지가 내려가 있다
  expect(await top('.oe-source')).toBeGreaterThanOrEqual(await bottom());
  await unfold(page).click();
  await expect(fold(page)).toBeVisible();
});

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

test('useTool로 접힌 도구까지 이름으로 쓰고, 쓸 수 없으면 false를 돌려준다', async ({ page }) => {
  await page.goto('/');
  await page.locator('.oe-content').click();
  const use = (name: string) => page.evaluate((item) => (window as any).editor.useTool(item), name);
  expect(await use('bold')).toBe(true);
  await page.keyboard.type('굵게');
  await expect(page.locator('.oe-content strong')).toHaveText('굵게');
  await page.evaluate(() => (window as any).editor.setToolbarCollapsed(true));
  expect(await use('link')).toBe(true);
  await expect(page.locator('.oe-panel:visible')).toHaveCount(1);
  await expect(page.locator('.oe-panel:visible input').first()).toBeFocused(); // 바로 주소를 적을 수 있다
  await page.keyboard.press('Escape');
  await expect(page.locator('.oe-panel:visible')).toHaveCount(0);
  expect(await use('table')).toBe(true);
  await expect(page.locator('.oe-panel:visible button').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await page.evaluate(() => (window as any).editor.setView('source'));
  expect(await use('bold')).toBe(false);
  await page.evaluate(() => (window as any).editor.setView('edit'));
  expect(await use('variable2')).toBe(false);
});
