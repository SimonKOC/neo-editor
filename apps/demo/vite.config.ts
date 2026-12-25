import { defineConfig } from 'vite';
import { sourceConditions } from '../../scripts/conditions.ts';

export default defineConfig({ resolve: { conditions: sourceConditions } });
