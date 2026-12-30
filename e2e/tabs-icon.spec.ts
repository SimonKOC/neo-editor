import { expect, test, type Page } from '@playwright/test';

const icon = (page: Page) => page.locator('.oe-toolbar:visible').getByRole('button', { name: '탭 추가', exact: true });
const names = (page: Page) => page.locator('.oe-doc-title').allTextContents();
const body = (page: Page) => page.locator('.oe-content:visible');

test.beforeEach(({ page }) => page.goto('/'));

test('아이콘을 누르면 쓰던 글을 두고 새 탭이 열리고, 닫으면 탭 줄이 사라진다', async ({ page }) => {
  await page.evaluate(() => (window as any).editor.setHTML('<p>처음에 쓴 글</p>'));
  await expect(page.locator('.oe-docs')).toBeHidden();
  const before = await page.locator('.oe-root').boundingBox();
  await icon(page).click();
  expect(await names(page)).toEqual(['처음 글', '새 글']);
  await expect(page.locator('.oe-root:visible')).toHaveCount(1);
  const after = await page.locator('.oe-root:visible').boundingBox();
  expect([after!.x, after!.width]).toEqual([before!.x, before!.width]);
  await expect(body(page)).toBeFocused();
  await page.keyboard.type('둘째 글');
  // 새 탭의 툴바에서도 추가할 수 있다.
  await icon(page).click();
  expect(await names(page)).toEqual(['처음 글', '새 글', '새 글 2']);
  // 불러오기만 한 처음 글에는 점이 없고, 닫을 수도 없다.
  const first = page.locator('.oe-doc').first();
  await expect(first).not.toHaveClass(/oe-doc-dirty/);
  await expect(first.locator('.oe-doc-close')).toHaveCount(0);
  await first.click();
  await expect(body(page)).toHaveText('처음에 쓴 글');
  expect(await page.evaluate(() => (window as any).editor.getHTML())).toBe('<p>처음에 쓴 글</p>');
  await first.focus();
  await page.keyboard.press('Delete');
  expect(await names(page)).toHaveLength(3);
  await page.locator('.oe-doc').nth(2).locator('.oe-doc-close').click();
  await page.locator('.oe-doc').nth(1).locator('.oe-doc-close').click();
  await page.getByRole('alertdialog').getByRole('button', { name: '닫기' }).click();
  await expect(page.locator('.oe-docs')).toBeHidden();
  await expect(body(page)).toHaveText('처음에 쓴 글');
  await expect(body(page)).toBeFocused();
});

test('디자인과 색이 모든 탭에 적용되고, 저장 버튼은 보고 있는 탭을 저장한다', async ({ page }) => {
  await icon(page).click();
  await page.keyboard.type('저장할 글');
  await page.locator('#design').selectOption('navy');
  await expect(page.locator('.oe-root:visible')).toHaveClass(/oe-navy/);
  await icon(page).click();
  await expect(page.locator('.oe-root:visible')).toHaveClass(/oe-navy/);
  await page.locator('.oe-doc').nth(1).click();
  await expect(page.locator('.oe-doc').nth(1)).toHaveClass(/oe-doc-dirty/);
  const [popup] = await Promise.all([page.waitForEvent('popup'), page.locator('#save').click()]);
  await expect(popup.locator('#contents')).toContainText('저장할 글');
  await expect(page.locator('.oe-doc').nth(1)).not.toHaveClass(/oe-doc-dirty/);
  // 탭마다 버전이 따로다.
  await page.locator('.oe-toolbar:visible').getByRole('button', { name: '이전 버전' }).click();
  await expect(page.locator('.oe-versions:visible .oe-version')).toHaveCount(1);
});

test('새로고침하면 추가한 탭이 돌아오고, 없애면 원래대로 남는다', async ({ page }) => {
  await icon(page).click();
  await page.keyboard.type('남길 글');
  await page.reload();
  await expect(page.locator('.oe-doc')).toHaveCount(2);
  await expect(body(page)).toHaveText('남길 글');
  const left = await page.evaluate(() => {
    const { editor } = window as any;
    editor.getDocumentTabs().destroy();
    const visible = [...document.querySelectorAll<HTMLElement>('.oe-root')].filter((el) => el.offsetWidth).length;
    editor.destroy();
    return [visible, document.querySelectorAll('.oe-root, .oe-docs, .oe-doc-container').length];
  });
  expect(left).toEqual([1, 0]);
});

test('폼과 최대 개수', async ({ page }) => {
  const result = await page.evaluate(() => {
    const NeoEditor = (window as any).editor.constructor;
    const form = document.body.appendChild(document.createElement('form'));
    form.innerHTML = '<textarea name="body"><p>폼의 글</p></textarea>';
    const editor = NeoEditor.create(form.querySelector('textarea'), { documentTabs: { max: 2, title: '신청서' } });
    const tabs = editor.getDocumentTabs();
    tabs.open();
    tabs.getActive().editor.core.insertHTML('<p>다른 글</p>');
    form.querySelector<HTMLElement>('.oe-root:not([hidden]) .oe-toolbar [aria-label="탭 추가"]')!.click();
    const value = new FormData(form).get('body');
    const notice = form.querySelector('.oe-root:not([hidden]) .oe-notice')!.textContent;
    const plain = NeoEditor.create(document.body.appendChild(document.createElement('div')));
    const out = [value, tabs.getTabs().map((tab: any) => tab.title), notice, plain.getDocumentTabs()];
    plain.destroy();
    editor.destroy();
    return [...out, form.querySelector('textarea')!.hidden];
  });
  expect(result).toEqual(['<p>폼의 글</p>', ['신청서', '새 글'], expect.stringContaining('더 열 수 없습니다'), null, false]);
});
