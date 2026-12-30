import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openDemo } from './demo';

const bar = (page: Page) => page.locator('.oe-toolbar');
const panel = (page: Page) => page.locator('.oe-versions');
const open = (page: Page) => bar(page).getByRole('button', { name: '이전 버전', exact: true }).click();
const html = (page: Page): Promise<string> => page.evaluate(() => (window as any).editor.getHTML());
const write = (page: Page, value: string) => page.evaluate((v) => (window as any).editor.setHTML(v), value);
const save = (page: Page, name?: string): Promise<boolean> => page.evaluate((n) => (window as any).editor.saveVersion(n), name);
const OLD = '<h2>워크숍 안내</h2><p>참석 여부는 20일까지 알려 주세요.</p><p>장소는 연수원입니다.</p>';
const NEW = '<h2>워크숍 안내</h2><p>참석 여부는 25일까지 알려 주세요.</p><p>준비물은 편한 옷입니다.</p>';

test.beforeEach(({ page }) => openDemo(page));

test('남긴 버전을 지금 글과 비교하고 복원하며, 실행 취소로 되돌린다', async ({ page }) => {
  await write(page, OLD);
  expect(await save(page, '초안')).toBe(true);
  expect(await save(page)).toBe(false);
  await write(page, NEW);
  await open(page);
  const shown = page.frameLocator('.oe-versions iframe');
  await expect(shown.locator('del')).toHaveText('20일까지');
  await expect(shown.locator('ins')).toHaveText('25일까지');
  await expect(shown.locator('p[data-diff=delete]')).toHaveText('장소는 연수원입니다.');
  await expect(shown.locator('p[data-diff=insert]')).toHaveText('준비물은 편한 옷입니다.');
  await expect(panel(page)).toContainText('바뀐 곳 3개');
  await expect(panel(page).locator('.oe-version')).toContainText(['초안']);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/versions.png` });
  const { violations } = await new AxeBuilder({ page }).include('.oe-versions').exclude('iframe').analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' / ')}`)).toEqual([]);

  await panel(page).getByLabel('지금 글과 비교').uncheck();
  await expect(shown.locator('[data-diff]')).toHaveCount(0);
  await expect(shown.locator('body')).toContainText('장소는 연수원입니다.');
  await panel(page).getByRole('button', { name: '이 버전으로 복원' }).click();
  await expect(panel(page)).toBeHidden();
  await expect.poll(() => html(page)).toBe(OLD);
  await expect(page.locator('.oe-area .oe-content')).toBeFocused();
  await page.keyboard.press('Control+z');
  expect(await html(page)).toBe(NEW);
  // 복원하기 전의 글도 버전으로 남는다.
  await open(page);
  await expect(panel(page).locator('.oe-version')).toHaveCount(2);
  await expect(panel(page)).toContainText('지금 글과 같습니다.');
  await expect(panel(page).getByRole('button', { name: '이 버전으로 복원' })).toBeDisabled();
});

test('창에서 이름을 붙여 남기고, 새로고침해도 남아 있다', async ({ page }) => {
  await write(page, '');
  await open(page);
  await expect(panel(page)).toContainText('남긴 버전이 없습니다.');
  await expect(panel(page).getByRole('button', { name: '지금 글 남기기' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await write(page, OLD);
  await open(page);
  await panel(page).getByLabel('버전 이름 (선택)').fill('팀장 검토본');
  await page.keyboard.press('Enter');
  await expect(panel(page).locator('.oe-version')).toContainText(['팀장 검토본']);
  await page.reload();
  await open(page);
  await expect(panel(page).locator('.oe-version')).toContainText(['팀장 검토본']);
  await expect(page.frameLocator('.oe-versions iframe').locator('body')).toContainText('장소는 연수원입니다.');
});

test('정한 개수를 넘으면 오래된 것부터 지우고, 문서끼리 섞이지 않는다', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const NeoEditor = (window as any).editor.constructor;
    const make = (key: string) => NeoEditor.create(document.body.appendChild(document.createElement('div')), { versions: { key, max: 3 } });
    const [a, b] = [make('a'), make('b')];
    for (let i = 0; i < 5; i++) {
      a.setHTML(`<p>${i}</p>`);
      await a.saveVersion();
    }
    b.setHTML('<p>다른 글</p>');
    await b.saveVersion();
    const list = async (editor: any) => {
      const all = await editor.versions.list();
      return Promise.all(all.map(({ id }: any) => editor.versions.read(id)));
    };
    return [await list(a), await list(b)];
  });
  expect(result[0].sort()).toEqual(['<p>2</p>', '<p>3</p>', '<p>4</p>']);
  expect(result[1]).toEqual(['<p>다른 글</p>']);
});

test('옵션이 없으면 버튼이 없고, 저장소가 실패하면 이유를 알린다', async ({ page }) => {
  await page.evaluate(() => {
    const NeoEditor = (window as any).editor.constructor;
    (window as any).editor.destroy();
    NeoEditor.create('#editor', {});
    const fail = () => Promise.reject(new Error('연결 끊김'));
    NeoEditor.create(document.body.appendChild(document.createElement('div')), { content: '<p>글</p>', versions: { list: fail, read: fail, add: fail } });
  });
  await expect(page.getByRole('button', { name: '이전 버전', exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: '이전 버전', exact: true }).click();
  await expect(panel(page).getByRole('alert')).toContainText('연결 끊김');
});

test.describe('휴대폰', () => {
  test.use({ viewport: { width: 380, height: 760 }, hasTouch: true, isMobile: true });
  test('창이 화면 안에 들어온다', async ({ page }) => {
    await page.goto('/');
    await write(page, OLD);
    await save(page);
    await write(page, NEW);
    await bar(page).getByRole('button', { name: '이전 버전', exact: true }).tap();
    await expect(page.frameLocator('.oe-versions iframe').locator('ins')).toHaveText('25일까지');
    const { x, y, width, height } = (await panel(page).boundingBox())!;
    expect([x >= 0, y >= 0, x + width <= 380, y + height <= 760]).toEqual([true, true, true, true]);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/versions-mobile.png` });
  });
});
