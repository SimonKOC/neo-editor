import { expect, test, type Page } from '@playwright/test';

const content = (page: Page) => page.locator('.oe-content');
const bar = (page: Page) => page.locator('.oe-draft');
const saved = (page: Page) => page.locator('.oe-saved');
const type = async (page: Page, text: string) => {
  await content(page).click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(text);
  await expect(saved(page)).toHaveText(/^임시 저장됨 /);
};

test.beforeEach(({ page }) => page.goto('/'));

test('새로고침한 뒤 작성하던 글을 복구한다', async ({ page }) => {
  await expect(bar(page)).toBeHidden();
  await type(page, '작성 중');
  await page.reload();
  await expect(bar(page)).toContainText('임시 저장한 글이 있습니다');
  await expect(content(page)).toHaveText('');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/draft.png` });

  // 고르기 전에 새로 써도 이전 글을 잃지 않는다
  await type(page, '다른 글');
  await page.reload();
  await expect(bar(page)).toBeVisible();
  await bar(page).getByRole('button', { name: '삭제' }).click(); // 다른 글
  await bar(page).getByRole('button', { name: '복구' }).click();
  await expect(content(page)).toHaveText('작성 중');
  await expect(bar(page)).toBeHidden();
  await expect(content(page)).toBeFocused(); // 엔진은 다음 화면을 그릴 때 커서를 넣는다
  await page.keyboard.press('Control+z');
  await expect(content(page)).toHaveText('');
});

test('입력 직후 페이지를 떠나도 남고, 저장을 마치면 지운다', async ({ page }) => {
  await content(page).click();
  await page.keyboard.type('급히 나감');
  await page.goto('about:blank');
  await page.goto('/');
  await bar(page).getByRole('button', { name: '복구' }).click();
  await expect(content(page)).toHaveText('급히 나감');
  // 저장하는 동안 더 쓴 내용은 남긴다
  await page.evaluate(async () => {
    const { editor } = window as any;
    const html = editor.getHTML();
    editor.core.engine.commands.insertContentAt(1, '더 ');
    await editor.clearDraft(html);
  });
  await expect(saved(page)).toHaveText(/^임시 저장됨 /);
  await page.reload();
  await expect(bar(page)).toBeVisible();
  await bar(page).getByRole('button', { name: '복구' }).click();
  await expect(content(page)).toHaveText('더 급히 나감');
  await page.evaluate(() => (window as any).editor.clearDraft());
  await page.reload();
  await page.waitForTimeout(500);
  await expect(bar(page)).toBeHidden();
});

test('저장된 문서와 같으면 묻지 않고, HTML 소스를 고치던 내용도 남긴다', async ({ page }) => {
  await type(page, '같은 글');
  await page.reload();
  await expect(bar(page)).toBeVisible();
  await page.evaluate(() => (window as any).editor.setHTML('<p>같은 글</p>'));
  await expect(bar(page)).toBeHidden();
  await page.getByRole('tab', { name: 'HTML' }).click();
  await page.getByLabel('HTML 소스').fill('<p>소스 <b>수정');
  await expect(saved(page)).toHaveText(/^임시 저장됨 /);
  await expect(page.getByLabel('HTML 소스')).toHaveValue('<p>소스 <b>수정');
  await page.reload();
  await bar(page).getByRole('button', { name: '복구' }).click();
  await expect(content(page).locator('strong')).toHaveText('수정');
});
