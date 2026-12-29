import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openDemo } from './demo';
import { openSample } from './sample';

const root = (page: Page) => page.locator('.oe-root');
const shot = async (page: Page, name: string) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));

for (const design of ['classic', 'minimal', 'raised', 'simple', 'soft', 'navy', 'aurora', 'paper', 'bold']) {
  for (const theme of ['light', 'dark']) {
    test(`${design} ${theme}: 읽을 수 있고, 크기와 배치와 저장하는 글은 그대로다`, async ({ page }) => {
      await openDemo(page);
      await openSample(page);
      await page.locator('.oe-content td').nth(3).click();
      const state = () =>
        page.evaluate(() => ({
          html: (window as any).editor.getHTML(),
          places: [...document.querySelectorAll<HTMLElement>('.oe-toolbar .oe-row > .oe-group > *, .oe-area, .oe-footer, .oe-root')].map((el) => {
            const { x, y, width, height } = el.getBoundingClientRect();
            return [x, y, width, height].map(Math.round).join();
          }),
        }));
      const before = await state();
      await page.evaluate(([d, t]) => { (window as any).editor.setDesign(d); (window as any).editor.setTheme(t); }, [design, theme]);
      expect(await state()).toEqual(before);
      await shot(page, `design-${design}-${theme}`);
      const check = async (area: string, name: string) => {
        const { violations } = await new AxeBuilder({ page }).include(area).analyze();
        expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' / ')}`), name).toEqual([]);
      };
      await check('.oe-toolbar', '툴바');
      await check('.oe-footer', '아래 막대');
      for (const name of ['글자색', '링크', '테두리', '템플릿', '레이아웃', '댓글', '표 넣기']) {
        await page.locator('.oe-toolbar').getByRole('button', { name, exact: true }).click();
        await check('.oe-toolbar .oe-panel:not([hidden])', name);
        await shot(page, `design-${design}-${theme}-${name}`);
        await page.keyboard.press('Escape');
      }
    });
  }
}

test('너비 1000에서 툴바가 기본 도구 2줄, 표 도구 1줄이다', async ({ page }) => {
  await openDemo(page);
  const lines = await page.evaluate(() => {
    const { editor } = window as any;
    return editor.constructor.designs.map((design: string) => {
      editor.setDesign(design);
      const rows = [...document.querySelectorAll('.oe-toolbar > .oe-row')].map((row) => new Set([...row.querySelectorAll<HTMLElement>(':scope > .oe-group')].map((group) => group.offsetTop)).size);
      return `${editor.getWidth()}: ${rows.join('+')}`;
    });
  });
  expect(new Set(lines)).toEqual(new Set(['1000: 2+1']));
});

test('옵션과 태그로 정하고, 코드의 옵션이 우선한다', async ({ page }) => {
  await openDemo(page);
  const classes = await page.evaluate(() => {
    const { constructor } = (window as any).editor;
    const make = (tag: string | null, options = {}) => {
      const el = document.body.appendChild(document.createElement('div'));
      if (tag) el.dataset.design = tag;
      constructor.create(el, options);
      return [...el.querySelector('.oe-root')!.classList].filter((name) => constructor.designs.includes(name.slice(3))).join();
    };
    return [make(null), make('classic'), make('classic', { design: 'minimal' }), make('classic', { design: 'modern' }), make('없는 이름')];
  });
  expect(classes).toEqual(['', 'oe-classic', 'oe-minimal', '', '']);
});

test('simple은 켜진 도구만 강조색으로 보여준다', async ({ page }) => {
  await openDemo(page);
  await page.evaluate(() => { const { editor } = window as any; editor.setHTML('<p><strong>가</strong></p>'); editor.setDesign('simple'); });
  await page.locator('.oe-content p').click();
  const colors = () => page.locator('.oe-toolbar .oe-i-accent:not(.oe-panel *)').evaluateAll((all) => [...new Set(all.filter((el) => !el.closest('[aria-pressed="true"], .oe-custom-icon')).map((el) => getComputedStyle(el).stroke))]);
  await expect.poll(colors).toEqual(['rgb(74, 81, 93)']);
  await expect(page.locator('.oe-toolbar [aria-pressed="true"] .oe-icon').first()).toHaveCSS('stroke', 'rgb(43, 91, 215)');
});

test('강조색은 어느 디자인에서나 바뀐다', async ({ page }) => {
  await openDemo(page);
  await page.addStyleTag({ content: ':root { --oe-accent: rgb(15, 118, 110); }' });
  for (const [label, name] of [['클래식', 'classic'], ['미니멀', 'minimal'], ['입체', 'raised'], ['소프트', 'soft'], ['오로라', 'aurora'], ['페이퍼', 'paper'], ['볼드', 'bold'], ['모던', '']]) {
    await page.getByLabel('디자인').selectOption(label);
    if (name) await expect(root(page)).toHaveClass(new RegExp(`oe-${name}`));
    else await expect(root(page)).not.toHaveClass(/oe-(classic|minimal|raised|simple|soft|aurora|paper|bold)/);
    await expect(page.locator('.oe-toolbar .oe-i-accent').first()).toHaveCSS('stroke', 'rgb(15, 118, 110)');
  }
});
