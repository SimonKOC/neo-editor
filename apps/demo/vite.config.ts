import type { IncomingMessage, ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { createImageHandler } from '../../examples/image-server/images.mjs';
import { sourceConditions } from '../../scripts/conditions.ts';

// 데모에서 넣은 이미지를 저장할 폴더. UPLOAD_DIR로 바꿀 수 있다.
const images = createImageHandler({ dir: process.env.UPLOAD_DIR || fileURLToPath(new URL('../../examples/image-server/out', import.meta.url)) });
const serveImages = (server: { middlewares: { use: (handler: (req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void) => void) => void } }) => {
  server.middlewares.use((req, res, next) => void images(req, res).then((done: boolean) => done || next(), next));
};

export default defineConfig({
  plugins: [{ name: 'demo-images', configureServer: serveImages, configurePreviewServer: serveImages }],
  resolve: { conditions: sourceConditions },
  build: { rollupOptions: { input: ['index.html', 'collab.html', 'saved.html'].map((name) => fileURLToPath(new URL(name, import.meta.url))) } },
});
