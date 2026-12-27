import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const editor = (page: Page) => page.locator('.oe-content');
const card = (page: Page) => page.locator('.oe-comment-card');
const panel = (page: Page) => page.locator('.oe-toolbar .oe-comments');
const open = (page: Page) => page.locator('.oe-toolbar').getByRole('button', { name: '댓글', exact: true }).click();
const getHTML = (page: Page, options = {}): Promise<string> => page.evaluate((value) => (window as any).editor.getHTML(value), options);
const shot = async (page: Page, name: string) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => (window as any).editor.setHTML('<p>첫째 문단입니다</p><p>둘째 문단입니다</p>'));
});

test('선택한 글자에 댓글을 달고, 누르면 뜨는 창에서 답하고 해결한다', async ({ page }) => {
  await editor(page).locator('p').first().dblclick({ position: { x: 10, y: 10 } });
  await page.getByRole('group', { name: '선택한 글자 서식' }).getByRole('button', { name: '댓글', exact: true }).click();
  await page.keyboard.type('표현을 바꿔 주세요');
  await shot(page, 'comment-new');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-comment]')).toHaveText(/첫째/);
  await expect(card(page)).toHaveCount(0);
  await page.locator('[data-comment]').click();
  await expect(card(page)).toContainText('데모 사용자');
  await expect(card(page)).toContainText('표현을 바꿔 주세요');
  const { violations } = await new AxeBuilder({ page }).include('.oe-comment-card').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await card(page).getByLabel('답글을 적으세요').fill('네, 바꿨습니다');
  await card(page).getByLabel('답글을 적으세요').press('Enter');
  await expect(card(page)).toContainText('네, 바꿨습니다');
  await expect(card(page).getByLabel('답글을 적으세요')).toBeFocused();
  await shot(page, 'comment-card');
  // 글을 이어 쓰면 창이 글을 가리지 않게 사라진다.
  await editor(page).focus();
  await page.keyboard.type('가');
  await expect(card(page)).toHaveCount(0);
  await page.locator('[data-comment]').click();
  await card(page).getByRole('button', { name: '해결' }).click();
  await expect(card(page)).toHaveCount(0);
  await expect(page.locator('[data-comment]')).toHaveAttribute('data-resolved', '');
  await open(page);
  await expect(panel(page).locator('.oe-resolved')).toHaveCount(1);
  await panel(page).getByRole('button', { name: '다시 열기' }).click();
  await panel(page).getByRole('button', { name: '삭제' }).click();
  await expect(page.locator('[data-comment]')).toHaveCount(0);
});

test('목록에서 그 자리로 가고, 미리보기와 메일에는 나오지 않는다', async ({ page }) => {
  await open(page);
  await expect(panel(page)).toContainText('글자를 선택하고 누르면');
  await page.keyboard.press('Escape');
  await editor(page).locator('p').last().selectText();
  await open(page);
  await panel(page).getByLabel('댓글을 적으세요').fill('비밀 의견');
  await panel(page).getByRole('button', { name: '등록' }).click();
  await editor(page).locator('p').first().click();
  await open(page);
  await shot(page, 'comment-list');
  await panel(page).getByRole('button', { name: '둘째 문단입니다' }).click();
  await expect(panel(page)).toBeHidden();
  await page.keyboard.type('X');
  expect(await getHTML(page, { comments: 'remove' })).toBe('<p>첫째 문단입니다</p><p>둘X째 문단입니다</p>');
  expect(await getHTML(page)).toContain('비밀 의견');
  const outputs = await page.evaluate(async () => {
    const { editor } = window as any;
    return JSON.stringify([editor.getPrintHTML(), await editor.exportEmail()]);
  });
  expect(outputs).not.toContain('비밀 의견');
});

test('글을 옮기면 댓글도 따라가고, 다른 문서의 댓글은 들어오지 않는다', async ({ page }) => {
  await editor(page).locator('p').first().selectText();
  await page.evaluate(() => (window as any).editor.core.addComment('의견'));
  await page.keyboard.press('Control+x');
  await expect(page.locator('[data-comment]')).toHaveCount(0);
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Control+v');
  await expect(page.locator('[data-comment]')).toHaveText('첫째 문단입니다');
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData('text/html', `<p><span data-comment='{"id":"other","items":[{"author":"남","at":1,"text":"다른 문서"}]}'>붙인 글</span></p>`);
    document.querySelector('.oe-content')!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(editor(page)).toContainText('붙인 글');
  expect(await getHTML(page)).not.toContain('다른 문서');
});
