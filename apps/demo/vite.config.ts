import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { sourceConditions } from '../../scripts/conditions.ts';

export default defineConfig({
  resolve: { conditions: sourceConditions },
  build: { rollupOptions: { input: ['index.html', 'collab.html', 'saved.html'].map((name) => fileURLToPath(new URL(name, import.meta.url))) } },
});
