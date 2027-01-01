import { expect, test } from '@playwright/test';

test('Markdown 파일을 열고 도표를 그림으로 바꿔 서버에 저장한다', async ({ page }) => {
  await page.goto('/');
  const open = async (text: string) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: '파일 열기', exact: true }).click()]);
    await chooser.setFiles({ name: '문서.md', mimeType: 'text/markdown', buffer: Buffer.from(text) });
  };
  const content = page.locator('.oe-content');
  await open('# 신청 절차\n\n**신청(온라인)**은 아래와 같다.[^1]\n\n| 단계 | 기한 |\n|---|--:|\n| 접수 | 3일 |\n\n```mermaid\nflowchart LR\n  A[신청서 작성] -->|제출| B{검토}\n  B --> C[완료]\n```\n\n![로고](logo.png)\n\n[^1]: 휴일 제외\n');
  await expect(content.locator('h1')).toHaveText('신청 절차');
  await expect(content.locator('strong')).toHaveText('신청(온라인)');
  await expect(content.locator('th')).toHaveCount(2);
  await expect(content.locator('sup[data-footnote]')).toHaveCount(1);
  await expect(content.locator('pre')).toHaveCount(0);
  await expect(page.locator('#result')).toContainText('그림 1개');
  const image = content.getByRole('img', { name: '도표' });
  await expect(image).toHaveAttribute('src', /^\/uploads\//);
  await expect.poll(() => image.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(200);
  // 빈 그림이 아니라 글자와 선이 그려져 있다.
  const dark = await image.evaluate((el) => {
    const { naturalWidth: width, naturalHeight: height } = el as HTMLImageElement;
    const context = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')!;
    context.drawImage(el as HTMLImageElement, 0, 0);
    return context.getImageData(0, 0, width, height).data.filter((value, i) => i % 4 === 0 && value < 100).length;
  });
  expect(dark).toBeGreaterThan(500);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/markdown.png` });

  await open('```mermaid\n도표가 아님\n```\n');
  await expect(content.locator('pre')).toHaveText('도표가 아님');
  await expect(page.locator('#result')).toContainText('도표 1개');
});
