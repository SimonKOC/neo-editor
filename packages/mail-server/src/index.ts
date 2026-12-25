import type { IncomingMessage, ServerResponse } from 'node:http';
import { createTransport, type Transporter } from 'nodemailer';
import { MailError, validateMail, type MailLimits, type MailPayload } from './validate';

export { MailError, sanitizeEmailHTML, validateMail } from './validate';
export type { CleanMail, MailLimits, MailPayload } from './validate';

export interface MailServerOptions {
  /** SMTP 주소(smtps://user:pass@host) 또는 nodemailer transporter. 서버에만 둔다. */
  transport: string | Transporter;
  /** 보내는 사람. 클라이언트가 정할 수 없다. */
  from: string | ((user: string) => string);
  /** 로그인한 사용자의 ID를 돌려준다. null이면 거절한다. 누구나 스팸을 보낼 수 있으므로 반드시 구현한다. */
  authorize: (req: IncomingMessage) => string | null | Promise<string | null>;
  /** 예: 사내 주소에만 보내도록 제한 */
  allowRecipient?: (address: string, user: string) => boolean;
  limits?: Partial<MailLimits>;
  /** 사용자마다 windowMs 동안 보낼 수 있는 받는 사람 수. 메모리에 저장하므로 서버가 여러 대면 따로 제한해야 한다. */
  rate?: { recipients: number; windowMs: number };
  onError?: (error: unknown) => void;
}

const DEFAULT_LIMITS: MailLimits = {
  recipients: 20,
  subjectLength: 200,
  htmlBytes: 1024 * 1024,
  attachments: 30,
  attachmentBytes: 15 * 1024 * 1024,
};

export function createMailServer(options: MailServerOptions) {
  if (typeof options.authorize !== 'function') throw new Error('createMailServer: authorize가 필요합니다');
  const limits = { ...DEFAULT_LIMITS, ...options.limits };
  const rate = options.rate ?? { recipients: 100, windowMs: 60 * 60 * 1000 };
  const transporter = typeof options.transport === 'string' ? createTransport(options.transport) : options.transport;
  const history = new Map<string, { at: number; count: number }[]>();

  function consume(user: string, count: number) {
    const since = Date.now() - rate.windowMs;
    for (const [key, items] of history) {
      const recent = items.filter((item) => item.at > since);
      if (recent.length) history.set(key, recent);
      else history.delete(key);
    }
    const mine = history.get(user) ?? [];
    if (mine.reduce((sum, item) => sum + item.count, 0) + count > rate.recipients) {
      throw new MailError(429, 'rate-limited', '발송 한도를 넘었습니다. 잠시 뒤 다시 시도하세요');
    }
    history.set(user, [...mine, { at: Date.now(), count }]);
  }

  /** 이미 인증한 사용자의 메일을 검증하고 보낸다. Express, NestJS 등에서 직접 부를 수 있다. */
  async function send(user: string, payload: MailPayload): Promise<{ messageId: string }> {
    const mail = validateMail(payload, limits);
    const all = [...mail.to, ...mail.cc, ...mail.bcc];
    if (options.allowRecipient && !all.every((address) => options.allowRecipient!(address, user))) {
      throw new MailError(403, 'recipient-denied', '보낼 수 없는 주소가 있습니다');
    }
    consume(user, all.length);
    try {
      const info = await transporter.sendMail({
        from: typeof options.from === 'function' ? options.from(user) : options.from,
        to: mail.to,
        cc: mail.cc,
        bcc: mail.bcc,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        attachments: mail.attachments.map((file) => ({ ...file, contentDisposition: 'inline' as const })),
        disableFileAccess: true,
        disableUrlAccess: true,
      });
      return { messageId: info.messageId };
    } catch (error) {
      // SMTP 오류에는 서버 정보가 들어 있을 수 있으므로 클라이언트에 그대로 보내지 않는다.
      options.onError?.(error);
      throw new MailError(502, 'send-failed', '메일을 보내지 못했습니다');
    }
  }

  /** Node http 처리기. POST application/json만 받는다. */
  async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
    try {
      if (req.method !== 'POST') throw new MailError(405, 'method', 'POST만 지원합니다');
      // 다른 사이트의 폼이 로그인된 사용자 몰래 보내지 못하게 한다.
      if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) throw new MailError(415, 'content-type', 'JSON만 지원합니다');
      const user = await options.authorize(req);
      if (!user) throw new MailError(401, 'unauthorized', '로그인이 필요합니다');
      const body = await readBody(req, limits.htmlBytes * 2 + Math.ceil(limits.attachmentBytes * 1.4));
      let payload: MailPayload;
      try {
        payload = JSON.parse(body);
      } catch {
        throw new MailError(400, 'invalid', 'JSON 형식이 잘못됐습니다');
      }
      reply(res, 200, { ok: true, ...(await send(user, payload)) });
    } catch (error) {
      if (error instanceof MailError) return reply(res, error.status, { ok: false, code: error.code, message: error.message });
      options.onError?.(error);
      reply(res, 500, { ok: false, code: 'internal', message: '서버 오류가 발생했습니다' });
    }
  }

  return { send, handler };
}

async function readBody(req: IncomingMessage, max: number): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) throw new MailError(413, 'too-large', '요청이 너무 큽니다');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function reply(res: ServerResponse, status: number, body: object) {
  if (res.headersSent) return;
  // 본문을 다 읽지 않고 거절한 연결은 다시 쓰지 않는다.
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...(status >= 400 ? { Connection: 'close' } : {}) });
  res.end(JSON.stringify(body));
}
