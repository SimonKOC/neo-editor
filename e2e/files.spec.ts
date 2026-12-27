import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

for (const how of ['drop', 'paste']) {
  test(`지원하지 않는 파일은 브라우저가 열지 않게 막고 알린다 (${how})`, async ({ page }) => {
    const prevented = await page.evaluate((how) => {
      // 파일을 올릴 곳이 없는 편집기
      const w = window as any;
      const Editor = w.editor.constructor;
      w.editor.destroy();
      w.editor = Editor.create('#editor');
      const body = document.querySelector('.oe-content')!;
      const data = new DataTransfer();
      data.items.add(new File(['x'], 'a.pdf', { type: 'application/pdf' }));
      const { left, top } = body.getBoundingClientRect();
      const init = { bubbles: true, cancelable: true };
      const event =
        how === 'drop'
          ? new DragEvent('drop', { ...init, dataTransfer: data, clientX: left + 20, clientY: top + 20 })
          : new ClipboardEvent('paste', { ...init, clipboardData: data });
      body.dispatchEvent(event);
      return event.defaultPrevented;
    }, how);
    expect(prevented).toBe(true);
    await expect(page.locator('.oe-notice')).toContainText('지원하지 않는 이미지 형식입니다: application/pdf');
    expect(await page.evaluate(() => (window as any).editor.isUploading())).toBe(false);
  });
}

test('이름이 같은 textarea가 여럿이어도 폼에 모두 들어간다', async ({ page }) => {
  const values = await page.evaluate(() => {
    const Editor = (window as any).editor.constructor;
    const form = document.createElement('form');
    form.innerHTML =
      '<input name="c[]" value="앞"><textarea name="c[]">1</textarea><textarea name="c[]" disabled>x</textarea><input type="checkbox" name="c[]"><textarea name="c[]">2</textarea><textarea name="d">3</textarea>';
    document.body.append(form);
    form.querySelectorAll('textarea').forEach((field) => Editor.create(field));
    const data = new FormData(form);
    return [data.getAll('c[]'), data.getAll('d')];
  });
  expect(values).toEqual([['앞', '<p>1</p>', '<p>2</p>'], ['<p>3</p>']]);
});

test('너무 큰 이미지를 올리면 이유를 알 수 있다', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const body = new FormData();
    body.append('file', new File([new Uint8Array(30 * 1024 * 1024)], 'a.png', { type: 'image/png' }));
    const response = await fetch('/api/images', { method: 'POST', body });
    return [response.status, (await response.json()).message];
  });
  expect(result).toEqual([413, '10MB까지 올릴 수 있습니다']);
});
