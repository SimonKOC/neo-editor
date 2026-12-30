import { unzipSync } from 'fflate';

export interface ImportResult {
  /** 편집기의 setHTML()에 넣는다. setHTML()이 다시 한 번 걸러 준다. */
  html: string;
  /** 옮기지 못한 항목의 개수. 없으면 빈 객체 */
  lost: Partial<Record<'images' | 'shapes' | 'notes' | 'equations', number>>;
}

export class DocxError extends Error {
  constructor(public code: 'not-docx' | 'too-large' | 'broken', message: string) {
    super(message);
    this.name = 'DocxError';
  }
}

const MAX_UNPACKED = 200 * 1024 * 1024;
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const IMAGE_TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp' };
const SIDES = ['top', 'right', 'bottom', 'left'] as const;

/** Word 문서(.docx)를 편집기용 HTML로 바꾼다. 추적 중인 변경은 적용한 상태로 읽는다. */
export async function importDocx(file: Blob | ArrayBuffer | Uint8Array): Promise<ImportResult> {
  // 다른 창(iframe)에서 온 객체도 있으므로 instanceof로 구분하지 않는다.
  const bytes = 'arrayBuffer' in file ? new Uint8Array(await file.arrayBuffer()) : ArrayBuffer.isView(file) ? file : new Uint8Array(file);
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new DocxError('not-docx', '.docx 파일이 아닙니다. 암호가 걸렸거나 예전 .doc 파일일 수 있습니다.');
  let total = 0;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: ({ name, originalSize }) => {
        if (!name.startsWith('word/') || !/\.(xml|rels|png|jpe?g|gif|bmp|webp)$/i.test(name)) return false;
        // 작은 파일이 풀면 수 GB가 되는 압축 폭탄을 막는다.
        if ((total += originalSize) > MAX_UNPACKED) throw new DocxError('too-large', '문서가 너무 큽니다.');
        return true;
      },
    });
  } catch (error) {
    throw error instanceof DocxError ? error : new DocxError('broken', '파일이 손상되어 열 수 없습니다.');
  }
  if (!files['word/document.xml']) throw new DocxError('not-docx', 'Word 문서가 아닙니다.');
  return new Reader(files).read();
}

type Css = Record<string, string>;
interface Style {
  parent: string | null;
  name: string;
  isDefault: boolean;
  el: Element;
}
interface Paragraph {
  html: string;
  list: { id: string; level: number } | null;
}

class Reader {
  private lost: ImportResult['lost'] = {};
  private styles = new Map<string, Style>();
  private numbering = new Map<string, Map<number, { ordered: boolean; start: number; hidden: boolean; multi: boolean }>>();
  private counters = new Map<string, number[]>();
  private rels = new Map<string, { target: string; external: boolean }>();
  private document: Document;
  private inHeader = false;
  private notes = new Map<string, Map<string, Element>>();

  constructor(private files: Record<string, Uint8Array>) {
    this.document = this.xml('word/document.xml')!;
    for (const rel of this.xml('word/_rels/document.xml.rels')?.documentElement.children ?? []) {
      this.rels.set(rel.getAttribute('Id') ?? '', { target: rel.getAttribute('Target') ?? '', external: rel.getAttribute('TargetMode') === 'External' });
    }
    for (const el of kids(this.xml('word/styles.xml')?.documentElement, 'style')) {
      this.styles.set(attr(el, 'styleId') ?? '', {
        parent: val(kid(el, 'basedOn')),
        name: (val(kid(el, 'name')) ?? '').toLowerCase(),
        isDefault: ['1', 'true'].includes(attr(el, 'default') ?? ''),
        el,
      });
    }
    this.readNumbering();
  }

  read(): ImportResult {
    const html = this.blocks(kid(this.document.documentElement, 'body')!);
    return { html, lost: this.lost };
  }

  private xml(name: string): Document | null {
    const data = this.files[name];
    if (!data) return null;
    const doc = new DOMParser().parseFromString(new TextDecoder().decode(data), 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new DocxError('broken', '파일이 손상되어 열 수 없습니다.');
    return doc;
  }

  private miss(kind: keyof ImportResult['lost']) {
    this.lost[kind] = (this.lost[kind] ?? 0) + 1;
  }

  private readNumbering() {
    const root = this.xml('word/numbering.xml')?.documentElement;
    const abstract = new Map(kids(root, 'abstractNum').map((el) => [attr(el, 'abstractNumId'), el]));
    for (const num of kids(root, 'num')) {
      const levels = new Map<number, { ordered: boolean; start: number; hidden: boolean; multi: boolean }>();
      const read = (el: Element) => {
        const format = val(kid(el, 'numFmt')) ?? 'decimal';
        levels.set(Number(attr(el, 'ilvl')), { ordered: format !== 'bullet', hidden: format === 'none', start: Number(val(kid(el, 'start')) ?? 1), multi: /%\d.*%\d/.test(val(kid(el, 'lvlText')) ?? '') });
      };
      kids(abstract.get(val(kid(num, 'abstractNumId'))), 'lvl').forEach(read);
      for (const override of kids(num, 'lvlOverride')) {
        kids(override, 'lvl').forEach(read);
        const start = val(kid(override, 'startOverride'));
        const level = levels.get(Number(attr(override, 'ilvl')));
        if (start !== null && level) level.start = Number(start);
      }
      this.numbering.set(attr(num, 'numId') ?? '', levels);
    }
  }

  /** 스타일과 그 바탕이 되는 스타일. 바탕이 먼저 온다. */
  private chain(id: string | null): Style[] {
    const out: Style[] = [];
    for (let style = this.styles.get(id ?? ''); style && !out.includes(style); style = this.styles.get(style.parent ?? '')) out.unshift(style);
    return out;
  }

  // ---- 블록 ----

  private blocks(parent: Element): string {
    let out = '';
    const open: { tag: string }[] = [];
    const closeTo = (depth: number) => {
      while (open.length > depth) out += `</li></${open.pop()!.tag}>`;
    };
    /** 이어진 목차 줄을 목차 하나로 바꾼다. 쪽 번호가 있는 줄을 그대로 두면 제목을 고쳤을 때 어긋난다. */
    let inToc = false;
    for (const el of flatten(parent)) {
      const wasToc = inToc;
      inToc = el.localName === 'p' && this.isTocLine(el);
      if (inToc) {
        closeTo(0);
        if (!wasToc) out += '<nav data-toc></nav>';
        continue;
      }
      if (el.localName === 'tbl') {
        closeTo(0);
        out += this.table(el);
      } else if (el.localName === 'p') {
        const { html, list } = this.paragraph(el);
        const level = list && this.numbering.get(list.id)?.get(list.level);
        if (!list || !level || level.hidden) {
          closeTo(0);
          out += html;
          continue;
        }
        const tag = level.ordered ? 'ol' : 'ul';
        const multi = tag === 'ol' && [...this.numbering.get(list.id)!.values()].some((item) => item.multi) ? ' data-numbering="multi"' : '';
        const count = this.count(list.id, list.level, level.start);
        closeTo(list.level + 1);
        if (open.length === list.level + 1 && open.at(-1)!.tag !== tag) closeTo(list.level);
        if (open.length === list.level + 1) out += '</li><li>';
        while (open.length < list.level + 1) {
          const deepest = open.length === list.level;
          out += `<${tag}${multi}${deepest && tag === 'ol' && count > 1 ? ` start="${count}"` : ''}><li>`;
          // 단계를 건너뛴 목록은 중간 단계에 빈 항목이 필요하다.
          if (!deepest) out += '<p><br></p>';
          open.push({ tag });
        }
        out += html;
      } else if (el.localName === 'oMathPara') this.miss('equations');
    }
    closeTo(0);
    return out;
  }

  private isTocLine(el: Element): boolean {
    const style = this.chain(val(kid(kid(el, 'pPr'), 'pStyle'))).at(-1);
    if (/^toc \d$/.test(style?.name ?? '')) return true;
    const content = [...el.children].filter((x) => x.localName !== 'pPr');
    return content.length > 0 && content.every((x) => x.localName === 'hyperlink' && /^oe_h_/.test(attr(x, 'anchor') ?? ''));
  }

  private count(id: string, level: number, start: number): number {
    const counts = this.counters.get(id) ?? [];
    this.counters.set(id, counts);
    counts.length = Math.min(counts.length, level + 1);
    return (counts[level] = counts[level] === undefined ? start : counts[level] + 1);
  }

  private paragraph(el: Element): Paragraph {
    const own = kid(el, 'pPr');
    const styles = this.chain(val(kid(own, 'pStyle')));
    const layers = [...styles.filter((s) => !s.isDefault).map((s) => kid(s.el, 'pPr')), own].filter((x): x is Element => !!x);
    const find = (name: string) => layers.map((layer) => kid(layer, name)).filter(Boolean).at(-1) ?? null;

    // 제목 스타일은 이름이나 개요 수준으로 알 수 있다. 9는 본문이다.
    const outline = val(find('outlineLvl'));
    const named = styles.map((s) => /^heading (\d)$/.exec(s.name)?.[1] ?? (s.name === 'title' ? '1' : null)).filter(Boolean).at(-1);
    const depth = styles.at(-1)?.name === 'toc heading' ? 0 : named ? Number(named) : outline !== null && Number(outline) < 9 ? Number(outline) + 1 : 0;
    const tag = depth ? `h${Math.min(4, depth)}` : 'p';

    const numPr = find('numPr');
    const id = val(kid(numPr, 'numId'));
    const list = id && id !== '0' && !depth ? { id, level: Math.min(8, Number(val(kid(numPr, 'ilvl')) ?? 0)) } : null;

    const css: Css = {};
    const align = { center: 'center', right: 'right', end: 'right', both: 'justify', distribute: 'justify' }[val(find('jc')) ?? ''];
    if (align) css['text-align'] = align;
    const spacing = find('spacing');
    const line = Number(attr(spacing, 'line'));
    if (line && !depth) {
      const rule = attr(spacing, 'lineRule') ?? 'auto';
      if (rule === 'auto') {
        if (line !== 240) css['line-height'] = String(Math.round(line / 2.4) / 100);
      } else css['line-height'] = `${Math.round(line / 15)}px`;
    }
    // 제목의 간격은 스타일마다 정해져 있으므로, 그 문단에 직접 정한 것만 옮긴다.
    const margins = depth ? kid(own, 'spacing') : spacing;
    for (const [side, name] of [['top', 'before'], ['bottom', 'after']]) {
      const value = attr(margins, name);
      if (value === null || ['1', 'true', 'on'].includes(attr(margins, `${name}Autospacing`) ?? '') || (!depth && !Number(value))) continue;
      css[`margin-${side}`] = `${Math.round(Number(value) / 2) / 10}pt`;
    }
    const indent = find('ind');
    const left = Number(attr(indent, 'left') ?? attr(indent, 'start') ?? 0) / 15;
    if (left >= 16 && !list) css['margin-left'] = `${Math.round(left)}px`;

    // 제목 스타일의 글자 모양은 편집기의 제목 모양에 맡긴다.
    const base: Css = {};
    if (!depth) for (const style of styles) if (!style.isDefault) Object.assign(base, runCss(kid(style.el, 'rPr')));
    const all = this.inline(el, base);
    // 옆으로 글이 흐르는 그림은 문단 어디에 있든 문단 앞에 둔다. 그 자리에서 문단을 나누면 글이 끊긴다.
    const isFloat = (piece: { html: string }) => piece.html.startsWith('<img data-align=');
    const pieces = [...all.filter(isFloat), ...all.filter((piece) => !isFloat(piece))];

    const text = pieces.filter((p) => !p.block).map((p) => p.html).join('');
    if (!text && !pieces.length && kid(find('pBdr'), 'bottom')) return { html: '<hr>', list: null };
    const open = `<${tag}${styleAttr(css)}>`;
    if (!pieces.length) return { html: `${open}<br></${tag}>`, list };
    // 편집기에서 이미지는 문단과 나란한 블록이므로 문단을 나눈다.
    let html = '';
    let buffer = '';
    const flush = () => {
      if (buffer.replace(/&nbsp;|<[^>]*>|\s/g, '')) html += `${open}${buffer}</${tag}>`;
      buffer = '';
    };
    const hasImage = pieces.some((p) => p.block);
    for (const piece of pieces) {
      if (!piece.block) buffer += piece.html;
      else {
        flush();
        const place = css['text-align'];
        html += piece.html.replace('<img', !isFloat(piece) && (place === 'center' || place === 'right') ? `<img data-align="${place}"` : '<img');
      }
    }
    if (hasImage) flush();
    else html = `${open}${buffer}</${tag}>`;
    return { html: list && hasImage && html.startsWith('<img') ? `<p><br></p>${html}` : html, list };
  }

  // ---- 글자 ----

  private inline(parent: Element, base: Css): { html: string; block: boolean }[] {
    const out: { html: string; block: boolean }[] = [];
    const text = (html: string) => html && out.push({ html, block: false });
    // 필드(하이퍼링크 등)는 시작, 명령, 결과, 끝이 따로 놓인 run으로 되어 있다.
    const fields: { code: string; result: boolean }[] = [];
    const wrap = (html: string, href: string | null) => (href ? `<a href="${escape(href)}">${html}</a>` : html);

    const walk = (node: Element, css: Css, href: string | null) => {
      for (const el of node.children) {
        switch (el.localName) {
          case 'r': {
            const rPr = kid(el, 'rPr');
            const own = { ...css };
            for (const style of this.chain(val(kid(rPr, 'rStyle')))) if (!style.isDefault) Object.assign(own, runCss(kid(style.el, 'rPr')));
            Object.assign(own, runCss(rPr));
            if (own.hidden === '1') break;
            if (this.inHeader) own.b = ''; // 제목 셀은 원래 굵게 보인다
            run(el, own, href ?? fieldLink());
            break;
          }
          case 'hyperlink': {
            const rel = this.rels.get(el.getAttributeNS(REL, 'id') ?? '');
            const target = rel?.external && /^(https?:|mailto:|tel:)/i.test(rel.target) ? rel.target : null;
            // 링크 모양은 편집기가 정하므로 색과 밑줄을 따로 넣지 않는다.
            walk(el, css, target);
            break;
          }
          case 'ins': case 'moveTo': case 'smartTag': case 'fldSimple': case 'sdtContent': case 'customXml': case 'dir': case 'bdo':
            walk(el, css, href);
            break;
          case 'sdt':
            walk(el, css, href);
            break;
          case 'oMath': case 'oMathPara':
            this.miss('equations');
            break;
        }
      }
    };
    const fieldLink = () => {
      for (const field of fields) {
        const url = field.result && /^\s*HYPERLINK\s+"([^"]+)"/i.exec(field.code)?.[1];
        if (url && /^(https?:|mailto:|tel:)/i.test(url)) return url;
      }
      return null;
    };
    const run = (r: Element, css: Css, href: string | null) => {
      let buffer = '';
      const flush = () => {
        if (buffer) text(wrap(format(buffer, href ? { ...css, color: '', underline: '' } : css), href));
        buffer = '';
      };
      const inCode = () => fields.some((f) => !f.result);
      for (const el of r.children) {
        switch (el.localName) {
          case 't':
            if (!inCode()) buffer += escape(el.textContent ?? '');
            break;
          case 'instrText':
            if (fields.length) fields.at(-1)!.code += el.textContent;
            break;
          case 'fldChar': {
            flush();
            const type = attr(el, 'fldCharType');
            if (type === 'begin') fields.push({ code: '', result: false });
            else if (type === 'separate' && fields.length) {
              fields.at(-1)!.result = true;
              href ??= fieldLink();
            } else if (type === 'end') fields.pop();
            break;
          }
          case 'tab':
            buffer += '\u2003';
            break;
          case 'br':
            if ((attr(el, 'type') ?? 'textWrapping') === 'textWrapping') buffer += '<br>';
            break;
          case 'cr':
            buffer += '<br>';
            break;
          case 'noBreakHyphen':
            buffer += '\u2011';
            break;
          case 'sym': {
            const code = parseInt(attr(el, 'char') ?? '', 16);
            // F000대는 Wingdings 같은 기호 글꼴의 번호라 다른 글꼴에서는 읽을 수 없다.
            if (code) buffer += code >= 0xf000 && code <= 0xf0ff ? '•' : escape(String.fromCodePoint(code));
            break;
          }
          case 'footnoteReference': case 'endnoteReference': {
            const note = this.note(el.localName === 'footnoteReference' ? 'footnote' : 'endnote', attr(el, 'id') ?? '');
            if (!note) {
              this.miss('notes');
              break;
            }
            flush();
            text(`<sup data-footnote="${escape(note.replace(/[<>]/g, (ch) => (ch === '<' ? '\\u003c' : '\\u003e')))}"></sup>`);
            break;
          }
          case 'drawing': case 'pict': case 'object': case 'AlternateContent': {
            flush();
            const html = this.picture(el);
            if (html) out.push({ html, block: true });
            break;
          }
        }
      }
      flush();
    };
    walk(parent, base, null);
    return out;
  }

  /** 각주나 미주의 글. 편집기의 각주는 글자만 담으므로 서식과 그림은 뺀다. */
  private note(kind: 'footnote' | 'endnote', id: string): string {
    let notes = this.notes.get(kind);
    if (!notes) {
      notes = new Map(kids(this.xml(`word/${kind}s.xml`)?.documentElement, kind).map((el) => [attr(el, 'id') ?? '', el]));
      this.notes.set(kind, notes);
    }
    const read = (el: Element): string =>
      flatten(el).map((x) => (x.localName === 't' ? x.textContent : x.localName === 'tab' ? ' ' : x.localName === 'br' || x.localName === 'cr' ? '\n' : ['r', 'hyperlink', 'fldSimple'].includes(x.localName) ? read(x) : '')).join('');
    const el = notes.get(id);
    return el ? flatten(el).filter((x) => x.localName === 'p').map((p) => read(p).trim()).join('\n').trim() : '';
  }

  private picture(el: Element): string | null {
    const all = [...el.getElementsByTagName('*')];
    const blip = all.find((x) => x.localName === 'blip');
    const legacy = all.find((x) => x.localName === 'imagedata');
    const id = blip?.getAttributeNS(REL, 'embed') ?? legacy?.getAttributeNS(REL, 'id');
    if (!id) {
      this.miss('shapes');
      return null;
    }
    const target = this.rels.get(id)?.target ?? '';
    const path = target.startsWith('/') ? target.slice(1) : `word/${target.replace(/^\.\//, '')}`;
    const data = this.files[path];
    const type = IMAGE_TYPES[path.split('.').pop()!.toLowerCase()];
    if (!data || !type) {
      this.miss('images');
      return null;
    }
    const extent = all.find((x) => x.localName === 'extent');
    const size = [Number(extent?.getAttribute('cx')), Number(extent?.getAttribute('cy'))].map((emu) => Math.round(emu / 9525));
    if (!extent) {
      const style = all.find((x) => x.localName === 'shape')?.getAttribute('style') ?? '';
      ['width', 'height'].forEach((name, i) => (size[i] = Math.round(parseFloat(new RegExp(`(?:^|;)${name}:([\\d.]+)pt`).exec(style)?.[1] ?? '0') / 0.75)));
    }
    const alt = all.find((x) => x.localName === 'docPr')?.getAttribute('descr') ?? '';
    const dims = size[0] > 0 && size[1] > 0 ? ` width="${size[0]}" height="${size[1]}"` : '';
    const wrap = all.some((x) => ['wrapSquare', 'wrapTight', 'wrapThrough'].includes(x.localName));
    return `<img${wrap ? ` data-align="wrap-${floatSide(all, size[0])}"` : ''} src="data:${type};base64,${base64(data)}"${alt ? ` alt="${escape(alt)}"` : ''}${dims}>`;
  }

  // ---- 표 ----

  private table(el: Element): string {
    const tblPr = kid(el, 'tblPr');
    const layers = [...this.chain(val(kid(tblPr, 'tblStyle'))).map((s) => kid(s.el, 'tblPr')), tblPr];
    const lines = Object.assign({}, ...layers.map((layer) => borders(kid(layer, 'tblBorders')))) as Record<string, string>;
    const grid = kids(kid(el, 'tblGrid'), 'gridCol').map((col) => Math.round(Number(attr(col, 'w')) / 15) || 0);

    interface Cell { el: Element; col: number; span: number; rows: number; header: boolean }
    const rows: Cell[][] = [];
    const heights: number[] = [];
    const open = new Map<number, Cell>();
    for (const tr of flatten(el).filter((x) => x.localName === 'tr')) {
      const trPr = kid(tr, 'trPr');
      if (kid(trPr, 'del')) continue;
      const header = !!kid(trPr, 'tblHeader') && !off(kid(trPr, 'tblHeader'));
      const row: Cell[] = [];
      let col = Number(val(kid(trPr, 'gridBefore')) ?? 0);
      for (const tc of flatten(tr).filter((x) => x.localName === 'tc')) {
        const tcPr = kid(tc, 'tcPr');
        const span = Math.max(1, Number(val(kid(tcPr, 'gridSpan')) ?? 1));
        const merge = kid(tcPr, 'vMerge');
        const above = open.get(col);
        if (merge && val(merge) !== 'restart' && above) above.rows++;
        else {
          const cell = { el: tc, col, span, rows: 1, header };
          row.push(cell);
          if (merge) open.set(col, cell);
          else open.delete(col);
        }
        col += span;
      }
      rows.push(row);
      heights.push(Math.round(Number(val(kid(trPr, 'trHeight')) ?? 0) / 15) || 0);
    }
    if (!rows.some((row) => row.length)) return '';
    const columns = Math.max(...rows.flat().map((c) => c.col + c.span));

    const body = rows.map((row, r) => {
      const cells = row.map((cell) => {
        const tcPr = kid(cell.el, 'tcPr');
        const own = borders(kid(tcPr, 'tcBorders'));
        const edge = { top: r === 0, bottom: r + cell.rows >= rows.length, left: cell.col === 0, right: cell.col + cell.span >= columns };
        const css: Css = {};
        for (const side of SIDES) {
          const inside = side === 'top' || side === 'bottom' ? 'insideH' : 'insideV';
          css[`border-${side}`] = own[side] ?? lines[edge[side] ? side : inside] ?? 'none';
        }
        const fill = attr(kid(tcPr, 'shd'), 'fill');
        if (fill && /^[\da-f]{6}$/i.test(fill)) css['background-color'] = `#${fill.toLowerCase()}`;
        const vertical = { center: 'middle', bottom: 'bottom' }[val(kid(tcPr, 'vAlign')) ?? ''];
        if (vertical) css['vertical-align'] = vertical;
        const widths = grid.slice(cell.col, cell.col + cell.span);
        const attrs = [
          cell.span > 1 ? ` colspan="${cell.span}"` : '',
          cell.rows > 1 ? ` rowspan="${cell.rows}"` : '',
          widths.length === cell.span && widths.every(Boolean) ? ` colwidth="${widths.join(',')}"` : '',
        ].join('');
        const tag = cell.header ? 'th' : 'td';
        const outer = this.inHeader;
        this.inHeader = cell.header;
        const content = this.blocks(cell.el) || '<p><br></p>';
        this.inHeader = outer;
        return `<${tag}${attrs}${styleAttr(css)}>${content}</${tag}>`;
      });
      return `<tr${heights[r] ? ` style="height: ${heights[r]}px"` : ''}>${cells.join('')}</tr>`;
    });
    const place = layers.map((layer) => val(kid(layer, 'jc'))).filter(Boolean).at(-1);
    const margin = place === 'center' ? 'auto' : place === 'right' || place === 'end' ? '0' : null;
    return `<table${margin ? ` style="margin-left: auto; margin-right: ${margin}"` : ''}><tbody>${body.join('')}</tbody></table>`;
  }
}

// ---- 도우미 ----

/** 글이 흐르는 그림이 놓인 쪽. 위치를 숫자로 정했으면 그림의 가운데가 본문의 어느 쪽인지 본다. */
function floatSide(all: Element[], width: number): 'left' | 'right' {
  const position = all.find((x) => x.localName === 'positionH');
  const align = kid(position, 'align')?.textContent?.trim();
  if (align) return align === 'right' || align === 'outside' ? 'right' : 'left';
  const offset = Number(kid(position, 'posOffset')?.textContent ?? 0) / 9525;
  return offset + width / 2 > 320 ? 'right' : 'left';
}

const kids = (el: Element | null | undefined, name: string) => [...(el?.children ?? [])].filter((x) => x.localName === name);
const kid = (el: Element | null | undefined, name: string) => kids(el, name)[0] ?? null;
/** 만든 프로그램에 따라 네임스페이스가 다르므로 이름만 본다. */
function attr(el: Element | null | undefined, name: string): string | null {
  for (const a of el?.attributes ?? []) if (a.localName === name) return a.value;
  return null;
}
const val = (el: Element | null | undefined) => attr(el, 'val');
const off = (el: Element | null) => ['0', 'false', 'none', 'off'].includes(val(el) ?? '');

/** 콘텐츠 컨트롤, 변경 기록 등으로 감싼 내용을 펼친다. 삭제된 내용은 뺀다. */
function flatten(parent: Element): Element[] {
  return [...parent.children].flatMap((el) =>
    ['sdt', 'sdtContent', 'ins', 'moveTo', 'customXml', 'smartTag'].includes(el.localName) ? flatten(el) : [el],
  );
}

function runCss(rPr: Element | null): Css {
  const css: Css = {};
  if (!rPr) return css;
  const flag = (name: string, key = name) => {
    const el = kid(rPr, name);
    if (el) css[key] = off(el) ? '' : '1';
  };
  flag('b');
  flag('i');
  flag('strike');
  flag('dstrike', 'strike');
  flag('u', 'underline');
  flag('vanish', 'hidden');
  const position = val(kid(rPr, 'vertAlign'));
  if (position) css.position = position;
  const color = val(kid(rPr, 'color'));
  if (color) css.color = /^[\da-f]{6}$/i.test(color) && color !== '000000' ? `#${color.toLowerCase()}` : '';
  const highlight = val(kid(rPr, 'highlight'));
  const fill = attr(kid(rPr, 'shd'), 'fill');
  if (highlight) css.background = HIGHLIGHT[highlight] ?? '';
  else if (fill) css.background = /^[\da-f]{6}$/i.test(fill) ? `#${fill.toLowerCase()}` : '';
  const size = Number(val(kid(rPr, 'sz')));
  if (size) css.size = `${size / 2}pt`;
  const spacing = Number(val(kid(rPr, 'spacing')));
  if (spacing) css.spacing = `${Math.round(spacing / 1.5) / 10}px`;
  const fonts = kid(rPr, 'rFonts');
  const font = attr(fonts, 'eastAsia') ?? attr(fonts, 'ascii') ?? attr(fonts, 'hAnsi');
  if (font) css.font = font;
  return css;
}

const HIGHLIGHT: Record<string, string> = {
  yellow: '#ffff00', green: '#00ff00', cyan: '#00ffff', magenta: '#ff00ff', blue: '#0000ff', red: '#ff0000', darkBlue: '#000080', darkCyan: '#008080',
  darkGreen: '#008000', darkMagenta: '#800080', darkRed: '#800000', darkYellow: '#808000', darkGray: '#808080', lightGray: '#c0c0c0', black: '#000000', white: '#ffffff',
};

function format(html: string, css: Css): string {
  const style: Css = {};
  if (css.color) style.color = css.color;
  if (css.background) style['background-color'] = css.background;
  if (css.size) style['font-size'] = css.size;
  if (css.spacing) style['letter-spacing'] = css.spacing;
  if (css.font) style['font-family'] = `'${css.font.replace(/[^\p{L}\p{N} _.-]/gu, '')}'`;
  let out = html;
  if (css.position === 'superscript') out = `<sup>${out}</sup>`;
  if (css.position === 'subscript') out = `<sub>${out}</sub>`;
  if (css.strike) out = `<s>${out}</s>`;
  if (css.underline) out = `<u>${out}</u>`;
  if (css.i) out = `<em>${out}</em>`;
  if (css.b) out = `<strong>${out}</strong>`;
  return Object.keys(style).length ? `<span${styleAttr(style)}>${out}</span>` : out;
}

function borders(el: Element | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of el?.children ?? []) {
    const name = { start: 'left', end: 'right' }[line.localName] ?? line.localName;
    const kind = val(line) ?? 'none';
    if (kind === 'none' || kind === 'nil') {
      out[name] = 'none';
      continue;
    }
    const style = /dash/i.test(kind) ? 'dashed' : /^dot/i.test(kind) ? 'dotted' : kind === 'double' ? 'double' : 'solid';
    const color = attr(line, 'color') ?? '';
    // 이중선은 선 하나의 두께가 적혀 있으므로 사이까지 더해 세 배로 한다.
    const size = Number(attr(line, 'sz') ?? 4) / 6;
    const width = style === 'double' ? Math.max(3, Math.min(6, Math.round(size * 3))) : Math.max(1, Math.min(6, Math.round(size)));
    out[name] = `${width}px ${style} #${/^[\da-f]{6}$/i.test(color) ? color.toLowerCase() : '000000'}`;
  }
  return out;
}

const styleAttr = (css: Css) => {
  const text = Object.entries(css).map(([k, v]) => `${k}: ${v}`).join('; ');
  return text ? ` style="${escape(text)}"` : '';
};
/** 연속 공백은 브라우저가 하나로 합치므로 nbsp로 남긴다. */
function escape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/ {2,}/g, (s) => '\u00a0'.repeat(s.length - 1) + ' ');
}
function base64(data: Uint8Array): string {
  let text = '';
  for (let i = 0; i < data.length; i += 0x8000) text += String.fromCharCode(...data.subarray(i, i + 0x8000));
  return btoa(text);
}
