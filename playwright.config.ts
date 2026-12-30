import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // GitHub의 컴퓨터는 느리므로 적게 나눠 돌린다. 다시 해서 통과한 테스트는 flaky로 표시된다.
  workers: process.env.CI ? 2 : 4,
  retries: process.env.CI ? 1 : 0,
  timeout: process.env.CI ? 60_000 : 30_000,
  use: { baseURL: 'http://127.0.0.1:5199', channel: 'chrome', trace: 'on-first-retry', actionTimeout: 5_000, viewport: { width: 1280, height: 900 } },
  webServer: [
    {
      command: 'node node_modules/vite/bin/vite.js preview apps/demo --host 127.0.0.1 --port 5199 --strictPort',
      url: 'http://127.0.0.1:5199',
      env: { UPLOAD_DIR: 'test-results/uploads' },
      reuseExistingServer: true,
    },
    { command: 'node --conditions=@neo-editor/source examples/collab/server.mjs', url: 'http://127.0.0.1:5190', reuseExistingServer: true },
  ],
});
