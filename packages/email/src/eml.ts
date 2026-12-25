import type { EmailContent } from './index';

export interface EmlOptions {
  subject: string;
  from?: string;
  to?: string;
  date?: Date;
  /** true면 Outlook이 보낼 수 있는 새 메일로 연다. */
  draft?: boolean;
}

/** 메일 프로그램에서 열 수 있는 .eml 문자열을 만든다. 모든 줄이 ASCII다. */
export function toEml(mail: EmailContent, options: EmlOptions): string {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
  const alt = `alt_${id}`;
  const rel = `rel_${id}`;
  const lines = [
    ...(options.from ? [`From: ${header(options.from)}`] : []),
    ...(options.to ? [`To: ${header(options.to)}`] : []),
    `Subject: ${header(options.subject)}`,
    `Date: ${(options.date ?? new Date()).toUTCString().replace('GMT', '+0000')}`,
    ...(options.draft ? ['X-Unsent: 1'] : []),
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${alt}"`,
    '',
    `--${alt}`,
    ...textPart('text/plain', mail.text),
    `--${alt}`,
    `Content-Type: multipart/related; type="text/html"; boundary="${rel}"`,
    '',
    `--${rel}`,
    ...textPart('text/html', mail.html),
  ];
  for (const file of mail.attachments) {
    lines.push(
      `--${rel}`,
      `Content-Type: ${file.contentType}; name="${file.filename}"`,
      'Content-Transfer-Encoding: base64',
      `Content-ID: <${file.cid}>`,
      `Content-Disposition: inline; filename="${file.filename}"`,
      '',
      ...fold(file.content),
    );
  }
  lines.push(`--${rel}--`, '', `--${alt}--`, '');
  return lines.join('\r\n');
}

function textPart(type: string, text: string): string[] {
  return [`Content-Type: ${type}; charset=utf-8`, 'Content-Transfer-Encoding: base64', '', ...fold(base64(text))];
}

function fold(content: string): string[] {
  return content.match(/.{1,76}/g) ?? [''];
}

function base64(text: string): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** 줄바꿈을 없애 헤더 주입을 막고, 한글은 RFC 2047로 인코딩한다. 주소 부분은 그대로 둔다. */
function header(value: string): string {
  const clean = value.replace(/[\r\n]+/g, ' ').trim();
  const address = /^(.*?)\s*(<[\x21-\x7e]+>)$/.exec(clean);
  if (address) return `${encodeWords(address[1])} ${address[2]}`.trim();
  return encodeWords(clean);
}

function encodeWords(value: string): string {
  if (/^[\x20-\x7e]*$/.test(value)) return value;
  const words: string[] = [];
  let chunk = '';
  for (const ch of value) {
    if (new TextEncoder().encode(chunk + ch).length > 42) {
      words.push(chunk);
      chunk = '';
    }
    chunk += ch;
  }
  words.push(chunk);
  return words.map((w) => `=?UTF-8?B?${base64(w)}?=`).join('\r\n ');
}
