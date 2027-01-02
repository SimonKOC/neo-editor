import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { ocrFiles } from '../../packages/ocr/files.mjs';
import { sourceConditions } from '../../scripts/conditions.ts';
import { licensesPlugin } from './licenses.ts';

/** 인터넷 없이 글자를 읽도록 엔진과 언어 데이터를 앱에 넣는다. */
const ocr: Record<string, string> = ocrFiles();
const ocrPlugin: Plugin = {
  name: 'desktop-ocr',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const name = /^\/ocr\/([^?]+)/.exec(req.url ?? '')?.[1] ?? '';
      if (!Object.hasOwn(ocr, name)) return next();
      res.writeHead(200, { 'Content-Type': /\.m?js$/.test(name) ? 'text/javascript' : 'application/octet-stream' }).end(req.method === 'HEAD' ? undefined : readFileSync(ocr[name]));
    });
  },
  generateBundle() {
    for (const [name, file] of Object.entries(ocr)) this.emitFile({ type: 'asset', fileName: `ocr/${name}`, source: readFileSync(file) });
  },
};

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  clearScreen: false, // Rust 오류가 지워지지 않게 한다
  plugins: [ocrPlugin, licensesPlugin],
  resolve: { conditions: sourceConditions },
  server: { host: '127.0.0.1', port: 5180, strictPort: true, watch: { ignored: ['**/src-tauri/**'] } },
  build: { target: 'chrome120', chunkSizeWarningLimit: 2000 },
});
