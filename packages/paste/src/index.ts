import { parseStyle } from '@neo-editor/email';
import { extractRtfImages } from './rtf';

export { isMarkdown } from './markdown';

export type OfficeSource = 'word' | 'excel' | 'hwp';

export interface PasteResult {
  html: string;
  /** 오피스 프로그램이 아니면 null이고 html은 원본 그대로다. */
  source: OfficeSource | null;
  /** 브라우저가 읽을 수 없어 빠진 그림 수 */
  lostImages: number;
}

type Css = Map<string, string>;
interface TextStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  script?: 'sup' | 'sub';
  color?: string;
  background?: string;
  size?: string;
  family?: string;
  href?: string;
}
interface ListItem {
  level: number;
  ordered: boolean;
  /** 1.1.처럼 위 단계의 번호까지 적은 목록 */
  multi: boolean;
  start: number;
  id: string;
}

const HEADING = /^H[1-6]$/;
const BLOCKS = 'p,h1,h2,h3,h4,h5,h6,div,table,ul,ol,blockquote,pre,hr';

/** Word, Excel, 한글에서 복사한 HTML을 편집기가 쓰는 단순한 HTML로 다시 만든다. */
export function cleanOfficeHTML(html: string, rtf = ''): PasteResult {
  const source = detect(html);
  if (!source) return { html, source, lostImages: 0 };
  const converter = new Converter(new DOMParser().parseFromString(html, 'text/html'), source, rtf);
  return { html: converter.run(), source, lostImages: converter.lostImages };
}

function detect(html: string): OfficeSource | null {
  if (/content=["']?(Hancom|Haansoft)|class=["']?HStyle\d/i.test(html)) return 'hwp';
  if (/schemas-microsoft-com:office:excel|content=["']?Microsoft Excel/i.test(html)) return 'excel';
  if (/schemas-microsoft-com:office:word|content=["']?Microsoft Word|class=["']?Mso/i.test(html)) return 'word';
  return null;
}

class Converter {
  lostImages = 0;
  private readonly rules = new Map<string, Css>();
  private readonly cssCache = new Map<Element, Css>();
  private readonly images = new Map<Element, string | null>();
  /** Word 각주와 미주의 글. 본문의 번호가 #_ftn1처럼 가리킨다. */
  private readonly notes = new Map<string, string>();
  private readonly out = document.implementation.createHTMLDocument('');

  constructor(
    private readonly doc: Document,
    private readonly source: OfficeSource,
    rtf: string,
  ) {
    for (const style of doc.querySelectorAll('style')) this.readRules(style.textContent ?? '');
    for (const note of doc.querySelectorAll('div[id^="ftn"], div[id^="edn"]')) {
      note.querySelectorAll('a[name^="_ftn"], a[name^="_edn"]').forEach((el) => el.remove());
      const lines = [...(note.querySelector('p') ? note.querySelectorAll('p') : [note])];
      this.notes.set(`#_${note.id}`, lines.map((line) => line.textContent!.replace(/\s+/g, ' ').trim()).join('\n').trim());
      const list = note.parentElement!;
      (/mso-element:\s*(foot|end)note-list/i.test(list.getAttribute('style') ?? '') ? list : note).setAttribute('style', 'display: none');
    }
    const local = [...doc.querySelectorAll('img')].filter((img) => !/^(data:image|https?:)/i.test(img.getAttribute('src') ?? ''));
    const found = local.length ? extractRtfImages(rtf) : [];
    // 개수가 다르면 어느 그림인지 알 수 없다. 엉뚱한 그림을 넣느니 뺀다.
    local.forEach((img, i) => this.images.set(img, found.length === local.length ? found[i] : null));
  }

  run(): string {
    const root = this.out.createElement('div');
    this.blocks(this.doc.body, root, {});
    return root.innerHTML;
  }

  private readRules(text: string) {
    const css = text.replace(/<!--|-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const style = parseStyle(body);
      for (const selector of selectors.split(',').map((s) => s.trim().toLowerCase())) {
        if (/^[a-z][a-z\d]*$|^[a-z\d]*\.[\w-]+$/.test(selector)) this.rules.set(selector, new Map([...(this.rules.get(selector) ?? []), ...style]));
      }
    }
  }

  /** 이 요소에 직접 적용되는 스타일 (상속 제외) */
  private css(el: Element): Css {
    let css = this.cssCache.get(el);
    if (!css) {
      const tag = el.tagName.toLowerCase();
      const names = [...el.classList].map((c) => c.toLowerCase());
      const keys = [tag, ...names.map((c) => `.${c}`), ...names.map((c) => `${tag}.${c}`)];
      css = new Map([...keys.flatMap((key) => [...(this.rules.get(key) ?? [])]), ...parseStyle(el.getAttribute('style'))]);
      this.cssCache.set(el, css);
    }
    return css;
  }

  private skip(node: Node): boolean {
    if (node.nodeType === 3) return false;
    if (node.nodeType !== 1) return true;
    const el = node as Element;
    if (/^(STYLE|SCRIPT|META|LINK|TITLE|XML)$/.test(el.tagName) || /^[VW]:/.test(el.tagName)) return true;
    if (el.classList.contains('hnc_page_break')) return true;
    const css = this.css(el);
    return css.get('display') === 'none' || css.get('mso-hide') === 'all' || /ignore/i.test(css.get('mso-list') ?? '');
  }

  /** 블록을 만들고, 블록 밖에 놓인 글은 문단으로 묶는다. */
  private blocks(parent: Element, target: Element, inherited: TextStyle, align?: string) {
    const lists: { el: Element; item: ListItem }[] = [];
    let loose: Element | null = null;
    for (const node of parent.childNodes) {
      if (this.skip(node)) continue;
      const el = node as Element;
      const isBlock = node.nodeType === 1 && (el.matches(BLOCKS) || el.querySelector(BLOCKS) !== null);
      if (!isBlock) {
        if (!loose && !node.textContent?.trim() && !(node.nodeType === 1 && el.matches('br,img') ) && !(node.nodeType === 1 && el.querySelector('img'))) continue;
        if (!loose) {
          loose = this.out.createElement('p');
          if (align) loose.setAttribute('style', `text-align: ${align}`);
          target.append(loose);
          lists.length = 0;
        }
        this.inline(node, loose, inherited);
        continue;
      }
      if (loose) this.finish(loose);
      loose = null;
      const text = this.textStyle(el, inherited);
      const item = el.tagName === 'P' || HEADING.test(el.tagName) || el.tagName === 'DIV' ? this.listItem(el) : null;
      if (item) {
        this.addListItem(lists, item, target).append(this.paragraph(el, 'p', text, false));
        continue;
      }
      lists.length = 0;
      if (el.tagName === 'P' || HEADING.test(el.tagName)) {
        const tag = HEADING.test(el.tagName) ? `h${Math.min(4, Number(el.tagName[1]))}` : 'p';
        const block = this.paragraph(el, tag, text, true, align);
        // 문단 안의 그림은 편집기에서 독립된 블록이므로 문단 밖으로 꺼낸다.
        const images = [...block.querySelectorAll('img')];
        images.forEach((img) => img.remove());
        if (!images.length || block.textContent?.trim()) target.append(block);
        target.append(...images);
      } else if (el.tagName === 'TABLE') {
        target.append(this.table(el as HTMLTableElement, text));
      } else if (el.tagName === 'UL' || el.tagName === 'OL') {
        const list = this.out.createElement(el.tagName);
        for (const li of [...el.children]) {
          // Word와 Outlook은 안쪽 목록을 <li> 밖에 두기도 한다. 앞 항목의 안쪽 목록으로 넣는다.
          if (li.tagName === 'UL' || li.tagName === 'OL') {
            const box = this.doc.createElement('li');
            li.replaceWith(box);
            box.append(li);
            this.blocks(box, list.lastElementChild ?? list.appendChild(this.out.createElement('li')), text);
            continue;
          }
          const copy = this.out.createElement('li');
          this.blocks(li, copy, this.textStyle(li, text));
          list.append(copy);
        }
        target.append(list);
      } else if (el.tagName === 'HR') {
        target.append(this.out.createElement('hr'));
      } else {
        this.blocks(el, target, text, align);
      }
    }
    if (loose) this.finish(loose);
  }

  private paragraph(el: Element, tag: string, text: TextStyle, indent: boolean, fallbackAlign?: string): Element {
    const css = this.css(el);
    const block = this.out.createElement(tag);
    const style: string[] = [];
    const align = (css.get('text-align') ?? el.getAttribute('align') ?? fallbackAlign ?? '').toLowerCase();
    // 양쪽 정렬은 한글과 Word의 기본값이라 그대로 옮기면 모든 문단에 붙는다. 왼쪽 정렬로 둔다.
    if (align === 'center' || align === 'right') style.push(`text-align: ${align}`);
    const line = /^([\d.]+)(%?)$/.exec(css.get('line-height') ?? '');
    const ratio = line ? Number(line[1]) / (line[2] ? 100 : 1) : 0;
    if (ratio && Math.abs(ratio - 1.6) > 0.05) style.push(`line-height: ${Math.round(ratio * 100) / 100}`);
    const left = indent ? toPx(css.get('margin-left')) : 0;
    if (left >= 16) style.push(`margin-left: ${Math.max(1, Math.round(left / 32)) * 32}px`);
    if (style.length) block.setAttribute('style', style.join('; '));
    // 제목은 원래 굵으므로 굵게 표시를 겹치지 않는다.
    const base = tag === 'p' ? text : { ...text, bold: false };
    for (const child of el.childNodes) this.inline(child, block, base);
    this.finish(block);
    return block;
  }

  /** 앞뒤의 의미 없는 공백을 지우고, 빈칸뿐인 문단은 빈 문단으로 만든다. */
  private finish(block: Element) {
    if (!block.textContent?.trim() && !block.querySelector('img,br,sup')) return block.replaceChildren();
    const texts: Text[] = [];
    const walker = this.out.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) texts.push(walker.currentNode as Text);
    if (texts[0]) texts[0].data = texts[0].data.replace(/^ +/, '');
    const last = texts.at(-1);
    if (last) last.data = last.data.replace(/ +$/, '');
  }

  private inline(node: Node, target: Element, inherited: TextStyle) {
    if (this.skip(node)) return;
    if (node.nodeType === 3) {
      // 원본 소스의 줄바꿈은 공백 하나와 같다. nbsp는 그대로 둔다.
      const text = (node.textContent ?? '').replace(/[ \t\r\n]+/g, ' ');
      if (text && !(text === ' ' && !target.hasChildNodes())) target.append(this.wrap(text, inherited));
      return;
    }
    const el = node as Element;
    const note = el.tagName === 'A' && this.notes.get(el.getAttribute('href') ?? '');
    if (note) {
      const ref = this.out.createElement('sup');
      ref.setAttribute('data-footnote', note.replace(/[<>]/g, (ch) => (ch === '<' ? '\\u003c' : '\\u003e')));
      target.append(ref);
    } else if (el.tagName === 'BR') target.append(this.out.createElement('br'));
    else if (el.tagName === 'IMG') this.image(el, target);
    else if (el.tagName === 'O:P' && !el.textContent?.trim()) return;
    else {
      const text = this.textStyle(el, inherited);
      for (const child of el.childNodes) this.inline(child, target, text);
    }
  }

  private image(el: Element, target: Element) {
    const src = this.images.has(el) ? this.images.get(el) : el.getAttribute('src');
    if (!src) {
      this.lostImages++;
      return;
    }
    const img = this.out.createElement('img');
    img.setAttribute('src', src);
    for (const name of ['alt', 'width', 'height']) {
      const value = el.getAttribute(name) ?? (name === 'alt' ? '' : String(Math.round(toPx(this.css(el).get(name))) || ''));
      if (value) img.setAttribute(name, value);
    }
    target.append(img);
  }

  private textStyle(el: Element, inherited: TextStyle): TextStyle {
    const css = this.css(el);
    const style = { ...inherited };
    const tag = el.tagName;
    if (tag === 'B' || tag === 'STRONG') style.bold = true;
    if (tag === 'I' || tag === 'EM') style.italic = true;
    if (tag === 'U') style.underline = true;
    if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') style.strike = true;
    if (tag === 'SUP') style.script = 'sup';
    if (tag === 'SUB') style.script = 'sub';
    if (tag === 'A') {
      const href = el.getAttribute('href') ?? '';
      if (/^(https?:|mailto:|tel:)/i.test(href)) style.href = href;
    }
    const weight = css.get('font-weight');
    if (weight) style.bold = weight === 'bold' || Number(weight) >= 600;
    const slant = css.get('font-style');
    if (slant) style.italic = slant === 'italic' || slant === 'oblique';
    const line = css.get('text-decoration') ?? css.get('text-decoration-line');
    if (line) {
      style.underline = line.includes('underline') || (line !== 'none' && style.underline);
      style.strike = line.includes('line-through') || (line !== 'none' && style.strike);
    }
    const vertical = css.get('vertical-align');
    if (vertical === 'super') style.script = 'sup';
    if (vertical === 'sub') style.script = 'sub';
    const color = css.get('color') ?? el.getAttribute('color');
    if (color) style.color = isBlack(color) ? undefined : color;
    // 셀과 문단의 배경은 글자 배경이 아니다.
    if (/^(SPAN|FONT|B|I|U|A)$/.test(tag)) {
      const background = backgroundOf(css) ?? css.get('mso-highlight');
      if (background) style.background = background;
    }
    const size = toPx(css.get('font-size'));
    if (size) style.size = `${Math.round(size * 7.5) / 10}pt`;
    const family = css.get('font-family') ?? el.getAttribute('face');
    if (family) style.family = fontFamily(family);
    return style;
  }

  private wrap(text: string, style: TextStyle): Node {
    let node: Node = this.out.createTextNode(text);
    const within = (tag: string) => {
      const el = this.out.createElement(tag);
      el.append(node);
      node = el;
      return el;
    };
    const css = [
      style.color && `color: ${style.color}`,
      style.background && `background-color: ${style.background}`,
      style.size && `font-size: ${style.size}`,
      style.family && `font-family: ${style.family}`,
    ].filter(Boolean);
    if (style.script) within(style.script);
    if (style.strike) within('s');
    if (style.underline && !style.href) within('u');
    if (style.italic) within('em');
    if (style.bold) within('strong');
    if (css.length) within('span').setAttribute('style', css.join('; '));
    if (style.href) within('a').setAttribute('href', style.href);
    return node;
  }

  /** Word 목록은 ul/ol이 아니라 mso-list 스타일과 글자로 된 번호로 저장된다. */
  private listItem(el: Element): ListItem | null {
    const match = /(l\d+)\s+level(\d+)(?:\s+(lfo\d+))?/i.exec(this.css(el).get('mso-list') ?? '');
    if (!match) return null;
    const marker = [...el.querySelectorAll('span')].find((span) => /ignore/i.test(this.css(span).get('mso-list') ?? ''));
    const text = (marker?.textContent ?? '').replace(/[\s\u00a0]+/g, '');
    // Wingdings 글머리는 'l', 'o', '§' 같은 글자로 온다. 글자 번호는 뒤에 기호가 있을 때만 번호로 본다.
    const ordered = /^\(?[a-z가-힣]{1,5}[.)]/i.test(text) || /^\(?\d+(\.\d+)*[.)]?$/.test(text) || /^[①-⑳]/.test(text);
    const last = Number(/(\d+)[.)]?$/.exec(text)?.[1]) || 1; // 1.2는 안쪽 목록의 2번
    return { level: Number(match[2]), ordered, multi: /^\d+\.\d/.test(text), start: last, id: match[1] + (match[3] ?? '') };
  }

  private addListItem(stack: { el: Element; item: ListItem }[], item: ListItem, target: Element): Element {
    while (stack.length > item.level) stack.pop();
    const top = stack.at(-1);
    // 같은 단계에서 목록 종류가 바뀌면 새 목록을 시작한다.
    if (top && stack.length === item.level && (top.item.ordered !== item.ordered || (item.level === 1 && top.item.id !== item.id))) stack.pop();
    if (stack.length < item.level) {
      // 단계를 건너뛰어도(1 -> 3) 한 단계만 들어간다.
      const list = this.out.createElement(item.ordered ? 'ol' : 'ul');
      if (item.ordered && item.start > 1) list.setAttribute('start', String(item.start));
      (stack.at(-1)?.el.lastElementChild ?? target).append(list);
      stack.push({ el: list, item });
    }
    // 첫 단계는 1.뿐이라 안쪽 번호를 보고서야 알 수 있다.
    if (item.multi) for (const { el } of stack) if (el.tagName === 'OL') el.setAttribute('data-numbering', 'multi');
    const li = this.out.createElement('li');
    stack.at(-1)!.el.append(li);
    return li;
  }

  private table(table: HTMLTableElement, text: TextStyle): Element {
    const rows = [...table.rows].filter((row) => row.closest('table') === table && !this.skip(row));
    const widths: number[] = [];
    for (const col of table.querySelectorAll('col')) {
      const width = Number(col.getAttribute('width')) || toPx(this.css(col).get('width'));
      for (let i = 0; i < (Number(col.getAttribute('span')) || 1); i++) widths.push(width);
    }
    const placed: { cell: HTMLTableCellElement; col: number }[][] = [];
    const busy: number[] = [];
    for (const row of rows) {
      const line: { cell: HTMLTableCellElement; col: number }[] = [];
      const used = new Map<number, number>();
      let col = 0;
      for (const cell of row.cells) {
        while (busy[col] > 0) col++;
        line.push({ cell, col });
        const width = Number(cell.getAttribute('width')) || toPx(this.css(cell).get('width'));
        for (let i = 0; i < cell.colSpan; i++) {
          used.set(col + i, cell.rowSpan);
          if (cell.colSpan === 1) widths[col] ||= width;
          else widths[col + i] ??= 0;
        }
        col += cell.colSpan;
      }
      for (let i = 0; i < widths.length; i++) busy[i] = used.has(i) ? used.get(i)! - 1 : Math.max(0, (busy[i] ?? 0) - 1);
      placed.push(line);
    }

    const out = this.out.createElement('table');
    const css = this.css(table);
    const place = css.get('margin-left') === 'auto' && css.get('margin-right') === 'auto' ? 'center' : (table.getAttribute('align') ?? table.parentElement?.closest('div[align]')?.getAttribute('align'))?.toLowerCase();
    if (place === 'center' || place === 'right') out.setAttribute('style', `margin-left: auto; margin-right: ${place === 'center' ? 'auto' : '0'}`);
    const body = this.out.createElement('tbody');
    out.append(body);
    for (const [r, line] of placed.entries()) {
      const tr = this.out.createElement('tr');
      // Word와 Excel은 모든 행에 높이를 적는다. 한 줄 높이면 정하지 않은 것과 같으므로 옮기지 않는다.
      const height = Math.round(toPx(this.css(rows[r]).get('height')) || Number(rows[r].getAttribute('height')) || 0);
      if (height >= 40) tr.style.height = `${height}px`;
      for (const { cell, col } of line) {
        const css = this.css(cell);
        const td = this.out.createElement(cell.tagName === 'TH' ? 'th' : 'td');
        if (cell.colSpan > 1) td.setAttribute('colspan', String(cell.colSpan));
        if (cell.rowSpan > 1) td.setAttribute('rowspan', String(cell.rowSpan));
        const own = widths.slice(col, col + cell.colSpan).map((w) => Math.max(32, Math.round(w)));
        if (widths.slice(col, col + cell.colSpan).every(Boolean)) td.setAttribute('colwidth', own.join(','));
        const style = this.borders(css);
        const background = backgroundOf(css) ?? cell.getAttribute('bgcolor');
        if (background) style.push(`background-color: ${background}`);
        const vertical = css.get('vertical-align') ?? cell.getAttribute('valign') ?? (this.source === 'excel' ? 'bottom' : 'top');
        if (vertical === 'middle' || vertical === 'bottom') style.push(`vertical-align: ${vertical}`);
        td.setAttribute('style', style.join('; '));
        const align = (cell.getAttribute('align') ?? css.get('text-align') ?? '').toLowerCase();
        this.blocks(cell, td, this.textStyle(cell, text), align === 'center' || align === 'right' ? align : undefined);
        if (!td.hasChildNodes()) td.append(this.out.createElement('p'));
        tr.append(td);
      }
      if (tr.hasChildNodes()) body.append(tr);
    }
    return out;
  }

  private borders(css: Css): string[] {
    const sides = ['top', 'right', 'bottom', 'left'];
    const all = css.get('border');
    return sides.map((side) => `border-${side}: ${borderLine(css.get(`border-${side}`) ?? all)}`);
  }
}

/** 순서와 단위가 제각각인 테두리를 '1px solid #000000' 형태로 맞춘다. */
function borderLine(value: string | undefined): string {
  const tokens = (value ?? 'none').match(/[a-z-]+\([^)]*\)|\S+/gi) ?? [];
  const style = tokens.find((t) => /^(none|hidden|solid|dashed|dotted|double|dash|dot|groove|ridge|inset|outset|hairline)/i.test(t))?.toLowerCase();
  if (!style || style === 'none' || style === 'hidden') return 'none';
  const width = tokens.find((t) => /^[\d.]+(pt|px)$/i.test(t));
  const color = tokens.find((t) => t.toLowerCase() !== style && t !== width && !/^(thin|medium|thick)$/i.test(t));
  const line = style.startsWith('dash') ? 'dashed' : style.startsWith('dot') ? 'dotted' : style === 'double' ? 'double' : 'solid';
  return `${Math.max(line === 'double' ? 3 : 1, Math.round(toPx(width ?? '1px')))}px ${line} ${!color || /^(windowtext|auto)$/i.test(color) ? '#000000' : color}`;
}

function backgroundOf(css: Css): string | undefined {
  const value = css.get('background-color') ?? css.get('background');
  const color = value?.match(/#[\da-f]{3,8}\b|(?:rgb|hsl)a?\([^)]*\)|^[a-z]+/i)?.[0];
  return color && !/^(none|transparent|auto|window|white|url)$/i.test(color) && !/^#f{3,6}$/i.test(color) ? color : undefined;
}

function isBlack(color: string): boolean {
  return /^(windowtext|black|auto|inherit|#0{3}|#0{6}|rgb\(0, ?0, ?0\))$/i.test(color.trim());
}

function fontFamily(value: string): string | undefined {
  const names = value.split(',').map((n) => n.replace(/["']/g, '').trim()).filter((n) => n && !n.startsWith('+') && n.length < 60);
  const first = names[0];
  if (!first || /^(symbol|wingdings|inherit)/i.test(first)) return undefined;
  const generic = /바탕|명조|궁서|batang|gungsuh|times|serif$/i.test(first) && !/sans/i.test(first) ? 'serif' : 'sans-serif';
  return `'${first.replace(/[^\p{L}\p{N} ._-]/gu, '')}', ${generic}`;
}

function toPx(value: string | undefined): number {
  const match = /^(-?[\d.]+)(px|pt|cm|mm|in)?$/i.exec(value?.trim() ?? '');
  if (!match) return 0;
  const unit = { px: 1, pt: 96 / 72, cm: 96 / 2.54, mm: 96 / 25.4, in: 96 }[(match[2] ?? 'px').toLowerCase()]!;
  return Number(match[1]) * unit;
}
