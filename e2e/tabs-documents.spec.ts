import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const tab = (page: Page, name: string) => page.locator('.oe-doc').filter({ hasText: name });
const names = (page: Page) => page.locator('.oe-doc-title').allTextContents();
const body = (page: Page) => page.locator('.oe-content:visible');
const api = <T>(page: Page, run: (tabs: any) => T) => page.evaluate(`(${run})(window.tabs)`) as Promise<T>;
/** 데모의 에디터를 없애고 그 자리에 탭을 만든다. */
const start = (page: Page) =>
  page.evaluate(async () => {
    const { editor } = window as any;
    const NeoEditor = editor.constructor;
    editor.destroy();
    const documents = [
      { id: 'notice', title: '공지문', html: '<h2>워크숍 안내</h2><p>참석 여부를 알려 주세요.</p>' },
      { id: 'minutes', title: '회의록', html: '<h2>주간 회의</h2><p>참석: 김하늘, 이바다</p>' },
    ];
    (window as any).tabs = await NeoEditor.createTabs('#editor', { key: 'test', documents, editor: { height: 460, characterCount: true } });
  });
const open = async (page: Page) => {
  await page.goto('/');
  await start(page);
};
const shot = async (page: Page, name: string) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));

test.beforeEach(({ page }) => open(page));

test('탭마다 글, 실행 취소, 저장 여부가 따로 남는다', async ({ page }) => {
  expect(await names(page)).toEqual(['공지문', '회의록']);
  // 보지 않은 탭의 에디터는 아직 만들지 않는다.
  await expect(page.locator('.oe-content')).toHaveCount(1);
  await body(page).locator('p').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' 꼭');
  await expect(tab(page, '공지문')).toHaveClass(/oe-doc-dirty/);
  await tab(page, '회의록').click();
  await expect(body(page)).toContainText('주간 회의');
  await expect(tab(page, '회의록')).not.toHaveClass(/oe-doc-dirty/);
  await expect(page.locator('.oe-docs')).toHaveCount(1);
  await shot(page, 'tabs');
  const { violations } = await new AxeBuilder({ page }).include('.oe-docs').analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' / ')}`)).toEqual([]);
  await tab(page, '공지문').click();
  await expect(body(page)).toContainText('알려 주세요. 꼭');
  await expect(body(page)).toBeFocused();
  await page.keyboard.press('Control+z');
  await expect(body(page)).not.toContainText('꼭');
  // 저장한 글과 같아지면 점이 사라진다.
  await expect(tab(page, '공지문')).not.toHaveClass(/oe-doc-dirty/);
  await page.keyboard.type('다시');
  await api(page, (tabs) => tabs.markSaved());
  await expect(tab(page, '공지문')).not.toHaveClass(/oe-doc-dirty/);
});

test('추가하고 이름을 바꾸고 닫는다. 저장하지 않은 글은 묻는다', async ({ page }) => {
  await page.getByRole('button', { name: '새 글 탭' }).click();
  expect(await names(page)).toEqual(['공지문', '회의록', '새 글']);
  await expect(body(page)).toBeFocused();
  await page.keyboard.type('견적 내용');
  await tab(page, '새 글').dblclick();
  await page.getByLabel('탭 이름').fill('견적서');
  await page.keyboard.press('Enter');
  expect(await names(page)).toEqual(['공지문', '회의록', '견적서']);
  await tab(page, '견적서').locator('.oe-doc-close').click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText("'견적서'에 저장하지 않은 내용이 있습니다.");
  await shot(page, 'tabs-close');
  await page.keyboard.press('Escape');
  await expect(ask).toHaveCount(0);
  await expect(tab(page, '견적서')).toHaveCount(1);
  await page.keyboard.press('Delete');
  await ask.getByRole('button', { name: '닫기' }).click();
  expect(await names(page)).toEqual(['공지문', '회의록']);
  // 고치지 않은 글은 바로 닫히고, 마지막 탭을 닫으면 빈 탭이 열린다.
  await tab(page, '공지문').locator('.oe-doc-close').click();
  await tab(page, '회의록').locator('.oe-doc-close').click();
  expect(await names(page)).toEqual(['새 글']);
  await expect(page.locator('.oe-root')).toHaveCount(1);
});

test('끌거나 키보드로 순서를 바꾸고, 화살표로 옮겨 다닌다', async ({ page }) => {
  await page.getByRole('button', { name: '새 글 탭' }).click();
  const [from, to] = [(await tab(page, '새 글').boundingBox())!, (await tab(page, '공지문').boundingBox())!];
  await page.mouse.move(from.x + 20, from.y + 15);
  await page.mouse.down();
  await page.mouse.move(to.x + 5, to.y + 15, { steps: 12 });
  await page.mouse.up();
  expect(await names(page)).toEqual(['새 글', '공지문', '회의록']);
  await tab(page, '새 글').focus();
  await page.keyboard.press('Alt+Shift+ArrowRight');
  expect(await names(page)).toEqual(['공지문', '새 글', '회의록']);
  await expect(tab(page, '새 글')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(tab(page, '회의록')).toBeFocused();
  await expect(tab(page, '회의록')).toHaveAttribute('aria-selected', 'true');
  await expect(body(page)).toContainText('주간 회의');
  await page.keyboard.press('Home');
  await expect(tab(page, '공지문')).toBeFocused();
  await page.keyboard.press('F2');
  await page.keyboard.type('안내문');
  await page.keyboard.press('Escape');
  expect(await names(page)).toEqual(['공지문', '새 글', '회의록']);
});

test('새로고침하면 탭, 순서, 쓰던 글이 돌아온다', async ({ page }) => {
  await page.getByRole('button', { name: '새 글 탭' }).click();
  await page.keyboard.type('남길 글');
  await page.reload(); // 1초가 지나기 전에 새로고침해도 남는다
  await start(page);
  expect(await names(page)).toEqual(['공지문', '회의록', '새 글']);
  await expect(tab(page, '새 글')).toHaveAttribute('aria-selected', 'true');
  await expect(body(page)).toContainText('남길 글');
  await expect(tab(page, '새 글')).toHaveClass(/oe-doc-dirty/);
  await expect(page.locator('.oe-doc-state')).toHaveText('');
  await tab(page, '회의록').locator('.oe-doc-close').click();
  await page.waitForTimeout(1300);
  await page.reload();
  await start(page);
  expect(await names(page)).toEqual(['공지문', '새 글']);
  await tab(page, '공지문').click();
  await expect(body(page)).toContainText('워크숍 안내');
});

test('기록하는 도중에 새로고침해도 쓰던 글이 남는다', async ({ page }) => {
  await body(page).locator('p').click();
  await page.waitForTimeout(1300); // 처음 기록이 끝나기를 기다린다
  await page.evaluate(() => {
    // 이제부터의 기록은 끝나지 않는다.
    IDBFactory.prototype.open = () => ({}) as IDBOpenDBRequest;
  });
  await page.keyboard.type('기록 중');
  await page.waitForTimeout(1300);
  await page.reload();
  await start(page);
  await expect(body(page)).toContainText('기록 중');
});

test('다른 창에서 또 열면 알리고, 먼저 연 창의 글을 덮어쓰지 않는다', async ({ page, context }) => {
  const other = await context.newPage();
  await open(other);
  await expect(other.locator('.oe-doc-state')).toContainText('다른 창에서 열려 있어');
  await body(other).locator('p').click();
  await other.keyboard.type('나중 창');
  await body(page).locator('p').click();
  await page.keyboard.type('먼저 창');
  await other.waitForTimeout(1300);
  await other.close();
  await page.reload();
  await start(page);
  await expect(body(page)).toContainText('먼저 창');
  await expect(body(page)).not.toContainText('나중 창');
});

test('크기와 전체 화면을 탭이 함께 쓴다', async ({ page }) => {
  await api(page, (tabs) => {
    tabs.getActive().editor.setHeight(300);
    tabs.getActive().editor.setFullscreen(true);
  });
  await tab(page, '회의록').click();
  expect(await api(page, (tabs) => tabs.getActive().editor.isFullscreen())).toBe(true);
  await expect(page.locator('.oe-fullscreen')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('.oe-fullscreen')).toHaveCount(0);
  expect(await api(page, (tabs) => tabs.getActive().editor.getHeight())).toBe(300);
});

test('코드로 열고 저장하고 닫는다', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const NeoEditor = (window as any).tabs.getActive().editor.constructor;
    (window as any).tabs.destroy();
    const events: string[] = [];
    const tabs = await NeoEditor.createTabs('#editor', { max: 3, documents: [{ id: '1', title: '하나', html: '<p>1</p>' }], editor: { autosave: { key: 'x' } } });
    for (const name of ['add', 'activate', 'change', 'close']) tabs.on(name, (tab: any) => events.push(`${name} ${tab.id}`));
    tabs.open({ id: '2', title: '둘', html: '<p>2</p>' });
    tabs.getActive().editor.core.insertHTML('<p>더</p>');
    const dirty = tabs.hasUnsaved();
    const again = tabs.open({ id: '2', html: '<p>서버의 글</p>' }); // 쓰던 글을 지킨다
    // 저장하는 동안 더 쓴 글은 저장하지 않은 것으로 남는다.
    tabs.markSaved('2', '<p>2</p>');
    const later = tabs.hasUnsaved();
    tabs.markSaved('2');
    const saved = tabs.hasUnsaved();
    tabs.rename('2', '  둘째 ');
    tabs.open({ id: '3' });
    const full = tabs.open();
    tabs.close('2');
    const list = tabs.getTabs().map(({ id, title, html }: any) => [id, title, html]);
    tabs.destroy();
    return { events, dirty, again: again.html, later, saved, full, list, left: document.querySelectorAll('.oe-root, .oe-docs').length };
  });
  expect(result).toEqual({
    events: ['activate 2', 'add 2', 'change 2', 'change 2', 'activate 3', 'add 3', 'close 2'],
    dirty: true, again: expect.stringContaining('더'), later: true, saved: false, full: null,
    list: [['1', '하나', '<p>1</p>'], ['3', '새 글', '']], left: 0,
  });
});

test('confirmClose를 주면 기본 안내 대신 부르고, 답에 따라 닫는다', async ({ page }) => {
  await page.evaluate(async () => {
    const w = window as any;
    const NeoEditor = w.tabs.getActive().editor.constructor;
    w.tabs.destroy();
    w.asked = [];
    w.tabs = await NeoEditor.createTabs('#editor', {
      documents: [{ id: '1', title: '하나', html: '<p>1</p>' }, { id: '2', title: '둘', html: '<p>2</p>' }],
      confirmClose: (tab: { id: string }) => new Promise((resolve) => w.asked.push([tab.id, resolve])),
    });
    w.tabs.getActive().editor.core.insertHTML('<p>고침</p>');
  });
  const close = tab(page, '하나').locator('.oe-doc-close');
  const asked = () => page.evaluate(() => (window as any).asked.map(([id]: [string]) => id));
  const answer = (value: boolean) => page.evaluate((v) => (window as any).asked.at(-1)[1](v), value);
  await close.click();
  await close.click(); // 답을 기다리는 동안에는 다시 묻지 않는다
  expect(await asked()).toEqual(['1']);
  await expect(page.locator('.oe-doc-ask')).toHaveCount(0);
  await answer(false);
  await expect(page.locator('.oe-doc')).toHaveCount(2);
  await close.click();
  expect(await asked()).toEqual(['1', '1']);
  await answer(true);
  await expect(page.locator('.oe-doc')).toHaveCount(1);
  await tab(page, '둘').locator('.oe-doc-close').click(); // 고치지 않은 글은 묻지 않는다
  expect(await asked()).toHaveLength(2);
});

test.describe('휴대폰', () => {
  test.use({ viewport: { width: 380, height: 760 }, hasTouch: true, isMobile: true });
  test('탭 줄이 화면을 넘지 않는다', async ({ page }) => {
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: '새 글 탭' }).tap();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(380);
    await expect(page.getByRole('button', { name: '새 글 탭' })).toBeInViewport();
    await expect(page.locator('.oe-doc[aria-selected=true]')).toBeInViewport();
    await shot(page, 'tabs-mobile');
  });
});
