import { addStyle, expandBorders, parseStyle, writeStyle } from './style';
import { replaceFootnotes, replaceNumbering, replaceToc } from './structure';
import { toPlainText } from './text';
import { leftVariables, replaceVariables, type VariableValues } from './variables';
import { replaceVideos } from './video';

export { toEml, type EmlOptions } from './eml';
export { parseStyle, toHex } from './style';
export { replaceVideos } from './video';
export { fillVariables, type VariableValues } from './variables';

export interface EmailAttachment {
  cid: string;
  filename: string;
  contentType: string;
  /** base64 */
  content: string;
}

export interface EmailContent {
  html: string;
  text: string;
  attachments: EmailAttachment[];
  /** 받는 사람에게 다르게 보일 수 있는 항목 */
  warnings: string[];
}

export interface EmailOptions {
  /** 너비가 정해지지 않은 표에 쓸 본문 폭(px) */
  contentWidth?: number;
  fontFamily?: string;
  fontSize?: string;
  /** 받는 사람의 값. { 이름: '김하늘' }을 주면 본문의 {이름}을 바꾼다. */
  variables?: VariableValues;
}

const FALLBACK_FONTS = "'Malgun Gothic','Apple SD Gothic Neo',sans-serif";
const HEADING_SIZE: Record<string, string> = { h1: '28px', h2: '22px', h3: '18px', h4: '16px' };
// Gmail은 약 102KB가 넘는 본문을 잘라서 보여준다.
const GMAIL_CLIP_BYTES = 102 * 1024;

/** 저장용 HTML을 메일용으로 바꾼다. 원본은 바꾸지 않는다. DOM이 필요하다. */
export async function toEmail(html: string, options: EmailOptions = {}): Promise<EmailContent> {
  const contentWidth = options.contentWidth ?? 640;
  const fontFamily = options.fontFamily ?? FALLBACK_FONTS;
  const fontSize = options.fontSize ?? '15px';
  const doc = new DOMParser().parseFromString(`<!DOCTYPE html><body>${html}</body>`, 'text/html');
  const body = doc.body;
  const warnings: string[] = [];
  for (const file of body.querySelectorAll('a[data-attachment]')) convertFile(file);
  replaceVideos(body);
  // 댓글이 받는 사람에게 넘어가지 않게 한다.
  for (const el of body.querySelectorAll('[data-comment]')) el.replaceWith(...el.childNodes);
  replaceToc(body);
  replaceFootnotes(body);
  replaceNumbering(body);
  if (options.variables) {
    replaceVariables(body, options.variables);
    const left = leftVariables(body);
    if (left.length) warnings.push(`바꾸지 않은 자리가 있습니다: ${left.join(', ')}`);
  }
  const text = toPlainText(body);

  const attachments = await embedImages(body, warnings);

  for (const el of body.querySelectorAll<HTMLElement>('[style]')) {
    const style = parseStyle(el.getAttribute('style'));
    const font = style.get('font-family');
    if (font && !/sans-serif|serif|monospace/i.test(font)) style.set('font-family', `${font},${FALLBACK_FONTS}`);
    writeStyle(el, style);
  }

  // 구형 Outlook은 상위 요소의 글꼴을 표 안으로 물려주지 않으므로 문단마다 지정한다.
  const base = { 'font-family': fontFamily, 'font-size': fontSize, 'line-height': '1.6' };
  for (const p of body.querySelectorAll('p')) {
    addStyle(p, { margin: '0', ...base });
    if (!p.textContent && !p.querySelector('img')) p.innerHTML = '&nbsp;';
  }
  for (const [tag, size] of Object.entries(HEADING_SIZE)) {
    for (const h of body.querySelectorAll(tag)) {
      addStyle(h, { margin: '16px 0 8px', ...base, 'font-size': size, 'line-height': '1.4', 'font-weight': 'bold' });
    }
  }
  for (const list of body.querySelectorAll('ul,ol')) addStyle(list, { margin: '0', padding: '0 0 0 28px' });
  for (const li of body.querySelectorAll('li')) addStyle(li, base);
  for (const block of body.querySelectorAll('p,li,h1,h2,h3,h4')) fixLineHeight(block);
  for (const a of body.querySelectorAll('a:not([data-file])')) addStyle(a, { color: '#0563c1', 'text-decoration': 'underline' });
  for (const hr of body.querySelectorAll('hr')) {
    addStyle(hr, { border: '0', 'border-top': '1px solid #bfbfbf', margin: '12px 0' });
  }
  for (const code of body.querySelectorAll('code')) addStyle(code, { 'font-family': 'Consolas,monospace' });
  for (const pre of body.querySelectorAll('pre')) {
    addStyle(pre, {
      'font-family': 'Consolas,monospace',
      'font-size': '14px',
      'background-color': '#f3f4f6',
      padding: '10px',
      margin: '8px 0',
      'white-space': 'pre-wrap',
    });
  }

  for (const table of body.querySelectorAll('table')) convertTable(table, contentWidth);
  for (const quote of [...body.querySelectorAll('blockquote')].reverse()) convertQuote(quote);
  for (const img of body.querySelectorAll('img')) convertImage(img);
  for (const el of body.querySelectorAll('[colwidth],[class],[data-file],[data-total]')) {
    el.removeAttribute('data-file');
    el.removeAttribute('data-total');
    el.removeAttribute('colwidth');
    el.removeAttribute('class');
  }

  const output = wrapEmail(body.innerHTML);
  if (new TextEncoder().encode(output).length > GMAIL_CLIP_BYTES) {
    warnings.push('본문이 102KB를 넘어 Gmail에서 뒷부분이 잘려 보일 수 있습니다.');
  }
  return { html: output, text, attachments, warnings };
}

/**
 * 구형 Outlook은 배수나 % 줄간격을 글꼴 고유의 줄 높이에 곱해 너무 넓게 그린다.
 * 문단에서 가장 큰 글자를 기준으로 px를 계산해 넣는다.
 */
function fixLineHeight(block: Element): void {
  const style = parseStyle(block.getAttribute('style'));
  const ratio = lineRatio(style.get('line-height') ?? '');
  if (!ratio) return;
  const sizes = [block, ...block.querySelectorAll('span[style]')].map((el) =>
    toPx(parseStyle(el.getAttribute('style')).get('font-size') ?? ''),
  );
  const px = Math.round(Math.max(...sizes) * ratio);
  if (!px) return;
  // 이미지나 더 큰 글자가 잘리지 않도록 최소 높이로 지정한다. mso 규칙은 line-height보다 앞에 있어야 한다.
  style.delete('line-height');
  style.set('mso-line-height-rule', 'at-least');
  style.set('line-height', `${px}px`);
  writeStyle(block, style);
}

function lineRatio(value: string): number {
  const match = /^([\d.]+)(%?)$/.exec(value);
  return match ? Number(match[1]) / (match[2] ? 100 : 1) : 0;
}

function toPx(value: string): number {
  const match = /^([\d.]+)(px|pt)$/.exec(value);
  return match ? Number(match[1]) * (match[2] === 'pt' ? 4 / 3 : 1) : 0;
}

/** 메일 본문을 완전한 HTML 문서로 감싼다. */
export function wrapEmail(content: string): string {
  return (
    '<!DOCTYPE html><html lang="ko"><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<!--[if mso]><xml><o:OfficeDocumentSettings xmlns:o="urn:schemas-microsoft-com:office:office">' +
    '<o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->' +
    `</head><body style="margin:0;padding:0">${content}</body></html>`
  );
}

async function embedImages(body: HTMLElement, warnings: string[]): Promise<EmailAttachment[]> {
  const bySource = new Map<string, EmailAttachment>();
  for (const img of body.querySelectorAll('img')) {
    const src = img.getAttribute('src') ?? '';
    if (/^https?:/i.test(src)) continue;
    let item = bySource.get(src);
    if (!item) {
      const data = await readImage(src);
      if (!data) {
        warnings.push(`이미지를 첨부하지 못했습니다: ${src.slice(0, 80)}`);
        continue;
      }
      if (data.contentType === 'image/webp') warnings.push('WebP 이미지는 구형 Outlook에서 보이지 않습니다.');
      const n = bySource.size + 1;
      const ext = data.contentType.split('/')[1].replace('jpeg', 'jpg').replace(/\W.*/, '');
      item = { cid: `image${n}.${uniqueId()}@neo-editor`, filename: `image${n}.${ext}`, ...data };
      bySource.set(src, item);
    }
    img.setAttribute('src', `cid:${item.cid}`);
  }
  return [...bySource.values()];
}

async function readImage(src: string): Promise<{ contentType: string; content: string } | null> {
  const data = /^data:(image\/[\w.+-]+);base64,([\s\S]+)$/i.exec(src);
  if (data) return { contentType: data[1].toLowerCase(), content: data[2].replace(/\s/g, '') };
  // 상대 경로와 blob: 주소는 받는 사람이 열 수 없으므로 직접 읽어서 첨부한다.
  try {
    const response = await fetch(src);
    const contentType = (response.headers.get('content-type') ?? '').split(';')[0];
    if (!response.ok || !contentType.startsWith('image/')) return null;
    return { contentType, content: bytesToBase64(new Uint8Array(await response.arrayBuffer())) };
  } catch {
    return null;
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function uniqueId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** 병합을 고려해 열 너비를 구하고, 표와 모든 셀에 너비를 명시한다. */
function convertTable(table: HTMLTableElement, contentWidth: number): void {
  const cells: { el: HTMLTableCellElement; col: number; span: number }[] = [];
  const widths: number[] = [];
  const busy: number[] = []; // 열마다 rowspan으로 앞으로 몇 행이 더 차 있는지
  for (const row of table.rows) {
    let col = 0;
    const used: number[] = [];
    for (const el of row.cells) {
      while (busy[col] > 0) col++;
      const span = el.colSpan;
      const own = (el.getAttribute('colwidth') ?? '').split(',').map(Number);
      for (let i = 0; i < span; i++) {
        widths[col + i] ||= own[i] || 0;
        used[col + i] = el.rowSpan;
      }
      cells.push({ el, col, span });
      col += span;
    }
    for (let i = 0; i < Math.max(busy.length, used.length); i++) {
      busy[i] = used[i] !== undefined ? used[i] - 1 : Math.max(0, (busy[i] ?? 0) - 1);
    }
  }
  const missing = widths.filter((w) => !w).length;
  if (missing) {
    const known = widths.reduce((a, b) => a + b, 0);
    const each = Math.max(40, Math.floor((contentWidth - known) / missing));
    widths.forEach((w, i) => (widths[i] = w || each));
  }
  const total = widths.reduce((a, b) => a + b, 0);

  // Outlook은 표의 여백 정렬을 읽지 않고, 표에 align을 주면 다음 글이 옆으로 흐른다. 그래서 정렬한 상자로 감싼다.
  const { marginLeft, marginRight } = table.style;
  if (marginLeft === 'auto') {
    const box = table.ownerDocument.createElement('div');
    box.setAttribute('align', marginRight === 'auto' ? 'center' : 'right');
    table.replaceWith(box);
    box.append(table);
    addStyle(table, {}, { 'text-align': 'left' });
  }

  table.querySelector('colgroup')?.remove();
  const group = table.ownerDocument.createElement('colgroup');
  for (const width of widths) {
    const col = table.ownerDocument.createElement('col');
    col.setAttribute('width', String(width));
    col.setAttribute('style', `width:${width}px`);
    group.append(col);
  }
  table.prepend(group);
  setAttrs(table, { width: total, border: 0, cellpadding: 0, cellspacing: 0 });
  addStyle(table, {}, { 'border-collapse': 'collapse', 'table-layout': 'fixed', width: `${total}px` });

  for (const { el, col, span } of cells) {
    const width = widths.slice(col, col + span).reduce((a, b) => a + b, 0);
    const own = parseStyle(el.getAttribute('style'));
    expandBorders(own);
    writeStyle(el, own);
    const hasBorder = [...own.keys()].some((name) => name.startsWith('border'));
    setAttrs(el, { width, valign: own.get('vertical-align') ?? 'top' });
    // Outlook은 행의 높이를 읽지 않으므로 셀에도 적는다.
    const height = el.rowSpan === 1 ? parseFloat(parseStyle(el.parentElement!.getAttribute('style')).get('height') ?? '') : 0;
    if (height) setAttrs(el, { height });
    addStyle(
      el,
      { ...(hasBorder ? {} : { border: '1px solid #bfbfbf' }), padding: '6px 8px', 'vertical-align': 'top' },
      { width: `${width}px`, ...(height ? { height: `${height}px` } : {}), 'box-sizing': 'border-box', 'word-break': 'break-word' },
    );
    // 칸보다 큰 이미지는 화면에서는 줄어 보이지만 메일에서는 표를 밀어낸다.
    for (const img of el.querySelectorAll('img')) {
      const own = Number(img.getAttribute('width'));
      if (img.closest('td,th') !== el || own <= width - 16) continue;
      const height = Number(img.getAttribute('height'));
      setAttrs(img, { width: width - 16, ...(height ? { height: Math.round((height * (width - 16)) / own) } : {}) });
    }
    const background = parseStyle(el.getAttribute('style')).get('background-color');
    if (background) el.setAttribute('bgcolor', background);
  }
}

/** 구형 Outlook이 안정적으로 그리도록 인용을 왼쪽 테두리 표로 바꾼다. */
function convertQuote(quote: Element): void {
  const doc = quote.ownerDocument;
  const table = doc.createElement('table');
  setAttrs(table, { role: 'presentation', width: '100%', border: 0, cellpadding: 0, cellspacing: 0 });
  table.setAttribute('style', 'border-collapse:collapse;margin:8px 0');
  const cell = table.insertRow().insertCell();
  cell.setAttribute('style', 'border-left:4px solid #c8cdd3;padding:4px 0 4px 12px;color:#555555');
  cell.append(...quote.childNodes);
  quote.replaceWith(table);
}

/** 이미지의 여백 정렬은 메일에서 무시되므로 정렬된 문단으로 감싼다. 옆으로 글이 흐르는 이미지는 다음 문단에 넣는다. */
function convertImage(img: HTMLImageElement): void {
  const [, wrap] = /^wrap-(left|right)$/.exec(img.getAttribute('data-align') ?? '') ?? [];
  const align = wrap ? null : img.getAttribute('data-align');
  const width = img.getAttribute('width');
  const height = img.getAttribute('height');
  img.removeAttribute('data-align');
  img.setAttribute('border', '0');
  img.setAttribute(
    'style',
    `border:0;${width ? `width:${width}px;` : ''}${height ? `height:${height}px;` : ''}`.replace(/;$/, ''),
  );
  if (wrap) {
    // Outlook은 float와 여백을 읽지 않고 align과 hspace를 읽는다.
    setAttrs(img, { align: wrap, hspace: 12, vspace: 4 });
    addStyle(img, {}, { float: wrap, margin: wrap === 'left' ? '4px 16px 8px 0' : '4px 0 8px 16px' });
    const next = img.nextElementSibling;
    if (!img.closest('p') && next?.matches('p,h1,h2,h3,h4')) return next.prepend(img);
  }
  if (img.closest('p')) return;
  const p = img.ownerDocument.createElement('p');
  if (align) p.setAttribute('align', align);
  p.setAttribute('style', `margin:0;${align ? `text-align:${align}` : ''}`.replace(/;$/, ''));
  img.replaceWith(p);
  p.append(img);
}

/** 첨부 파일은 용량 때문에 메일에 넣지 않고 링크로 보낸다. 받는 사람에게는 도메인까지 있는 주소가 필요하다. */
function convertFile(file: Element): void {
  file.setAttribute('href', new URL(file.getAttribute('href') ?? '', document.baseURI).href);
  file.removeAttribute('download');
  file.removeAttribute('data-attachment');
  file.setAttribute('data-file', '');
  file.setAttribute('style', 'color:#1f2328;background-color:#f1f3f6;text-decoration:none;font-size:13px');
  file.prepend('\u00a0📎 ');
  file.append('\u00a0');
}

function setAttrs(el: Element, attrs: Record<string, string | number>): void {
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
}
