import { parseStyle, wrapEmail } from '@neo-editor/email';
import sanitizeHtml from 'sanitize-html';

export class MailError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'MailError';
  }
}

export interface MailLimits {
  /** 한 통의 받는 사람 수 (to + cc + bcc) */
  recipients: number;
  subjectLength: number;
  htmlBytes: number;
  attachments: number;
  attachmentBytes: number;
}

export interface MailPayload {
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  html: string;
  text?: string;
  attachments?: { cid: string; filename: string; contentType: string; content: string }[];
}

export interface CleanMail {
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  html: string;
  text: string;
  attachments: { cid: string; filename: string; contentType: string; content: Buffer }[];
}

/** 클라이언트가 보낸 값을 믿지 않고 형식, 크기, 내용을 모두 다시 확인한다. */
export function validateMail(input: unknown, limits: MailLimits): CleanMail {
  const mail = object(input);
  const to = addresses(mail.to, 'to');
  const cc = addresses(mail.cc ?? [], 'cc');
  const bcc = addresses(mail.bcc ?? [], 'bcc');
  if (!to.length) throw invalid('to', '받는 사람이 필요합니다');
  if (to.length + cc.length + bcc.length > limits.recipients) throw invalid('to', `받는 사람은 ${limits.recipients}명까지입니다`);

  const subject = string(mail.subject, 'subject').trim();
  if (!subject || subject.length > limits.subjectLength) throw invalid('subject', `제목은 1~${limits.subjectLength}자입니다`);
  if (/[\x00-\x1f\x7f]/.test(subject)) throw invalid('subject', '제목에 줄바꿈이나 제어 문자를 쓸 수 없습니다');

  const html = string(mail.html, 'html');
  const text = string(mail.text ?? '', 'text');
  if (Buffer.byteLength(html) + Buffer.byteLength(text) > limits.htmlBytes) throw new MailError(413, 'too-large', '본문이 너무 큽니다');

  if (mail.attachments !== undefined && !Array.isArray(mail.attachments)) throw invalid('attachments', '형식이 잘못됐습니다');
  const list = (mail.attachments ?? []) as unknown[];
  if (list.length > limits.attachments) throw invalid('attachments', `첨부는 ${limits.attachments}개까지입니다`);
  let total = 0;
  const attachments = list.map((item) => {
    const file = attachment(object(item));
    total += file.content.length;
    if (total > limits.attachmentBytes) throw new MailError(413, 'too-large', '첨부가 너무 큽니다');
    return file;
  });
  return { to, cc, bcc, subject, text, attachments, html: sanitizeEmailHTML(html) };
}

const TAGS =
  'p,br,hr,div,span,strong,b,em,i,u,s,sub,sup,a,img,h1,h2,h3,h4,ul,ol,li,blockquote,pre,code,table,colgroup,col,thead,tbody,tfoot,tr,td,th'.split(',');

export function sanitizeEmailHTML(html: string): string {
  const body = sanitizeHtml(html, {
    allowedTags: TAGS,
    allowedAttributes: {
      '*': ['style', 'width', 'height', 'align', 'valign', 'bgcolor', 'border', 'cellpadding', 'cellspacing', 'role'],
      a: ['href', 'target', 'rel', 'style'],
      img: ['src', 'alt', 'title', 'width', 'height', 'border', 'hspace', 'vspace', 'style'],
      td: ['colspan', 'rowspan', 'width', 'height', 'align', 'valign', 'bgcolor', 'style'],
      th: ['colspan', 'rowspan', 'width', 'height', 'align', 'valign', 'bgcolor', 'style'],
      ol: ['start', 'type', 'style'],
    },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowedSchemesByTag: { img: ['http', 'https', 'cid'] },
    allowProtocolRelative: false,
    parseStyleAttributes: false,
    transformTags: {
      '*': (tagName, attribs) => {
        if (attribs.style === undefined) return { tagName, attribs };
        const safe = [...parseStyle(attribs.style)].filter(
          ([name, value]) => /^[a-z-]+$/.test(name) && !/^(position|behavior|-moz-binding)$/.test(name) && !/[\\<>]|url\s*\(|expression|javascript:|@import/i.test(value),
        );
        return { tagName, attribs: { ...attribs, style: safe.map(([k, v]) => `${k}:${v}`).join(';') } };
      },
    },
  });
  return wrapEmail(body);
}

const SIGNATURES: Record<string, (b: Buffer) => boolean> = {
  'image/png': (b) => b.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')),
  'image/jpeg': (b) => b.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex')),
  'image/gif': (b) => /^GIF8[79]a/.test(b.subarray(0, 6).toString('latin1')),
  'image/webp': (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
  'image/bmp': (b) => b.subarray(0, 2).toString('latin1') === 'BM',
};

function attachment(item: Record<string, unknown>) {
  const cid = string(item.cid, 'attachments.cid');
  const filename = string(item.filename, 'attachments.filename');
  const contentType = string(item.contentType, 'attachments.contentType');
  const encoded = string(item.content, 'attachments.content');
  if (!/^[\w.@+-]{1,200}$/.test(cid)) throw invalid('attachments.cid', '형식이 잘못됐습니다');
  if (!/^[^\x00-\x1f\x7f\\/:*?"<>|]{1,150}$/.test(filename)) throw invalid('attachments.filename', '형식이 잘못됐습니다');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw invalid('attachments.content', 'base64가 아닙니다');
  const content = Buffer.from(encoded, 'base64');
  // 이름만 이미지인 실행 파일 등을 막기 위해 실제 내용을 확인한다.
  if (!SIGNATURES[contentType]?.(content)) throw invalid('attachments', '허용하는 이미지 형식이 아닙니다');
  return { cid, filename, contentType, content };
}

function addresses(value: unknown, field: string): string[] {
  if (!Array.isArray(value)) throw invalid(field, '주소 배열이 필요합니다');
  return value.map((item) => {
    const address = string(item, field).trim();
    if (address.length > 254 || !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(address)) {
      throw invalid(field, '메일 주소가 올바르지 않습니다');
    }
    return address;
  });
}

function object(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw invalid('body', '형식이 잘못됐습니다');
  return value as Record<string, unknown>;
}

function string(value: unknown, field: string): string {
  if (typeof value !== 'string') throw invalid(field, '문자열이 필요합니다');
  return value;
}

function invalid(field: string, message: string) {
  return new MailError(400, 'invalid', `${field}: ${message}`);
}
