import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';

/**
 * 데모를 연다. index.html의 너비를 바꿔도 테스트의 치수가 달라지지 않도록 1000px로 연다.
 * 서버에서 다시 받지 않고 빌드한 파일을 읽는다. route.fetch()로 받으면 서버가 닫은 연결을 다시 쓰다가 가끔 실패한다.
 */
export async function openDemo(page: Page): Promise<void> {
  const body = readFileSync('apps/demo/dist/index.html', 'utf8').replace(/data-width="\d+"/, 'data-width="1000"');
  await page.route('**/', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body }));
  await page.goto('/');
}
