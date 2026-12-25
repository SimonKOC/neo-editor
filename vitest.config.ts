import { defineConfig } from 'vitest/config';
import { serverSourceConditions, sourceConditions } from './scripts/conditions.ts';

export default defineConfig({
  resolve: { conditions: sourceConditions },
  ssr: { resolve: { conditions: serverSourceConditions } },
  test: { environment: 'jsdom', include: ['packages/*/test/**/*.test.{ts,tsx}'] },
});
