import { Marked, type TokenizerAndRendererExtension } from 'marked';
import { drawDiagram } from './diagram';

export interface ImportResult {
  /** 편집기의 setHTML()에 넣는다. 파일 속 HTML이 그대로 들어 있으므로 다른 곳에 쓰려면 먼저 걸러야 한다. */
  html: string;
  /** 옮기지 못한 항목의 개수. 없으면 빈 객체. 그리지 못한 도표는 코드로 남는다. */
  lost: Partial<Record<'images' | 'diagrams', number>>;
}

export class MarkdownError extends Error {
  constructor(public code: 'not-text' | 'too-large', message: string) {
    super(message);
    this.name = 'MarkdownError';
  }
}

const MAX_SIZE = 10 * 1024 * 1024;
const PUNCTUATION = /[\p{P}\p{S}]/u;

/** **단어(word)**는처럼 기호 뒤에 조사가 붙으면 Markdown 표준으로는 굵어지지 않는다. 한글에서는 흔하므로 굵게 읽는다. */
const koreanStrong: TokenizerAndRendererExtension = {
  name: 'koreanStrong',
  level: 'inline',
  start: (src) => {
    const at = src.indexOf('**');
    return at < 0 ? undefined : at;
  },
  tokenizer(src) {
    const [raw, text] = /^\*\*(?![\s*])((?:`[^`\n]+`|[^*`\n\\])+)\*\*(?!\*)/.exec(src) ?? [];
    if (!raw || /\s$/.test(text) || !(PUNCTUATION.test(text[0]) || PUNCTUATION.test(text.at(-1)!))) return undefined;
    return { type: 'strong', raw, text, tokens: this.lexer.inlineTokens(text) };
  },
};

/** Markdown 파일(.md)을 편집기용 HTML로 바꾼다. Mermaid 도표는 그림으로 그린다. */
export async function importMarkdown(file: string | Blob | ArrayBuffer | Uint8Array): Promise<ImportResult> {
  const text = (typeof file === 'string' ? file : await readText(file)).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const body = text.replace(/^---[ \t]*\n(?:[\s\S]*?\n)?(?:---|\.\.\.)[ \t]*(?:\n|$)/, (all) => (/^[\w-]+[ \t]*:/m.test(all) ? '' : all)); // 문서 정보
  const notes = new Map<string, string>();
  const marked = new Marked({ gfm: true });
  marked.use({ extensions: [koreanStrong, footnoteText(notes), footnoteMark(notes)] });
  // 이 문서는 화면에 붙지 않으므로 스크립트가 실행되거나 그림을 받아 오지 않는다.
  const doc = new DOMParser().parseFromString(marked.parse(body, { async: false }), 'text/html');
  const lost: ImportResult['lost'] = {};
  adapt(doc, lost);
  await drawDiagrams(doc, lost);
  return { html: doc.body.innerHTML.trim(), lost };
}

async function readText(file: Blob | ArrayBuffer | Uint8Array): Promise<string> {
  // 다른 창(iframe)에서 온 객체도 있으므로 instanceof로 구분하지 않는다.
  if (('size' in file ? file.size : file.byteLength) > MAX_SIZE) throw new MarkdownError('too-large', '문서가 너무 큽니다.');
  const bytes = 'arrayBuffer' in file ? new Uint8Array(await file.arrayBuffer()) : ArrayBuffer.isView(file) ? file : new Uint8Array(file);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  if (bytes.includes(0)) throw new MarkdownError('not-text', '글자로 된 파일이 아닙니다.');
  for (const encoding of ['utf-8', 'euc-kr']) {
    try {
      return new TextDecoder(encoding, { fatal: true }).decode(bytes);
    } catch {
      // 예전 메모장에서 저장한 파일일 수 있으므로 다음 방식으로 읽는다.
    }
  }
  throw new MarkdownError('not-text', '글자로 된 파일이 아닙니다.');
}

// ---- 각주 ----

/** [^이름]: 내용. 이어지는 줄은 들여 쓴다. */
const footnoteText = (notes: Map<string, string>): TokenizerAndRendererExtension => ({
  name: 'footnoteText',
  level: 'block',
  start: (src) => /^ {0,3}\[\^/m.exec(src)?.index,
  tokenizer(src) {
    const [raw, name, text] = /^ {0,3}\[\^([^\]\s]+)\]:[ \t]*([^\n]*(?:\n+(?: {2,}|\t)[^\n]*\S[^\n]*)*)(?:\n|$)/.exec(src) ?? [];
    if (!raw) return undefined;
    const html = new Marked().parse(text.replace(/^[ \t]+/gm, ''), { async: false });
    if (!notes.has(name)) notes.set(name, (new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '').trim());
    return { type: 'footnoteText', raw };
  },
  renderer: () => '',
});

/** 본문의 [^이름]. 편집기의 각주는 내용을 속성에 적는다. */
const footnoteMark = (notes: Map<string, string>): TokenizerAndRendererExtension => ({
  name: 'footnoteMark',
  level: 'inline',
  start: (src) => {
    const at = src.indexOf('[^');
    return at < 0 ? undefined : at;
  },
  tokenizer(src) {
    const [raw, name] = /^\[\^([^\]\s]+)\]/.exec(src) ?? [];
    return raw ? { type: 'footnoteMark', raw, name } : undefined;
  },
  renderer(token) {
    const text = notes.get(token.name);
    if (!text) return escape(token.raw);
    // XSS 필터는 속성에 꺾쇠가 있으면 속성을 지울 수 있어 편집기와 같은 방법으로 바꿔 적는다.
    return `<sup data-footnote="${escape(text.replace(/</g, '\\u003c').replace(/>/g, '\\u003e'))}"></sup>`;
  },
});

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---- 편집기에 맞추기 ----

function adapt(doc: Document, lost: ImportResult['lost']) {
  // 편집기의 제목은 네 단계다.
  for (const el of doc.querySelectorAll('h5, h6')) {
    const heading = doc.createElement('h4');
    heading.append(...el.childNodes);
    el.replaceWith(heading);
  }
  // 코드 끝의 줄바꿈은 편집기에서 빈 줄로 보인다.
  for (const code of doc.querySelectorAll('pre > code')) code.textContent = code.textContent!.replace(/\n$/, '');
  // 할 일 목록의 네모
  for (const box of doc.querySelectorAll('input[type="checkbox"]')) {
    box.replaceWith(box.hasAttribute('checked') ? '☑' : '☐');
  }
  // 셀의 정렬은 셀 안의 문단에 적는다.
  for (const cell of doc.querySelectorAll<HTMLElement>('td[align], th[align]')) {
    const p = doc.createElement('p');
    p.style.textAlign = cell.getAttribute('align')!;
    p.append(...cell.childNodes);
    cell.append(p);
    cell.removeAttribute('align');
  }
  // 파일 옆에 있는 그림은 브라우저가 읽을 수 없다.
  for (const image of doc.querySelectorAll('img')) {
    if (/^(https?:\/\/|data:image\/)/i.test(image.getAttribute('src')?.trim() ?? '')) continue;
    lost.images = (lost.images ?? 0) + 1;
    image.replaceWith(image.alt);
  }
  // 다른 파일이나 문서 안을 가리키는 링크는 편집기에서 갈 곳이 없으므로 글자만 남긴다.
  for (const link of doc.querySelectorAll('a[href]')) {
    if (!/^(https?:\/\/|mailto:|tel:)/i.test(link.getAttribute('href')!.trim())) link.replaceWith(...link.childNodes);
  }
}

async function drawDiagrams(doc: Document, lost: ImportResult['lost']) {
  for (const code of doc.querySelectorAll('pre > code.language-mermaid')) {
    try {
      const { src, width, height } = await drawDiagram(code.textContent ?? '');
      const image = doc.createElement('img');
      image.src = src;
      image.alt = '도표';
      image.width = width;
      image.height = height;
      code.parentElement!.replaceWith(image);
    } catch {
      lost.diagrams = (lost.diagrams ?? 0) + 1;
    }
  }
}
