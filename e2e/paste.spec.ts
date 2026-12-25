import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const read = (name: string, encoding: BufferEncoding = 'utf8') => readFileSync(`packages/paste/test/fixtures/${name}`, encoding);

for (const [name, texts, cells] of [
  ['word', ['제목 하나', '안쪽 항목', '병합'], 7],
  ['excel', ['분기 실적', '1,234,567'], 7],
  ['hwp', ['굵은 글자', '셀 3'], 4],
] as const) {
  test(`${name}에서 복사한 내용을 붙여넣고 저장해도 유지된다`, async ({ page }) => {
    await page.goto('/');
    await page.locator('.oe-content').click();
    await page.evaluate(([html, rtf]) => {
      const data = new DataTransfer();
      data.setData('text/html', html);
      data.setData('text/rtf', rtf);
      data.items.add(new File(['x'], 'image.png', { type: 'image/png' })); // Office는 전체를 그림으로도 넣는다
      document.querySelector('.oe-content')!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    }, [read(`${name}.html`), name === 'word' ? read('word.rtf', 'latin1') : ''] as const);
    for (const text of texts) await expect(page.locator('.oe-content')).toContainText(text);
    await expect(page.locator('.oe-content td')).toHaveCount(cells);
    await expect(page.locator('.oe-content img')).toHaveCount(name === 'word' ? 1 : 0);
    // 있기만 한 것이 아니라 실제로 그려지는지 확인한다.
    await expect.poll(() => page.locator('.oe-content img').evaluateAll((imgs) => imgs.every((i) => (i as HTMLImageElement).naturalWidth > 0))).toBe(true);
    const { saved, removed, again } = await page.evaluate(() => {
      const { editor } = window as any;
      const saved = editor.getHTML();
      const { removed } = editor.setHTML(saved);
      return { saved, removed, again: editor.getHTML() };
    });
    expect(removed).toEqual([]);
    expect(again).toBe(saved);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/paste-${name}.png` });
  });
}
