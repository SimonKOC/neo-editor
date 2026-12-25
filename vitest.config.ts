import { defineConfig } from 'vitest/config';
import { sourceConditions } from './scripts/conditions.ts';

export default defineConfig({
  resolve: { conditions: sourceConditions },
  ssr: { resolve: { conditions: sourceConditions } },
  test: { environment: 'jsdom', include: ['packages/*/test/**/*.test.{ts,tsx}'] },
});
