import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openDemo } from './demo';
import { openSample } from './sample';

const shot = async (page: Page, name: string) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
const paint = (page: Page, design: string, theme: string, color: string) =>
  page.evaluate(([design, theme, color]) => {
    const { editor } = window as any;
    editor.setDesign(design);
    editor.setTheme(theme);
    editor.setColors({ toolbar: color, footer: color, accent: color });
  }, [design, theme, color]);

for (const [name, color] of [['진한 초록', '#0f766e'], ['노랑', '#ffd43b'], ['중간 회색', '#777777'], ['검정', '#000000'], ['흰색', '#ffffff']]) {
  test(`툴바가 ${name}이어도 모든 디자인에서 읽을 수 있고 자리와 글이 그대로다`, async ({ page }) => {
    await openDemo(page);
    await openSample(page);
    await page.locator('.oe-content td').nth(3).click();
    const state = () =>
      page.evaluate(() => [
        (window as any).editor.getHTML(),
        ...[...document.querySelectorAll('.oe-toolbar .oe-row > .oe-group > *, .oe-area, .oe-footer, .oe-root')].map((el) => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return [x, y, width, height].map(Math.round).join();
        }),
      ]);
    const before = await state();
    const designs: string[] = await page.evaluate(() => (window as any).editor.constructor.designs);
    for (const [i, design] of designs.entries()) {
      const theme = i % 2 ? 'dark' : 'light';
      await paint(page, design, theme, color);
      expect(await state()).toEqual(before);
      await shot(page, `color-${color.slice(1)}-${design}`);
      const { violations } = await new AxeBuilder({ page }).include('.oe-toolbar').include('.oe-footer').withRules(['color-contrast']).analyze();
      expect(await page.evaluate(() => {
        const bar = document.querySelector<HTMLElement>('.oe-toolbar')!;
        const field = bar.querySelector('.oe-table-tools > .oe-group > :not(.oe-picker) > .oe-number')!;
        return getComputedStyle(field, '::placeholder').color === bar.style.getPropertyValue('--oe-t-muted').replace(/ /g, ', ');
      })).toBe(true);
      expect(violations.flatMap((v) => v.nodes.map((n) => `${n.target}: ${n.any[0]?.message}`)), `${design} ${theme}`).toEqual([]);
    }
  });
}

test('색 이름, var(), 태그로 정하고 코드가 우선한다. 모서리도 바뀐다', async ({ page }) => {
  await openDemo(page);
  await page.addStyleTag({ content: ':root { --brand: teal; }' });
  const result = await page.evaluate(() => {
    const { constructor } = (window as any).editor;
    const make = (data: Record<string, string>, options = {}) => {
      const el = document.body.appendChild(document.createElement('div'));
      Object.assign(el.dataset, data);
      const editor = constructor.create(el, options);
      const root = el.querySelector('.oe-root')!;
      return { editor, look: () => [getComputedStyle(root.querySelector('.oe-toolbar')!).backgroundColor, getComputedStyle(root).borderRadius] };
    };
    const plain = make({}).look();
    const tag = make({ toolbarColor: 'var(--brand)', radius: '6' });
    const code = make({ toolbarColor: 'red', radius: '6' }, { colors: { toolbar: 'navy' }, radius: 0 }).look();
    const wrong = make({ toolbarColor: 'var(--none)', radius: '둥글게' }).look();
    const before = tag.look();
    tag.editor.setColors();
    tag.editor.setRadius(null);
    return { plain, tag: before, code, wrong, after: tag.look() };
  });
  expect(result.tag).toEqual(['rgb(0, 128, 128)', '6px']);
  expect(result.code).toEqual(['rgb(0, 0, 128)', '0px']);
  expect(result.wrong).toEqual(result.plain);
  expect(result.after).toEqual(result.plain);
});

test('툴바에서 연 창은 디자인의 색을 지키고, 밝은 강조색에서도 적용 버튼을 읽을 수 있다', async ({ page }) => {
  await openDemo(page);
  await page.evaluate(() => (window as any).editor.setColors({ toolbar: '#0f4c47', accent: '#ffd43b' }));
  await page.locator('.oe-toolbar').getByRole('button', { name: '글자색', exact: true }).click();
  const panel = page.locator('.oe-toolbar .oe-panel:not([hidden])');
  await expect(panel).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(panel.locator('.oe-primary')).toHaveCSS('color', 'rgb(27, 31, 39)');
  await shot(page, 'color-panel');
  const { violations } = await new AxeBuilder({ page }).include('.oe-toolbar .oe-panel:not([hidden])').analyze();
  expect(violations).toEqual([]);
});

test('데모에서 색과 모서리를 바꾸고 되돌린다', async ({ page }) => {
  await openDemo(page);
  const bar = page.locator('.oe-toolbar');
  const before = await bar.evaluate((el) => getComputedStyle(el).backgroundColor);
  await page.getByLabel('툴바', { exact: true }).fill('#0f766e');
  await page.getByLabel('모서리').fill('0');
  await expect(bar).toHaveCSS('background-color', 'rgb(15, 118, 110)');
  await expect(page.locator('.oe-root')).toHaveCSS('border-radius', '0px');
  await page.getByRole('button', { name: '색 되돌리기' }).click();
  await expect(bar).toHaveCSS('background-color', before);
});
