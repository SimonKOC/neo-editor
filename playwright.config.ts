import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 30_000,
  use: { baseURL: 'http://127.0.0.1:5199', channel: 'chrome', actionTimeout: 5_000, viewport: { width: 1280, height: 900 } },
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
