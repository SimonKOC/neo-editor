import type { Page } from '@playwright/test';

/** 데모를 연다. index.html의 너비를 바꿔도 테스트의 치수가 달라지지 않도록 1000px로 연다. */
export async function openDemo(page: Page): Promise<void> {
  await page.route('**/', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace(/data-width="\d+"/, 'data-width="1000"') });
  });
  await page.goto('/');
}
