import { expect, test } from '@playwright/test';

test('본문의 좌우 여백은 좁고, 접어도 같다', async ({ page }) => {
  await page.goto('/');
  const shot = async (name: string) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
  const margins = () =>
    page.locator('.oe-area').evaluate((el) => {
      const text = el.querySelector('p')!.getBoundingClientRect();
      const left = el.getBoundingClientRect().left;
      return [text.left - left, left + el.clientWidth - text.right];
    });
  await page.locator('.oe-content').click();
  await page.keyboard.type('가나다라 '.repeat(60));
  await shot('area');
  expect(await margins()).toEqual([14, 14]);
  await page.getByRole('button', { name: '도구 접기' }).click();
  await shot('area-folded');
  expect(await margins()).toEqual([14, 14]);
  await page.getByRole('tab', { name: 'HTML' }).click();
  await shot('area-source');
});

for (const how of ['버튼으', 'Esc'] as const) {
  test(`사이트의 창(<dialog>)을 ${how}로 닫은 뒤에도 쓰던 자리에 이어서 쓴다`, async ({ page }) => {
    await page.goto('/');
    await page.locator('.oe-content').click();
    await page.keyboard.type('가나다');
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(100); // 에디터가 옮긴 커서를 읽을 때까지
    await page.evaluate(() => {
      const dialog = document.createElement('dialog');
      dialog.innerHTML = '<p>저장할까요?</p><button type="button">취소</button>';
      dialog.querySelector('button')!.onclick = () => dialog.close();
      dialog.onclose = () => dialog.remove();
      document.body.append(dialog);
      dialog.showModal();
    });
    if (how === 'Esc') await page.keyboard.press('Escape');
    else await page.locator('dialog button').click();
    await expect(page.locator('dialog')).toHaveCount(0);
    await expect(page.locator('.oe-content')).toBeFocused();
    await page.waitForTimeout(100);
    await page.keyboard.type('라b');
    await expect(page.locator('.oe-content')).toHaveText('가나라b다');
  });
}
