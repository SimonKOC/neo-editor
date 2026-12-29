import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { createImageHandler } from '../../examples/image-server/images.mjs';
import { ocrFiles } from '../../packages/ocr/files.mjs';
import { sourceConditions } from '../../scripts/conditions.ts';

// 데모에서 넣은 이미지를 저장할 폴더. UPLOAD_DIR로 바꿀 수 있다.
const images = createImageHandler({ dir: process.env.UPLOAD_DIR || fileURLToPath(new URL('../../examples/image-server/out', import.meta.url)) });
const serveImages = (server: { middlewares: { use: (handler: (req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void) => void) => void } }) => {
  server.middlewares.use((req, res, next) => void images(req, res).then((done: boolean) => done || next(), next));
};

/** 실제 사이트에서는 neo-editor-ocr 명령으로 복사해 둔다. */
const ocr: Record<string, string> = ocrFiles();
const serveOcr: typeof serveImages = (server) => {
  server.middlewares.use((req, res, next) => {
    const name = /^\/ocr\/([^?]+)/.exec(req.url ?? '')?.[1] ?? '';
    if (!Object.hasOwn(ocr, name)) return next();
    readFile(ocr[name]).then((data) => res.writeHead(200, { 'Content-Type': /\.m?js$/.test(name) ? 'text/javascript' : 'application/octet-stream' }).end(req.method === 'HEAD' ? undefined : data), next);
  });
};

export default defineConfig({
  plugins: [{ name: 'demo-images', configureServer: serveImages, configurePreviewServer: serveImages }, { name: 'demo-ocr', configureServer: serveOcr, configurePreviewServer: serveOcr }],
  resolve: { conditions: sourceConditions },
  build: { rollupOptions: { input: ['index.html', 'collab.html', 'saved.html'].map((name) => fileURLToPath(new URL(name, import.meta.url))) } },
});
