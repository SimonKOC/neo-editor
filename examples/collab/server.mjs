/**
 * 공동 편집 예제 서버. 이 컴퓨터에서만 접속할 수 있다.
 *
 *   corepack pnpm collab      (이 서버)
 *   corepack pnpm dev         (다른 터미널)
 *   http://localhost:5173/collab.html 을 창 두 개로 연다
 *
 * 문서는 examples/collab/out 폴더에 저장한다. 실제 서비스에서는 authorize에서 로그인과 문서 권한을 확인한다.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createCollabServer } from '@neo-editor/collab-server';

const PORT = Number(process.env.PORT ?? 5190);
// 문서 이름을 그대로 파일 이름으로 쓰면 다른 폴더에 쓸 수 있으므로 해시로 바꾼다.
const path = (name) => new URL(`out/${createHash('sha256').update(name).digest('hex').slice(0, 32)}.bin`, import.meta.url);

const collab = createCollabServer({
  allowedOrigins: ['localhost', '127.0.0.1'].flatMap((host) => [5173, 5174, 5199].map((port) => `http://${host}:${port}`)),
  authorize: () => ({ readOnly: false }),
  load: (name) =>
    readFile(path(name)).catch((error) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    }),
  async save(name, state) {
    await mkdir(new URL('out/', import.meta.url), { recursive: true });
    // 쓰는 도중에 꺼져도 기존 파일이 깨지지 않게 한다.
    const temp = new URL(`${path(name).href}.tmp`);
    await writeFile(temp, state);
    await rename(temp, path(name));
  },
});

const server = createServer((_req, res) => res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }).end('공동 편집 서버'));
server.on('upgrade', (req, socket, head) => void collab.handleUpgrade(req, socket, head, '/collab/'));
server.listen(PORT, '127.0.0.1', () => console.log(`공동 편집 서버: ws://127.0.0.1:${PORT}/collab`));
process.on('SIGINT', async () => {
  await collab.close();
  process.exit(0);
});
