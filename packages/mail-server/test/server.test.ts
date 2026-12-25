// @vitest-environment node
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { SMTPServer } from 'smtp-server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMailServer, sanitizeEmailHTML, type MailPayload } from '../src';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const received: { raw: string; to: string[] }[] = [];
let smtp: SMTPServer;
let http: Server;
let url: string;

beforeAll(async () => {
  smtp = new SMTPServer({
    authOptional: true,
    disabledCommands: ['STARTTLS'],
    onData(stream, session, done) {
      const chunks: Buffer[] = [];
      stream.on('data', (c) => chunks.push(c));
      stream.on('end', () => {
        received.push({ raw: Buffer.concat(chunks).toString('utf8'), to: session.envelope.rcptTo.map((r) => r.address) });
        done();
      });
    },
  });
  await new Promise<void>((r) => smtp.listen(0, '127.0.0.1', r));
  const { handler } = createMailServer({
    transport: `smtp://127.0.0.1:${(smtp.server.address() as AddressInfo).port}`,
    from: '알림 <noreply@example.com>',
    authorize: (req) => (req.headers['x-user'] as string) ?? null,
    allowRecipient: (address) => address.endsWith('@example.com'),
    limits: { attachmentBytes: 1000, htmlBytes: 5000 },
    rate: { recipients: 5, windowMs: 60_000 },
  });
  http = createServer(handler);
  await new Promise<void>((r) => http.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
});
afterAll(async () => {
  http.close();
  await new Promise<void>((r) => smtp.close(() => r()));
});

const base: MailPayload = { to: ['a@example.com'], subject: '한글 제목', html: '<p>본문</p>', text: '본문' };
async function post(payload: unknown, user: string | null = `u${Math.random()}`, headers: Record<string, string> = {}) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(user ? { 'X-User': user } : {}), ...headers },
    body: typeof payload === 'string' ? payload : JSON.stringify(payload),
  });
  return { status: response.status, body: await response.json() };
}

describe('발송', () => {
  it('실제 SMTP로 본문과 CID 이미지를 보내고 bcc는 헤더에 남기지 않는다', async () => {
    const result = await post({
      ...base,
      bcc: ['hidden@example.com'],
      html: '<p style="color:#ff0000">본문</p><img src="cid:image1@neo-editor">',
      attachments: [{ cid: 'image1@neo-editor', filename: 'image1.png', contentType: 'image/png', content: PNG }],
    });
    expect(result).toMatchObject({ status: 200, body: { ok: true } });
    const mail = received.at(-1)!;
    expect(mail.to).toEqual(['a@example.com', 'hidden@example.com']);
    expect(mail.raw).not.toContain('hidden@');
    expect(mail.raw).toMatch(/^Content-ID: <image1@neo-editor>/im);
    expect(mail.raw).toContain('multipart/related');
    expect(mail.raw).toMatch(/^Subject: =\?UTF-8\?/m);
  });
});

describe('거절', () => {
  it('인증, 방식, 형식을 확인한다', async () => {
    const before = received.length;
    expect((await post(base, null)).status).toBe(401);
    expect((await post(base, 'u', { 'Content-Type': 'text/plain' })).status).toBe(415);
    expect((await fetch(url)).status).toBe(405);
    expect((await post('{oops')).status).toBe(400);
    expect(received.length).toBe(before);
  });

  it.each([
    ['받는 사람 없음', { to: [] }, 400],
    ['헤더 주입 주소', { to: ['a@example.com\r\nBcc: x@evil.com'] }, 400],
    ['헤더 주입 제목', { subject: 'x\r\nBcc: x@evil.com' }, 400],
    ['허용하지 않은 도메인', { to: ['a@evil.com'] }, 403],
    ['너무 많은 사람', { to: Array(21).fill('a@example.com') }, 400],
    ['큰 본문', { html: 'x'.repeat(6000) }, 413],
    ['이미지로 위장한 파일', { attachments: [{ cid: 'a', filename: 'a.png', contentType: 'image/png', content: 'TVqQAAMAAAAEAAAA' }] }, 400],
    ['허용하지 않은 형식', { attachments: [{ cid: 'a', filename: 'a.svg', contentType: 'image/svg+xml', content: 'PHN2Zz4=' }] }, 400],
    ['경로가 든 파일 이름', { attachments: [{ cid: 'a', filename: '../a.png', contentType: 'image/png', content: PNG }] }, 400],
  ])('%s', async (_name, change, status) => {
    const before = received.length;
    expect((await post({ ...base, ...change })).status).toBe(status);
    expect(received.length).toBe(before);
  });

  it('사용자마다 발송량을 제한한다', async () => {
    const five = { ...base, to: Array(5).fill('a@example.com') };
    expect((await post(five, 'limited')).status).toBe(200);
    expect((await post(base, 'limited')).status).toBe(429);
    expect((await post(base, 'other')).status).toBe(200);
  });

  it('SMTP 오류의 내용을 드러내지 않는다', async () => {
    let logged: unknown;
    const { send } = createMailServer({ transport: 'smtp://user:secret@127.0.0.1:1', from: 'a@example.com', authorize: () => 'u', onError: (e) => (logged = e) });
    await expect(send('u', base)).rejects.toMatchObject({ status: 502, message: '메일을 보내지 못했습니다' });
    expect(logged).toBeInstanceOf(Error);
  });
});

describe('서버 쪽 HTML 정리', () => {
  it('위험한 태그, 속성, 스타일을 지우고 표와 서식은 남긴다', () => {
    const html = sanitizeEmailHTML(
      '<script>x()</script><style>p{}</style><p onclick="x()" style="color:#f00;background:url(http://evil/x);position:fixed">글</p>' +
        '<a href="javascript:x()">a</a><img src="data:text/html,x"><img src="cid:a@b" width="10"><form><input></form>' +
        '<table width="100" cellpadding="0"><tr><td bgcolor="#ffffff" style="border-top:1px solid #ff0000">셀</td></tr></table>',
    );
    expect(html).not.toMatch(/script|onclick|url\(|position|javascript|data:|form|input|<style/i);
    for (const part of ['color:#f00', 'src="cid:a@b"', 'border-top:1px solid #ff0000', 'cellpadding="0"', '<!--[if mso]>']) {
      expect(html).toContain(part);
    }
  });
});
