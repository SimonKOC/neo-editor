import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openDemo } from './demo';

const tool = (page: Page, name: string) => page.locator('.oe-toolbar').getByRole('button', { name, exact: true });
const html = (page: Page) => page.evaluate(() => (window as any).editor.getHTML() as string);
const notes = (page: Page) => page.locator('.oe-footnotes p');
const card = (page: Page) => page.locator('.oe-comment-card');
const shot = async (page: Page, name: string) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await page.evaluate(() => (window as any).editor.setHTML('<p>첫 문단</p><p>둘째 문단</p>'));
});

test('각주를 넣고, 번호나 아래쪽 글을 눌러 고치고 지운다', async ({ page }) => {
  await page.locator('.oe-content p').nth(1).click();
  await page.keyboard.press('End');
  await tool(page, '각주').click();
  const input = page.locator('.oe-panel:visible textarea');
  await expect(input).toBeFocused();
  await shot(page, 'footnote-add');
  await page.keyboard.type('뒤의 각주');
  await page.keyboard.press('Enter');
  await page.keyboard.type(' 이어서'); // 바로 이어서 쓸 수 있다
  await expect(page.locator('.oe-content > p').nth(1)).toHaveText('둘째 문단 이어서');

  await page.locator('.oe-content p').first().click();
  await page.keyboard.press('End');
  await tool(page, '각주').click();
  await page.keyboard.type('앞의 각주');
  await page.locator('.oe-panel:visible').getByRole('button', { name: '넣기' }).click();
  await expect(notes(page)).toHaveText(['1) 앞의 각주', '2) 뒤의 각주']);
  await expect(page.locator('.oe-content sup').nth(1)).toHaveAttribute('data-number', '2)');

  await page.locator('.oe-content sup').first().click();
  await expect(card(page).locator('textarea')).toHaveValue('앞의 각주');
  await shot(page, 'footnote-edit');
  expect((await new AxeBuilder({ page }).include('.oe-comment-card').analyze()).violations.map((v) => v.id)).toEqual([]);
  await card(page).locator('textarea').fill('고친 각주');
  await card(page).getByRole('button', { name: '수정' }).click();
  await expect(card(page)).toHaveCount(0);
  await expect(notes(page)).toHaveText(['1) 고친 각주', '2) 뒤의 각주']);

  // 긴 각주도 잘리지 않고 다 보인다
  await page.locator('.oe-content sup').first().click();
  await card(page).locator('textarea').fill('긴 각주입니다. '.repeat(8));
  await card(page).getByRole('button', { name: '수정' }).click();
  await notes(page).first().click();
  await expect.poll(() => card(page).locator('textarea').evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
  await card(page).locator('textarea').fill('고친 각주');
  await page.keyboard.press('Enter');

  await notes(page).nth(1).click();
  await expect(card(page).locator('textarea')).toHaveValue('뒤의 각주');
  await card(page).getByRole('button', { name: '삭제' }).click();
  await expect(notes(page)).toHaveText(['1) 고친 각주']);
  await page.keyboard.press('Control+z');
  await expect(notes(page)).toHaveCount(2);
});

test('각주가 있어도 글 끝에서 쓰고 모두 선택해 지울 수 있다', async ({ page }) => {
  await page.evaluate(() => (window as any).editor.setHTML('<p>가<sup data-footnote="하나"></sup></p>'));
  await page.locator('.oe-content p').first().click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('나');
  await page.keyboard.press('Enter');
  await page.keyboard.type('다');
  await expect(page.locator('.oe-content > p')).toHaveText(['가나', '다']);
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Backspace');
  await expect(notes(page)).toHaveCount(0);
  expect(await html(page)).toBe('');
});

test('미리보기에서 번호를 누르면 각주로 가고, 메일에는 글자로 들어간다', async ({ page }) => {
  await page.evaluate(() => (window as any).editor.setHTML('<p>가<sup data-footnote="하나"></sup></p>' + '<p>줄</p>'.repeat(60)));
  const mail = await page.evaluate(async () => (window as any).editor.exportEmail());
  expect(mail.text).toContain('가1)');
  expect(mail.text).toContain('1) 하나');
  expect(mail.html).not.toMatch(/data-footnote|<section|href=/);
  await page.getByRole('tab', { name: '미리보기' }).click();
  const frame = page.frameLocator('iframe.oe-preview');
  await expect(frame.locator('section[data-footnotes] p')).not.toBeInViewport();
  await frame.locator('sup a').click();
  await expect(frame.locator('section[data-footnotes] p')).toBeInViewport();
});

test('복사해 붙여넣어도 각주가 이어지고, 복사한 글에는 내용이 함께 있다', async ({ page }) => {
  await page.evaluate(() => (window as any).editor.setHTML('<p>가<sup data-footnote="하나"></sup>나</p><p>끝</p>'));
  await page.locator('.oe-content p').first().click();
  await page.keyboard.press('Control+a');
  const copied = await page.evaluate(() => {
    const data = new DataTransfer();
    document.querySelector('.oe-content')!.dispatchEvent(new ClipboardEvent('copy', { clipboardData: data, bubbles: true, cancelable: true }));
    return data.getData('text/html');
  });
  expect(copied).toContain('1)</a> 하나');
  await page.locator('.oe-content > p').last().click();
  await expect(page.locator('.oe-content sup.ProseMirror-selectednode')).toHaveCount(0);
  await page.evaluate((text) => {
    const data = new DataTransfer();
    data.setData('text/html', text);
    document.querySelector('.oe-content')!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, copied);
  await expect(notes(page)).toHaveText(['1) 하나', '2) 하나']);
  expect((await html(page)).match(/<section/g)).toHaveLength(1);
});
