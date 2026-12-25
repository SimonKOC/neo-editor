/**
 * 메일 발송 예제. 이 컴퓨터에서만 접속할 수 있다.
 *
 *   corepack pnpm build
 *   node examples/mail-server/server.mjs
 *
 * SMTP_URL이 없으면 메일을 보내지 않고 examples/mail-server/out 폴더에 .eml로 저장한다.
 * 실제로 보내려면 SMTP_URL(smtps://계정:앱비밀번호@smtp.example.com)과 MAIL_FROM을 환경 변수로 지정한다.
 * 비밀번호를 이 파일에 적지 않는다.
 */
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createMailServer } from '../../packages/mail-server/dist/index.js';

const PORT = Number(process.env.PORT ?? 5180);
const { SMTP_URL, MAIL_FROM = 'demo@example.com' } = process.env;
const file = (path) => new URL(path, import.meta.url);

const saveOnly = {
  async sendMail(message) {
    const { createTransport } = await import(file('../../packages/mail-server/dist/transport.js').href);
    const { message: eml, messageId } = await createTransport({ streamTransport: true, buffer: true }).sendMail(message);
    await mkdir(file('out/'), { recursive: true });
    const name = `${Date.now()}.eml`;
    await writeFile(file(`out/${name}`), eml);
    console.log(`저장했습니다: examples/mail-server/out/${name}`);
    return { messageId };
  },
};

const mail = createMailServer({
  transport: SMTP_URL ?? saveOnly,
  from: MAIL_FROM,
  // 예제라서 같은 페이지에서 온 요청이면 허용한다. 실제 서비스에서는 로그인 세션을 확인해야 한다.
  authorize: (req) => (req.headers.origin === `http://${req.headers.host}` ? 'demo' : null),
  onError: (error) => console.error(error),
});

const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/office-editor.js': ['../../packages/ui/dist/office-editor.js', 'text/javascript; charset=utf-8'],
};

createServer(async (req, res) => {
  if (req.url === '/api/mail') return mail.handler(req, res);
  const entry = FILES[req.url];
  if (!entry) return res.writeHead(404).end();
  try {
    const body = await readFile(file(entry[0]));
    res.writeHead(200, { 'Content-Type': entry[1] }).end(body);
  } catch {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end('먼저 corepack pnpm build를 실행하세요');
  }
}).listen(PORT, '127.0.0.1', () => {
  console.log(`http://localhost:${PORT} (${SMTP_URL ? '실제로 발송합니다' : '.eml로 저장만 합니다'})`);
});
