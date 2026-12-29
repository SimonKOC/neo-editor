import { expect, test, type Page } from '@playwright/test';
import { openDemo } from './demo';

const PAGE = '<body style="margin:40px;background:#fff;font:32px/1.7 \'Malgun Gothic\'">';
const text = (page: Page) => page.getByLabel('읽은 글');
const open = (page: Page) => page.getByRole('button', { name: '글자 읽기 (OCR)' }).click();
const choose = (page: Page, ...files: { name: string; mimeType: string; buffer: Buffer }[]) => page.locator('.oe-ocr input[type="file"]').setInputFiles(files);
const png = (name: string, buffer: Buffer) => ({ name, mimeType: 'image/png', buffer });
const pdf = (name: string, buffer: Buffer) => ({ name, mimeType: 'application/pdf', buffer });
const shot = async (page: Page, name: string) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
/** 글을 그린 이미지. 글자 정보는 없다. */
async function picture(page: Page, html: string) {
  const other = await page.context().newPage();
  await other.setViewportSize({ width: 760, height: 320 });
  await other.setContent(PAGE + html);
  const image = await other.screenshot();
  await other.close();
  return image;
}
async function print(page: Page, html: string) {
  const other = await page.context().newPage();
  await other.setContent(PAGE + html);
  const file = await other.pdf();
  await other.close();
  return file;
}

test('이미지의 한글과 영어를 읽어 원본과 나란히 보여주고 본문에 넣는다', async ({ page }) => {
  test.setTimeout(60_000);
  const outside: string[] = [];
  page.on('request', (request) => /^https?:/.test(request.url()) && new URL(request.url()).host !== '127.0.0.1:5199' && outside.push(request.url()));
  await openDemo(page);
  await page.evaluate(() => (window as any).editor.setHTML(''));
  const image = await picture(page, '회의 결과를 알려 드립니다.<br>다음 회의는 12월 29일입니다.<br>Neo Editor 2026');
  await open(page);
  await shot(page, 'ocr-open');
  await choose(page, png('회의.png', image));
  await expect(page.locator('.oe-ocr progress')).toBeVisible();
  await expect(text(page)).toHaveValue(/./, { timeout: 45_000 });
  // 왼쪽에 원본, 오른쪽에 읽은 글
  const picture1 = page.getByRole('img', { name: '회의.png' });
  const [left, right] = [(await picture1.boundingBox())!, (await text(page).boundingBox())!];
  expect(left.x + left.width).toBeLessThan(right.x);
  await page.getByRole('button', { name: '크게 보기' }).click();
  expect((await picture1.boundingBox())!.width).toBe(760);
  await page.getByRole('button', { name: '크게 보기' }).click();
  const value = await text(page).inputValue();
  for (const word of ['회의 결과를', '다음 회의는 12월 29일', 'Neo Editor 2026']) expect(value).toContain(word);
  await shot(page, 'ocr-result');

  await text(page).fill('고친 글\n둘째 줄');
  await page.getByRole('button', { name: '본문에 넣기' }).click();
  await expect(page.locator('.oe-content > p')).toContainText(['고친 글', '둘째 줄']);
  await expect(text(page)).toBeHidden();
  expect(outside).toEqual([]); // 파일도 엔진도 다른 곳과 주고받지 않는다
});

test('테두리가 있는 표의 글자를 읽는다', async ({ page }) => {
  test.setTimeout(60_000);
  await openDemo(page);
  const rows = [['품목', '수량', '금액'], ['노트북', '12', '15,600,000'], ['모니터', '24', '7,200,000']];
  const image = await picture(page, `<style>table { border-collapse: collapse; font-size: 17px } td { border: 1px solid #000; padding: 8px 14px }</style><table>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</table>`);
  await open(page);
  await choose(page, png('표.png', image));
  await expect(text(page)).toHaveValue(/./, { timeout: 45_000 });
  const value = await text(page).inputValue();
  for (const word of ['노트북', '15,600,000', '모니터', '7,200,000']) expect(value).toContain(word);
});

test('PDF에 든 글은 그대로 꺼내고, 스캔한 PDF는 글자를 읽는다', async ({ page }) => {
  test.setTimeout(60_000);
  await openDemo(page);
  const typed = await print(page, '<p>이 문장은 글자 정보가 들어 있는 PDF에서 꺼낸 것입니다.</p><p>뷁 쀍 ABC-1029</p>');
  const image = await picture(page, '스캔한 계약서입니다.<br>금액은 35,000원입니다.');
  const scanned = await print(page, `<img style="width:100%" src="data:image/png;base64,${image.toString('base64')}">`);
  await open(page);
  await choose(page, pdf('글.pdf', typed), pdf('스캔.pdf', scanned));
  await expect(text(page)).toHaveValue(/./, { timeout: 45_000 });
  const value = await text(page).inputValue();
  for (const word of ['글자 정보가 들어 있는 PDF에서', '뷁 쀍 ABC-1029', '계약서입니다', '35,000원']) expect(value).toContain(word);
});

test('취소하거나 열 수 없는 파일을 고르면 다시 고를 수 있다', async ({ page }) => {
  await openDemo(page);
  const image = await picture(page, '취소할 그림');
  await open(page);
  await choose(page, png('깨진.png', Buffer.from('not an image')));
  await expect(page.locator('.oe-ocr [role="alert"]')).toHaveText('글자를 읽지 못했습니다. 열 수 없는 파일입니다.');
  await choose(page, pdf('깨진.pdf', Buffer.from('not a pdf')));
  await expect(page.locator('.oe-ocr [role="alert"]')).toHaveText('글자를 읽지 못했습니다. 열 수 없는 파일입니다.');
  await choose(page, png('그림.png', image));
  await page.locator('.oe-ocr').getByRole('button', { name: '취소' }).click();
  await expect(page.locator('.oe-ocr progress')).toBeHidden();
  await expect(page.locator('.oe-ocr [role="alert"]')).toBeHidden();
  await expect(page.getByRole('button', { name: '파일 선택' })).toBeEnabled();
  // 엔진 파일이 없으면 이유를 알린다
  await page.route('**/ocr/worker.min.js', (route) => route.fulfill({ status: 404 }));
  await choose(page, png('그림.png', image));
  await expect(page.locator('.oe-ocr [role="alert"]')).toContainText('필요한 파일을 불러오지 못했습니다');
});
