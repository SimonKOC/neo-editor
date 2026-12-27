import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const getHTML = (page: Page): Promise<string> => page.evaluate(() => (window as any).editor.getHTML());
const box = (page: Page) => page.locator('.oe-video > div');
const insert = async (page: Page, address: string) => {
  await page.locator('.oe-toolbar').getByRole('button', { name: '동영상 넣기', exact: true }).click();
  await page.getByLabel('동영상 주소').fill(address);
  await page.keyboard.press('Enter');
};

test.beforeEach(async ({ page }) => {
  // 실제 동영상 사이트에는 연결하지 않는다.
  await page.route(/ytimg\.com/, (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><rect width="480" height="360" fill="#7a94b8"/></svg>' }));
  await page.route(/youtube-nocookie\.com/, (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<p>재생기</p>' }));
  await page.goto('/');
  await page.locator('.oe-content').click();
});

test('주소로 넣고, 누르면 너비와 정렬을 바꾼다', async ({ page }) => {
  await insert(page, 'https://example.com/video');
  await expect(page.getByRole('alert')).toHaveText('넣을 수 없는 주소입니다.');
  const { violations } = await new AxeBuilder({ page }).include('.oe-link:not([hidden])').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/video-panel.png` });
  await page.getByLabel('동영상 주소').fill('https://youtu.be/dQw4w9WgXcQ');
  await page.keyboard.press('Enter');
  await expect(box(page)).toBeVisible();
  await page.keyboard.type('아래 글');
  await expect(page.locator('.oe-content iframe')).toHaveCount(0); // 편집 중에는 재생기를 불러오지 않는다
  await box(page).click();
  await page.locator('.oe-toolbar').getByRole('button', { name: '가운데 정렬' }).click();
  const width = page.getByLabel('이미지 너비 (px)');
  await expect(width).toHaveValue('560');
  await width.fill('400');
  await width.press('Enter');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/video.png` });
  const shown = (await box(page).boundingBox())!;
  expect([Math.round(shown.width), Math.round(shown.height)]).toEqual([400, 225]);
  const html = await getHTML(page);
  expect(html).toContain('<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"');
  expect(html).toContain('width="400" height="225" data-align="center"');
  expect(html).toContain('<p>아래 글</p>');
  // 저장한 글에서도 같은 크기로 보인다.
  const saved = await page.evaluate((value) => {
    const div = Object.assign(document.createElement('div'), { className: 'oe-content', innerHTML: value });
    document.body.append(div);
    const { width: w, height: h } = div.querySelector('iframe')!.getBoundingClientRect();
    div.remove();
    return [Math.round(w), Math.round(h)];
  }, html);
  expect(saved).toEqual([400, 225]);
  await box(page).click();
  await page.keyboard.press('Delete');
  await expect(box(page)).toHaveCount(0);
});

test('미리보기에서는 링크로, 읽기 전용에서는 누르면 재생기로 보인다', async ({ page }) => {
  await insert(page, 'https://youtu.be/dQw4w9WgXcQ');
  await page.getByRole('tab', { name: '미리보기' }).click();
  await expect(page.frameLocator('.oe-preview').getByRole('link').last()).toHaveAttribute('href', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await page.evaluate(() => (window as any).editor.setReadOnly(true));
  await box(page).click();
  await expect(box(page).locator('iframe')).toHaveAttribute('src', /autoplay=1/);
  await expect(page.frameLocator('.oe-video iframe').getByText('재생기')).toBeVisible();
});
