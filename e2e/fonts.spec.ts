import { expect, test, type Page } from '@playwright/test';

const fonts = (page: Page) => page.locator('.oe-toolbar').getByLabel('글꼴', { exact: true });
const shown = (page: Page) => fonts(page).evaluate((el: HTMLSelectElement) => el.selectedOptions[0].text);
const labels = (page: Page) => fonts(page).evaluate((el: HTMLSelectElement) => [...el.options].map((o) => o.text));
const setHTML = (page: Page, html: string) => page.evaluate((value) => (window as any).editor.setHTML(value), html);
const getHTML = (page: Page): Promise<string> => page.evaluate(() => (window as any).editor.getHTML());
const LOAD = '내 PC 글꼴 불러오기…';

/** 권한과 설치된 글꼴을 정해 둔다. families가 null이면 사용자가 거절한 것이다. */
const mock = (page: Page, families: string[] | null) =>
  page.addInitScript((list) => {
    (window as any).queryLocalFonts = async () => {
      if (!list) throw new DOMException('denied', 'NotAllowedError');
      return list.map((family) => ({ family }));
    };
  }, families);

test('PC 글꼴을 불러와 쓰고, 너비는 그대로다', async ({ page }) => {
  await mock(page, ['Zeta Sans', 'Zeta Sans', '@Zeta Sans', "Bad'; color: red", 'Arial', '맑은 고딕', '아주 길어서 툴바를 밀어낼 수도 있는 글꼴 이름 Extra Bold']);
  await page.goto('/');
  await setHTML(page, '<p>가나다</p>');
  await page.locator('.oe-content p').selectText();
  const width = (await fonts(page).boundingBox())!.width;
  await fonts(page).selectOption({ label: LOAD });
  await expect(page.locator('.oe-notice')).toContainText('다른 글꼴로 보입니다');
  expect(await shown(page)).toBe('기본 글꼴');
  await page.locator('.oe-notice').getByRole('button', { name: '불러오기' }).click();
  await expect(page.locator('.oe-notice')).toContainText('글꼴 2개를');
  const list = await labels(page);
  expect(list).not.toContain(LOAD);
  expect(list.filter((name) => name === 'Arial' || name === '맑은 고딕')).toHaveLength(2);
  expect(list.filter((name) => /Zeta|Bad/.test(name))).toEqual(['Zeta Sans']);
  expect((await fonts(page).boundingBox())!.width).toBe(width);
  await fonts(page).selectOption({ label: 'Zeta Sans' });
  expect(await getHTML(page)).toMatch(/font-family: ?(&quot;|')?Zeta Sans/);
  expect(await shown(page)).toBe('Zeta Sans');
});

test('권한을 거절하면 알려주고 다시 시도할 수 있다', async ({ page }) => {
  await mock(page, null);
  await page.goto('/');
  await fonts(page).selectOption({ label: LOAD });
  await page.locator('.oe-notice').getByRole('button', { name: '불러오기' }).click();
  await expect(page.locator('.oe-notice')).toContainText('불러오지 못했습니다');
  expect(await labels(page)).toContain(LOAD);
});

test('전에 허용한 사이트에서는 실제 설치된 글꼴이 바로 채워진다', async ({ page, context }) => {
  await context.grantPermissions(['local-fonts']);
  await page.goto('/');
  await expect.poll(async () => (await labels(page)).length).toBeGreaterThan(20);
  expect(await labels(page)).not.toContain(LOAD);
  await expect(page.locator('.oe-notice')).toBeHidden();
});

test('목록에 없는 글꼴은 이름을 보여주고, 커서를 옮기면 사라진다', async ({ page }) => {
  await page.goto('/');
  await setHTML(page, `<p><span style="font-family: 'Nanum Pen', cursive">하나</span></p><p>둘</p><p><span style="font-family: 굴림">셋</span></p>`);
  const p = page.locator('.oe-content p');
  await p.nth(0).click();
  await expect.poll(() => shown(page)).toBe('Nanum Pen');
  await p.nth(1).click();
  await expect.poll(() => shown(page)).toBe('기본 글꼴');
  expect(await labels(page)).not.toContain('Nanum Pen');
  await p.nth(2).click();
  await expect.poll(() => shown(page)).toBe('굴림');
});

test('fonts 옵션으로 목록을 바꾸고 PC 글꼴을 끈다', async ({ page }) => {
  await page.goto('/');
  const list = await page.evaluate(() => {
    const host = document.body.appendChild(document.createElement('div'));
    const Editor = (window as any).editor.constructor;
    Editor.create(host, { fonts: ['Pretendard', { label: '나눔고딕', family: "'Nanum Gothic', sans-serif" }], localFonts: false });
    return [...host.querySelector<HTMLSelectElement>('.oe-font')!.options].map((o) => [o.text, o.value]);
  });
  expect(list).toEqual([
    ['기본 글꼴', ''],
    ['Pretendard', "'Pretendard', 'Malgun Gothic', sans-serif"],
    ['나눔고딕', "'Nanum Gothic', sans-serif"],
  ]);
});
