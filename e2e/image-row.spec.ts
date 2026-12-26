import { expect, test, type Page } from '@playwright/test';

const tool = (page: Page, name: string) => page.locator('.oe-toolbar').getByRole('button', { name, exact: true });
const beside = (page: Page) => tool(page, '이미지 나란히 넣기');
const images = (page: Page) => page.locator('.oe-content img');
const getHTML = (page: Page): Promise<string> => page.evaluate(() => (window as any).editor.getHTML());
const setHTML = (page: Page, html: string) => page.evaluate((value) => (window as any).editor.setHTML(value), html);
const shot = async (page: Page, name: string) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));

/** 지정한 크기의 PNG */
async function png(page: Page, name: string, width: number, height: number, color = '#4a90d9') {
  const url = await page.evaluate(([w, h, fill]) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const context = canvas.getContext('2d')!;
    context.fillStyle = fill;
    context.fillRect(0, 0, w, h);
    return canvas.toDataURL('image/png');
  }, [width, height, color] as const);
  return { url, file: { name, mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1], 'base64') } };
}
type Picture = Awaited<ReturnType<typeof png>>;
async function choose(page: Page, ...pictures: Picture[]) {
  const chooser = page.waitForEvent('filechooser');
  await beside(page).click();
  await (await chooser).setFiles(pictures.map(({ file }) => file));
}
const boxes = (page: Page) =>
  images(page).evaluateAll((all) =>
    all.map((el) => {
      const { left, right, top, width, height } = el.getBoundingClientRect();
      return { left, right, top, width, height, natural: (el as HTMLImageElement).naturalWidth / (el as HTMLImageElement).naturalHeight };
    }),
  );
/** 왼쪽부터 나란하고, 높이가 같고, 찌그러지지 않고, 본문을 넘지 않는다. */
async function expectRow(page: Page, count: number) {
  await expect(images(page)).toHaveCount(count);
  await expect.poll(() => images(page).evaluateAll((all) => all.every((el) => (el as HTMLImageElement).complete))).toBe(true);
  const all = await boxes(page);
  const right = await page.locator('.oe-content').evaluate((el) => el.getBoundingClientRect().right - parseFloat(getComputedStyle(el).paddingRight));
  all.forEach((box, i) => {
    expect(Math.abs(box.top - all[0].top)).toBeLessThan(1);
    expect(Math.abs(box.height - all[0].height)).toBeLessThan(3);
    expect(Math.abs(box.width / box.height / box.natural - 1)).toBeLessThan(0.03);
    if (i) expect(box.left).toBeGreaterThanOrEqual(all[i - 1].right);
  });
  expect(all.at(-1)!.right).toBeLessThanOrEqual(right);
}

test.beforeEach(({ page }) => page.goto('/'));

test('선택한 이미지 옆에 넣고, 이어서 넣고, 한 번에 되돌린다', async ({ page }) => {
  const [a, b, c] = [await png(page, 'a.png', 900, 600), await png(page, 'b.png', 600, 800, '#d98a4a'), await png(page, 'c.png', 800, 600, '#5ab56f')];
  const before = `<p>앞</p><img src="${a.url}" alt="a" width="900" height="600"><p data-caption="center" style="font-size: 13px; color: #5f6670; text-align: center">설명</p><p>뒤</p>`;
  await setHTML(page, before);
  const saved = await getHTML(page);
  await expect(beside(page)).toBeDisabled();
  await images(page).first().click();
  await expect(beside(page)).toBeEnabled();
  await choose(page, b);
  await expectRow(page, 2);
  await expect(page.locator('.oe-content td').first().locator('p[data-caption]')).toHaveText('설명');
  await expect(page.locator('.oe-content td').first()).toHaveCSS('border-top-style', 'none');
  await shot(page, 'image-row-2');

  // 방금 넣은 이미지가 선택되어 있어 바로 이어서 넣는다.
  await choose(page, c);
  await expectRow(page, 3);
  await expect(page.locator('.oe-content table')).toHaveCount(1);
  expect(await images(page).evaluateAll((all) => all.map((el) => (el as HTMLImageElement).alt))).toEqual(['a', 'b', 'c']);
  await shot(page, 'image-row-3');

  const html = await getHTML(page);
  await setHTML(page, html);
  expect(await getHTML(page)).toBe(html);
  await expectRow(page, 3);

  await setHTML(page, before);
  await images(page).first().click();
  await choose(page, b, c);
  await expectRow(page, 3);
  await page.keyboard.press('Control+z');
  await expect(images(page)).toHaveCount(1);
  expect(await getHTML(page)).toBe(saved);
});

test('목록과 표 안에서도 그 자리의 너비에 맞춘다', async ({ page }) => {
  const [a, b] = [await png(page, 'a.png', 400, 300), await png(page, 'b.png', 400, 300)];
  const img = `<img src="${a.url}" alt="a" width="400" height="300">`;
  for (const html of [`<ul><li><p>가</p>${img}</li></ul>`, `<table><tbody><tr><td colwidth="300">${img}<p>글</p></td><td colwidth="300"><p>옆</p></td></tr></tbody></table><p>끝</p>`]) {
    await setHTML(page, html);
    await images(page).first().click();
    await choose(page, b);
    await expectRow(page, 2);
    const inside = await images(page).last().evaluate((el) => {
      const outer = el.closest('table')!.parentElement!.closest('td, li')!.getBoundingClientRect();
      return el.getBoundingClientRect().right <= outer.right;
    });
    expect(inside).toBe(true);
  }
});

test('칸 안에서 키우거나 열을 좁혀도 비율을 지키고, 크기 조절을 되돌리면 화면도 돌아온다', async ({ page }) => {
  const [a, b] = [await png(page, 'a.png', 600, 300), await png(page, 'b.png', 600, 300)];
  await setHTML(page, `<img src="${a.url}" alt="a" width="600" height="300"><p>뒤</p>`);
  await images(page).first().click();
  await choose(page, b);
  await expectRow(page, 2);
  const [first] = await boxes(page);
  const drag = async (dx: number) => {
    await images(page).first().hover();
    const handle = (await page.locator('[data-resize-handle="bottom-right"]').first().boundingBox())!;
    await page.mouse.move(handle.x + 5, handle.y + 5);
    await page.mouse.down();
    await page.mouse.move(handle.x + 5 + dx, handle.y + 5 + dx / 2, { steps: 5 });
    await page.mouse.up();
  };
  const ratio = async () => {
    const [, w, h] = /width="(\d+)" height="(\d+)"/.exec(await getHTML(page))!.map(Number);
    return w / h;
  };
  await page.waitForTimeout(600); // 0.5초 안에 이어진 편집은 실행 취소가 하나로 묶인다
  await drag(-100);
  await expect.poll(async () => (await boxes(page))[0].width).toBeLessThan(first.width - 80);
  expect(Math.abs((await ratio()) - 2)).toBeLessThan(0.05);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => Math.abs((await boxes(page))[0].width - first.width)).toBeLessThan(2);
  await drag(150);
  expect(Math.abs((await ratio()) - 2)).toBeLessThan(0.05);
  await expectRow(page, 2);
});

test('메일에서도 테두리 없는 표로 나란하고, 열을 지우면 이미지가 빠진다', async ({ page }) => {
  const [a, b] = [await png(page, 'a.png', 400, 300), await png(page, 'b.png', 400, 300)];
  await setHTML(page, `<img src="${a.url}" alt="a" width="400" height="300"><p>뒤</p>`);
  await images(page).first().click();
  await choose(page, b);
  await expectRow(page, 2);
  const mail: string = await page.evaluate(async () => (await (window as any).editor.exportEmail()).html);
  const cells = await page.evaluate((html) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return [...doc.querySelectorAll('td')]
      .filter((td) => td.querySelector('img') && !td.querySelector('td'))
      .map((td) => ({ border: td.style.borderTopStyle, fits: Number(td.querySelector('img')!.getAttribute('width')) <= Number(td.getAttribute('width')) - 16 }));
  }, mail);
  expect(cells).toEqual([{ border: 'none', fits: true }, { border: 'none', fits: true }]);
  await images(page).last().click();
  await tool(page, '열 삭제').click();
  await expect(images(page)).toHaveCount(1);
  await expect(images(page)).toHaveAttribute('alt', 'a');
});

test('추적 중에 넣은 것을 취소하면 처음으로, 적용하면 나란히 남는다', async ({ page }) => {
  const [a, b] = [await png(page, 'a.png', 400, 300), await png(page, 'b.png', 400, 300)];
  await setHTML(page, `<p>앞</p><img src="${a.url}" alt="a" width="400" height="300"><p>뒤</p>`);
  const saved = await getHTML(page);
  await page.evaluate(() => (window as any).editor.core.setTracking(true));
  await images(page).first().click();
  await choose(page, b);
  await expect(images(page)).toHaveCount(3); // 지운 원본, 옮긴 원본, 새 이미지
  const result = (changes: string) => page.evaluate((value) => (window as any).editor.getHTML({ changes: value }), changes);
  expect(await result('reject')).toBe(saved);
  const accepted = await result('accept');
  expect(accepted.match(/<img/g)).toHaveLength(2);
  expect(accepted.match(/<td/g)).toHaveLength(2);
});

test('올리는 동안 이미지를 지우면 넣지 않고, 실패하면 알린다', async ({ page }) => {
  const a = await png(page, 'a.png', 400, 300);
  const html = `<p>앞</p><img src="${a.url}" alt="a" width="400" height="300"><p>뒤</p>`;
  const start = async () => {
    await setHTML(page, html);
    await page.evaluate(() => {
      const w = window as any;
      w.editor.core.options.uploadImage = () => new Promise((resolve, reject) => Object.assign(w, { resolve, reject }));
    });
    await images(page).first().click();
    await choose(page, a);
    await expect(page.locator('.oe-uploading')).toHaveCount(1);
  };
  await start();
  await page.keyboard.press('Delete');
  await page.evaluate((url) => (window as any).resolve({ url }), a.url);
  await expect(page.locator('.oe-uploading')).toHaveCount(0);
  await expect(images(page)).toHaveCount(0);
  await start();
  await page.evaluate(() => (window as any).reject(new Error('업로드 실패')));
  await expect(page.locator('.oe-notice')).toContainText('업로드 실패');
  await expect(page.locator('.oe-uploading')).toHaveCount(0);
  await expect(images(page)).toHaveCount(1);
  await expect(page.locator('.oe-content table')).toHaveCount(0);
});

test('이미지로 시작하는 문서에서도 첫 클릭으로 이미지가 선택된다', async ({ page }) => {
  const a = await png(page, 'a.png', 400, 300);
  await setHTML(page, `<img src="${a.url}" alt="a" width="400" height="300"><p>뒤</p>`);
  await images(page).first().click();
  await page.waitForTimeout(200); // 엔진이 브라우저의 커서를 다시 읽을 시간
  await expect(beside(page)).toBeEnabled();
  await expect(tool(page, '이미지 캡션')).toBeEnabled();
});
