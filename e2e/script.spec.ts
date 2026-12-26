import { fileURLToPath, pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';

// 서버 없이 파일을 그대로 연다. 빌드된 단일 파일만으로 동작해야 한다.
const url = pathToFileURL(fileURLToPath(new URL('../examples/script-tag.html', import.meta.url))).href;

test.beforeEach(async ({ page }) => {
  await page.goto(url);
});

test('script 한 줄로 두 편집기가 서로 독립적으로 동작한다', async ({ page }) => {
  const [first, second] = [page.locator('.oe-root').nth(0), page.locator('.oe-root').nth(1)];
  await expect(first.locator('.oe-content strong')).toHaveText('textarea');
  await expect(second.locator('.oe-toolbar .oe-row button:visible')).toHaveCount(4);
  await expect(second.locator('.oe-content p')).toHaveAttribute('data-placeholder', 'Write a comment');
  await second.locator('.oe-content').click();
  await second.getByRole('button', { name: 'Bold' }).click();
  await page.keyboard.type('hello');
  await expect(second.locator('.oe-content strong')).toHaveText('hello');
  await expect(first.locator('.oe-content')).not.toContainText('hello');
  expect(await page.locator('style[data-neo-editor]').count()).toBe(1);
});

test('textarea를 대신해 폼으로 전송되고, 없애면 원래대로 돌아온다', async ({ page }) => {
  await expect(page.locator('#body')).toBeHidden();
  await page.locator('.oe-content').first().click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' ok');
  await page.getByRole('button', { name: '전송할 내용 보기' }).click();
  await expect(page.locator('#output')).toHaveText('<p>폼 안의 <strong>textarea</strong>를 편집기로 바꿉니다. ok</p>');
  await page.evaluate(() => (window as any).editor.destroy());
  await expect(page.locator('#body')).toBeVisible();
  await expect(page.locator('#body')).toHaveValue(/ ok<\/p>$/);
  await expect(page.locator('.oe-root')).toHaveCount(1);
});

test('읽기 전용에서는 편집할 수 없고, 풀면 열 너비도 조절된다', async ({ page }) => {
  const result = await page.evaluate(() => {
    const host = document.body.appendChild(document.createElement('div'));
    host.id = 'ro';
    (window as any).ro = (window as any).NeoEditor.create(host, {
      readOnly: true,
      content: '<table><tbody><tr><td colwidth="200"><p>a</p></td><td colwidth="200"><p>b</p></td></tr></tbody></table>',
    });
    return (window as any).ro.getHTML();
  });
  expect(result).toContain('colwidth="200"');
  const ro = page.locator('#ro');
  await expect(ro.locator('.oe-toolbar')).toBeHidden();
  await ro.locator('td').first().click();
  await page.keyboard.type('x');
  await expect(ro.locator('td').first()).toHaveText('a');
  await page.evaluate(() => (window as any).ro.setReadOnly(false));
  await expect(ro.locator('.oe-toolbar')).toBeVisible();
  await ro.locator('td').first().scrollIntoViewIfNeeded();
  const box = (await ro.locator('td').first().boundingBox())!;
  const [x, y] = [box.x + box.width - 1, box.y + box.height / 2];
  await page.mouse.move(x - 10, y);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y, { steps: 5 });
  await page.mouse.up();
  expect(await page.evaluate(() => (window as any).ro.getHTML())).toMatch(/colwidth="2[56]\d"/);
});

test('호스트 페이지의 거친 CSS에도 모양을 유지한다', async ({ page }) => {
  const size = () => page.locator('.oe-root').first().getByRole('button', { name: '굵게' }).boundingBox();
  const before = (await size())!;
  await page.addStyleTag({
    content:
      'button,select,textarea{width:100%;margin:20px;text-transform:uppercase;padding:30px;height:80px} p{margin:40px;} table{width:100%} div{letter-spacing:0} label{display:block;margin:20px}',
  });
  const after = (await size())!;
  expect(after.width).toBeCloseTo(before.width, 0);
  expect(after.height).toBeCloseTo(before.height, 0);
  await expect(page.locator('.oe-content p').first()).toHaveCSS('margin-top', '0px');
});

test('잘못된 툴바 이름은 바로 알려준다', async ({ page }) => {
  const message = await page.evaluate(() => {
    try {
      (window as any).NeoEditor.create(document.body.appendChild(document.createElement('div')), { toolbar: ['bolt'] });
    } catch (error) {
      return (error as Error).message;
    }
  });
  expect(message).toContain('bolt');
});
