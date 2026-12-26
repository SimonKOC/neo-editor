import { expect, test } from '@playwright/test';

test('글자 크기는 pt로 고르고, 다른 단위와 목록에 없는 크기도 pt로 보여준다', async ({ page }) => {
  await page.goto('/');
  const size = page.locator('.oe-toolbar').getByLabel('글자 크기');
  const shown = () => size.evaluate((el: HTMLSelectElement) => el.selectedOptions[0].text);
  await page.evaluate(() => (window as any).editor.setHTML('<p>가나다</p>'));
  await page.locator('.oe-content p').click();
  await page.keyboard.press('Control+a');
  await size.selectOption('10');
  expect(await page.evaluate(() => (window as any).editor.getHTML())).toContain('font-size: 10pt');
  await expect(page.locator('.oe-content span')).toHaveCSS('font-size', /^13\.33/);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/size.png` });

  for (const [stored, label] of [['11pt', '11'], ['13px', '10'], ['15px', '11'], ['10.5pt', '10.5'], ['10px', '7.5'], ['2em', '크기']]) {
    await page.evaluate((value) => (window as any).editor.setHTML(`<p><span style="font-size: ${value}">가나다</span></p>`), stored);
    await page.locator('.oe-content p').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('End');
    await expect.poll(shown, stored).toBe(label);
    expect(await page.evaluate(() => (window as any).editor.getHTML())).not.toContain(stored === '13px' ? '10pt' : 'NaN');
  }
  // 목록에 없던 크기는 다른 곳으로 옮기면 목록에서 빠진다.
  await expect(size.locator('option')).toHaveCount(14);
});
