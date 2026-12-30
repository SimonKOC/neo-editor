import { expect, test } from '@playwright/test';

const TABLE = '<table><tbody><tr><td><p>가</p><img src="/ocr.png" width="80" height="40"></td><td><p>나</p></td></tr></tbody></table><p>끝</p>';

test('표 안의 이미지를 복사하면 Word가 찾을 수 있는 주소가 되고, 다시 붙여넣으면 원래 주소로 돌아온다', async ({ page, baseURL }) => {
  await page.goto('/');
  const result = await page.evaluate((html) => {
    const { editor } = window as any;
    const content = document.querySelector('.oe-content')!;
    const send = (type: string, data: DataTransfer) =>
      content.dispatchEvent(new ClipboardEvent(type, { clipboardData: data, bubbles: true, cancelable: true }));
    editor.setHTML(html);
    const before = editor.getHTML();
    editor.core.engine.commands.selectAll();
    const data = new DataTransfer();
    send('copy', data);
    const copied = data.getData('text/html');
    const kept = editor.getHTML() === before;
    editor.setHTML('');
    send('paste', data);
    const pasted = editor.getHTML();
    // 다른 사이트에서 복사한 것
    const other = new DataTransfer();
    other.setData('text/html', '<p>글</p><img src="https://other.example/a.png" data-oe-src="/a.png">');
    editor.setHTML('');
    send('paste', other);
    return { copied, kept, pasted, foreign: editor.getHTML() };
  }, TABLE);
  expect(result.copied).toContain(`src="${baseURL}/ocr.png"`);
  expect(result.kept).toBe(true);
  expect(result.pasted).toContain('src="/ocr.png"');
  expect(result.pasted).not.toContain('data-oe-src');
  expect(result.foreign).toContain('src="https://other.example/a.png"');
});
