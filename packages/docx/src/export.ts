import { replaceVideos, toHex } from '@neo-editor/email';
import {
  AlignmentType, Bookmark, BorderStyle, Document, ExternalHyperlink, FootnoteReferenceRun, HeadingLevel, HeightRule, HorizontalPositionAlign, HorizontalPositionRelativeFrom, ImageRun, InternalHyperlink, LevelFormat, LineRuleType, Packer,
  Paragraph, ShadingType, Table, TableCell, TableLayoutType, TableRow, TextRun, TextWrappingSide, TextWrappingType, VerticalAlign,
  VerticalPositionRelativeFrom, WidthType,
  type IParagraphOptions, type IRunOptions,
} from 'docx';

export interface ExportOptions {
  title?: string;
  /**
   * 주소로 된 이미지를 가져온다. 기본은 fetch이며, 다른 사이트의 이미지는 그 사이트가 허용해야 읽을 수 있다.
   * null을 돌려주면 대체 텍스트만 넣는다.
   */
  loadImage?: (url: string) => Promise<Uint8Array | null>;
}

type Block = Paragraph | Table;
type Inline = TextRun | FootnoteReferenceRun | ExternalHyperlink | InternalHyperlink | Bookmark;
type Run = { -readonly [K in keyof IRunOptions]: IRunOptions[K] };
type Para = { -readonly [K in keyof IParagraphOptions]: IParagraphOptions[K] };
interface Context {
  /** 왼쪽 들여쓰기(px) */
  left: number;
  quote: boolean;
  /** 쓸 수 있는 너비(px) */
  width: number;
  /** 목록 단계. 목록 밖은 -1 */
  level: number;
  run: Run;
  /** 1.1.처럼 매기는 목록 안이면 그 번호 정의 */
  multi?: string;
}

/** Word의 책갈피 이름에는 -를 쓸 수 없다. */
const bookmark = (id: string) => id.replace(/[^\p{L}\p{N}_]/gu, '_').slice(0, 40);
/** 메일이나 화면의 pt를 Word의 단위(1/20pt)로 바꾼다. */
const twentieths = (margin: string) => (/^[\d.]+pt$/.test(margin) ? Math.round(parseFloat(margin) * 20) : undefined);

const FONT = '맑은 고딕';
const PAGE = { width: 11906, height: 16838, margin: 1134 }; // A4, 여백 20mm
const TWIP = 15; // 1px
const EMU = 9525; // 1px
const LIST_STEP = 28;
const TEXT_WIDTH = (PAGE.width - PAGE.margin * 2) / TWIP;
const HEADINGS: Record<string, { level: (typeof HeadingLevel)[keyof typeof HeadingLevel]; px: number }> = {
  H1: { level: HeadingLevel.HEADING_1, px: 28 },
  H2: { level: HeadingLevel.HEADING_2, px: 22 },
  H3: { level: HeadingLevel.HEADING_3, px: 18 },
  H4: { level: HeadingLevel.HEADING_4, px: 16 },
};
const ALIGN: Record<string, (typeof AlignmentType)[keyof typeof AlignmentType]> = {
  center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.BOTH,
};
const halfPoints = (px: number) => Math.max(2, Math.round(px * 1.5));

/** 편집기의 HTML을 Word 문서로 만든다. 추적 중인 변경은 적용한 상태로 넣는다. */
export async function exportDocx(html: string, options: ExportOptions = {}): Promise<Blob> {
  const root = new DOMParser().parseFromString(html, 'text/html').body;
  // 지운 행과 셀은 태그로 감쌀 수 없어 속성에 적혀 있다.
  root.querySelectorAll('del[data-id], [data-changes*=\'["del"\']').forEach((el) => el.remove());
  root.querySelectorAll('section[data-footnotes]').forEach((el) => el.remove());
  replaceVideos(root, false);
  const writer = new Writer(options);
  const children = await writer.blocks(root, { left: 0, quote: false, width: TEXT_WIDTH, level: -1, run: {} });
  const heading = (px: number) => ({
    run: { size: halfPoints(px), bold: true, color: '1F2328', font: FONT },
    paragraph: { spacing: { before: 240, after: 120 }, keepNext: true },
  });
  const document = new Document({
    title: options.title,
    creator: '',
    lastModifiedBy: '',
    styles: {
      default: {
        document: { run: { font: FONT, size: 22 } },
        heading1: heading(28), heading2: heading(22), heading3: heading(18), heading4: heading(16),
      },
    },
    numbering: { config: writer.lists },
    footnotes: writer.notes,
    sections: [
      {
        properties: {
          page: {
            size: { width: PAGE.width, height: PAGE.height },
            margin: { top: PAGE.margin, right: PAGE.margin, bottom: PAGE.margin, left: PAGE.margin },
          },
        },
        children: children.length ? children : [new Paragraph({})],
      },
    ],
  });
  return Packer.toBlob(document);
}

class Writer {
  readonly lists: { reference: string; levels: any[] }[] = [];
  /** 각주. 번호는 1부터 */
  readonly notes: Record<string, { children: Paragraph[] }> = {};
  constructor(private options: ExportOptions) {}

  async blocks(parent: Element, ctx: Context, first: Para = {}): Promise<Block[]> {
    const out: Block[] = [];
    let inline: Node[] = [];
    // 목록 기호는 항목의 첫 문단에만 붙는다.
    let extra = first;
    /** 옆으로 글이 흐르는 이미지. 다음 문단에 붙인다. */
    let floats: TextRun[] = [];
    const flushFloats = () => {
      if (floats.length) out.push(new Paragraph({ children: floats }));
      floats = [];
    };
    const add = (block: Block) => {
      flushFloats();
      // Word는 맞닿은 두 표를 하나로 합치므로 사이에 빈 문단을 둔다.
      if (block instanceof Table && out.at(-1) instanceof Table) out.push(new Paragraph({}));
      out.push(block);
    };
    const paragraph = async (nodes: Node[], el: HTMLElement | null, more: Para = {}, run: Run = {}) => {
      const content = await this.inline(nodes, { ...ctx.run, ...run });
      // 목차가 가리키는 제목
      const children = [...floats, ...(el?.id && content.length ? [new Bookmark({ id: bookmark(el.id), children: content as TextRun[] })] : content)];
      floats = [];
      add(new Paragraph({ ...this.layout(el, ctx), ...more, ...extra, children }));
      extra = {};
    };
    const flush = async () => {
      if (inline.some((node) => node.textContent!.trim() || node.nodeName === 'BR')) await paragraph(inline, null);
      inline = [];
    };

    for (const node of parent.childNodes) {
      const el = node as HTMLElement;
      const tag = node.nodeName;
      if (tag === 'P') {
        await flush();
        await paragraph([...el.childNodes], el, {}, runStyle(el)); // 이미지 캡션은 문단에 글자 크기와 색이 있다
      } else if (HEADINGS[tag] || /^H[56]$/.test(tag)) {
        await flush();
        await paragraph([...el.childNodes], el, { heading: (HEADINGS[tag] ?? HEADINGS.H4).level });
      } else if (tag === 'UL' || tag === 'OL') {
        await flush();
        const level = Math.min(8, ctx.level + 1);
        const multi = tag === 'OL' && (!!ctx.multi || el.dataset.numbering === 'multi');
        // 아래 단계의 번호가 위 단계의 번호를 이어받도록 같은 정의를 쓴다.
        const reference = (multi && ctx.multi) || this.addList(tag === 'OL', ctx, Number(el.getAttribute('start')) || 1, multi ? level : null);
        for (const li of el.children) {
          for (const block of await this.blocks(li, { ...ctx, level, multi: multi ? reference : undefined, left: ctx.left + LIST_STEP }, { numbering: { reference, level } })) add(block);
        }
        extra = {};
      } else if (tag === 'BLOCKQUOTE') {
        await flush();
        const quoted = { ...ctx, quote: true, left: ctx.left + 16, run: { ...ctx.run, color: '555555' } };
        for (const block of await this.blocks(el, quoted, extra)) add(block);
        extra = {};
      } else if (tag === 'PRE') {
        await flush();
        await paragraph([...el.childNodes], null, { shading: { type: ShadingType.CLEAR, fill: 'F3F4F6' } }, { font: 'Consolas', size: 21 });
      } else if (tag === 'HR') {
        await flush();
        add(new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, space: 1, color: 'BFBFBF' } } }));
      } else if (tag === 'IMG') {
        await flush();
        const [, side] = /^wrap-(left|right)$/.exec(el.dataset.align ?? '') ?? [];
        if (side) {
          floats.push(await this.image(el as HTMLImageElement, ctx, side as 'left' | 'right'));
          continue;
        }
        const align = ALIGN[el.dataset.align ?? ''];
        add(new Paragraph({ ...this.layout(null, ctx), ...extra, alignment: align, children: [await this.image(el as HTMLImageElement, ctx)] }));
        extra = {};
      } else if (tag === 'TABLE') {
        await flush();
        const table = await this.table(el as HTMLTableElement, ctx);
        if (table) add(table);
      } else if (tag === 'DIV' || tag === 'SECTION' || tag === 'NAV') {
        await flush();
        for (const block of await this.blocks(el, ctx, extra)) add(block);
        extra = {};
      } else inline.push(node);
    }
    await flush();
    flushFloats();
    return out;
  }

  private layout(el: HTMLElement | null, ctx: Context): Para {
    const left = ctx.left + (parseFloat(el?.style.marginLeft ?? '') || 0);
    const lineHeight = el?.style.lineHeight ?? '';
    const line = /^[\d.]+$/.test(lineHeight)
      ? { line: Math.round(Number(lineHeight) * 240), lineRule: LineRuleType.AUTO }
      : /^[\d.]+%$/.test(lineHeight)
        ? { line: Math.round(parseFloat(lineHeight) * 2.4), lineRule: LineRuleType.AUTO }
        : /^[\d.]+px$/.test(lineHeight)
          ? { line: Math.round(parseFloat(lineHeight) * TWIP), lineRule: LineRuleType.AT_LEAST }
          : undefined;
    const [before, after] = [twentieths(el?.style.marginTop ?? ''), twentieths(el?.style.marginBottom ?? '')];
    return {
      alignment: ALIGN[el?.style.textAlign ?? ''],
      indent: left ? { left: Math.round(left * TWIP) } : undefined,
      spacing: line || before !== undefined || after !== undefined ? { ...line, before, after } : undefined,
      border: ctx.quote ? { left: { style: BorderStyle.SINGLE, size: 24, space: 9, color: 'C8CDD3' } } : undefined,
    };
  }

  /** 목록마다 번호가 새로 시작하도록 따로 정의한다. base를 주면 그 단계부터 번호를 이어 1.1.처럼 매긴다. */
  private addList(ordered: boolean, ctx: Context, start: number, base: number | null): string {
    const reference = `list-${this.lists.length + 1}`;
    this.lists.push({
      reference,
      levels: Array.from({ length: 9 }, (_, level) => ({
        level,
        start: base === null || level === base ? start : 1,
        format: ordered ? LevelFormat.DECIMAL : LevelFormat.BULLET,
        text: base !== null && level >= base ? `${Array.from({ length: level - base + 1 }, (_, i) => `%${base + i + 1}`).join('.')}.` : ordered ? `%${level + 1}.` : ['•', '◦', '▪'][level % 3],
        alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: (ctx.left + LIST_STEP) * TWIP, hanging: (base === null ? 20 : 24 + 12 * Math.max(0, level - base)) * TWIP } } },
      })),
    });
    return reference;
  }

  private async inline(nodes: Iterable<Node>, run: Run): Promise<Inline[]> {
    const out: Inline[] = [];
    for (const node of nodes) {
      if (node.nodeType === 3) {
        const pre = node.parentElement?.closest('pre');
        const text = node.textContent!.replace(/\u200b/g, '');
        if (pre) text.split('\n').forEach((line, i) => out.push(new TextRun({ ...run, text: line, break: i ? 1 : undefined })));
        else if (text) out.push(new TextRun({ ...run, text: text.replace(/[ \t\r\n]+/g, ' ') }));
        continue;
      }
      if (node.nodeType !== 1) continue;
      const el = node as HTMLElement;
      if (el.tagName === 'BR') {
        // 마지막 <br>은 빈 줄을 보여주려는 표시일 뿐 줄바꿈이 아니다.
        if (el.nextSibling) out.push(new TextRun({ ...run, break: 1 }));
        continue;
      }
      if (el.tagName === 'IMG') {
        out.push(await this.image(el as HTMLImageElement, { width: TEXT_WIDTH } as Context));
        continue;
      }
      if (el.matches('sup[data-footnote]')) {
        const id = Object.keys(this.notes).length + 1;
        const text = el.getAttribute('data-footnote')!.replace(/\\u003([ce])/g, (_all, ch) => (ch === 'c' ? '<' : '>'));
        this.notes[id] = { children: text.split('\n').map((line, i) => new Paragraph({ children: [new TextRun({ text: i ? line : ` ${line}`, size: 18 })] })) };
        out.push(new FootnoteReferenceRun(id));
        continue;
      }
      const next = { ...run, ...runStyle(el) };
      const link = el.tagName === 'A' ? (el.getAttribute('href') ?? '') : '';
      // 첨부 파일의 주소에는 도메인이 없을 수 있다.
      const href = link && el.hasAttribute('data-attachment') ? new URL(link, document.baseURI).href : link;
      if (/^(https?:|mailto:|tel:)/i.test(href)) {
        const children = await this.inline(el.childNodes, { color: '0563C1', underline: {}, ...next });
        out.push(new ExternalHyperlink({ link: href, children: children as TextRun[] }));
      } else if (/^#./.test(link)) {
        out.push(new InternalHyperlink({ anchor: bookmark(link.slice(1)), children: (await this.inline(el.childNodes, next)) as TextRun[] }));
      } else out.push(...(await this.inline(el.childNodes, next)));
    }
    return out;
  }

  private async table(el: HTMLTableElement, ctx: Context): Promise<Table | null> {
    const rows = [...el.rows].filter((row) => row.cells.length);
    if (!rows.length) return null;
    const widths = columnWidths(rows, ctx.width - ctx.left);
    // 위 행에서 내려온 병합 셀이 차지한 칸을 건너뛰며 셀의 열 위치를 찾는다.
    const taken: number[] = [];
    const result: TableRow[] = [];
    for (const [r, row] of rows.entries()) {
      const cells: TableCell[] = [];
      let col = 0;
      for (const cell of row.cells) {
        while (taken[col] > r) col++;
        const width = widths.slice(col, col + cell.colSpan).reduce((a, b) => a + b, 0);
        const rowSpan = Math.min(cell.rowSpan, rows.length - r);
        for (let i = 0; i < cell.colSpan; i++) taken[col + i] = r + rowSpan;
        col += cell.colSpan;
        const header = cell.tagName === 'TH';
        const fill = hex(cell.style.backgroundColor);
        const inner: Context = { left: 0, quote: false, level: -1, width: width - 16, run: { ...(header && { bold: true }), ...(hex(cell.style.color) && { color: hex(cell.style.color) }) } };
        const children = await this.blocks(cell, inner);
        // Word의 셀은 문단으로 끝나야 한다.
        if (!children.length || children.at(-1) instanceof Table) children.push(new Paragraph({}));
        cells.push(
          new TableCell({
            children,
            columnSpan: cell.colSpan,
            rowSpan,
            width: { size: Math.round(width * TWIP), type: WidthType.DXA },
            shading: fill ? { type: ShadingType.CLEAR, fill } : undefined,
            verticalAlign: ({ middle: VerticalAlign.CENTER, bottom: VerticalAlign.BOTTOM } as any)[cell.style.verticalAlign],
            borders: { top: border(cell, 'top'), right: border(cell, 'right'), bottom: border(cell, 'bottom'), left: border(cell, 'left') },
          }),
        );
      }
      const height = parseFloat(row.style.height);
      result.push(new TableRow({
        children: cells,
        height: height ? { value: Math.round(height * TWIP), rule: HeightRule.ATLEAST } : undefined,
        tableHeader: r === 0 && [...row.cells].every((c) => c.tagName === 'TH'),
      }));
    }
    const total = widths.reduce((a, b) => a + b, 0);
    return new Table({
      rows: result,
      layout: TableLayoutType.FIXED,
      width: { size: Math.round(total * TWIP), type: WidthType.DXA },
      columnWidths: widths.map((w) => Math.round(w * TWIP)),
      alignment: el.style.marginLeft === 'auto' ? (el.style.marginRight === 'auto' ? AlignmentType.CENTER : AlignmentType.RIGHT) : undefined,
      indent: ctx.left ? { size: Math.round(ctx.left * TWIP), type: WidthType.DXA } : undefined,
      margins: { top: 90, bottom: 90, left: 120, right: 120, marginUnitType: WidthType.DXA },
    });
  }

  private async image(el: HTMLImageElement, ctx: Context, side?: 'left' | 'right'): Promise<TextRun> {
    const src = el.getAttribute('src') ?? '';
    const alt = el.getAttribute('alt') ?? '';
    try {
      const picture = await toPicture(src, this.options.loadImage ?? download);
      if (picture) {
        const natural = picture.width && picture.height ? picture : { width: 300, height: 200 };
        let width = Number(el.getAttribute('width')) || 0;
        let height = Number(el.getAttribute('height')) || 0;
        if (!width) width = height ? (height * natural.width) / natural.height : natural.width;
        if (!height) height = (width * natural.height) / natural.width;
        const scale = Math.min(1, Math.max(24, ctx.width - (ctx.left ?? 0)) / width);
        return new ImageRun({
          type: picture.type,
          data: picture.data,
          transformation: { width: Math.round(width * scale), height: Math.round(height * scale) },
          floating: side && {
            horizontalPosition: { relative: HorizontalPositionRelativeFrom.COLUMN, align: HorizontalPositionAlign[side === 'left' ? 'LEFT' : 'RIGHT'] },
            verticalPosition: { relative: VerticalPositionRelativeFrom.PARAGRAPH, offset: 0 },
            wrap: { type: TextWrappingType.SQUARE, side: TextWrappingSide.BOTH_SIDES },
            margins: { top: 4 * EMU, bottom: 8 * EMU, left: (side === 'left' ? 0 : 16) * EMU, right: (side === 'left' ? 16 : 0) * EMU },
          },
          altText: { name: alt || 'image', title: '', description: alt },
        }) as unknown as TextRun;
      }
    } catch {
      // 이미지 하나 때문에 문서 전체를 잃지 않게 한다.
    }
    return new TextRun({ text: `[${alt || src.slice(0, 200).replace(/^data:.*/, 'image')}]`, color: '777777' });
  }
}

function runStyle(el: HTMLElement): Run {
  const run: Run = {};
  const tag = el.tagName;
  if (tag === 'STRONG' || tag === 'B') run.bold = true;
  if (tag === 'EM' || tag === 'I') run.italics = true;
  if (tag === 'U') run.underline = {};
  if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') run.strike = true;
  if (tag === 'SUP') run.superScript = true;
  if (tag === 'SUB') run.subScript = true;
  if (tag === 'CODE') run.font = 'Consolas';
  const { color, backgroundColor, fontSize, fontFamily, letterSpacing } = el.style;
  const spacing = /^(-?[\d.]+)(px|pt)$/.exec(letterSpacing);
  if (spacing) run.characterSpacing = Math.round(Number(spacing[1]) * (spacing[2] === 'pt' ? 20 : TWIP));
  if (hex(color)) run.color = hex(color);
  if (hex(backgroundColor)) run.shading = { type: ShadingType.CLEAR, fill: hex(backgroundColor)! };
  const size = /^([\d.]+)(px|pt)$/.exec(fontSize);
  if (size) run.size = halfPoints(Number(size[1]) * (size[2] === 'pt' ? 4 / 3 : 1));
  const font = fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '');
  if (font) run.font = font;
  return run;
}

/** #rrggbb 형식의 앞의 #을 뺀 값. 알 수 없는 색이면 undefined */
function hex(value: string): string | undefined {
  if (!value || /^(transparent|inherit|initial|currentcolor)$/i.test(value) || /,\s*0\)$/.test(value.replace(/^rgb\(.*/, ''))) return undefined;
  let color = toHex(value);
  if (/^#[\da-f]{3}$/i.test(color)) color = color.replace(/[\da-f]/gi, '$&$&');
  if (!/^#[\da-f]{6}$/i.test(color) && /^([a-z]+|hsla?\([\d.,%\s/]+\))$/i.test(color)) {
    const canvas = document.createElement('canvas').getContext?.('2d');
    if (!canvas) return undefined;
    canvas.fillStyle = '#010203';
    canvas.fillStyle = color;
    if (canvas.fillStyle === '#010203') return undefined;
    color = toHex(canvas.fillStyle);
  }
  return /^#[\da-f]{6}$/i.test(color) ? color.slice(1).toUpperCase() : undefined;
}

function border(cell: HTMLElement, side: 'top' | 'right' | 'bottom' | 'left') {
  const get = (name: string) => cell.style.getPropertyValue(`border-${side}-${name}`);
  const style = get('style');
  const width = parseFloat(get('width'));
  if (!style || style === 'none' || style === 'hidden' || width === 0) return { style: BorderStyle.NONE, size: 0, color: 'auto' };
  const line = { dashed: BorderStyle.DASHED, dotted: BorderStyle.DOTTED, double: BorderStyle.DOUBLE }[style] ?? BorderStyle.SINGLE;
  // 단위는 1/8pt. 이중선은 전체가 아니라 선 하나의 두께를 적는다.
  return { style: line, size: Math.max(2, Math.round((width || 1) * (style === 'double' ? 2 : 6))), color: hex(get('color')) ?? '000000' };
}

/** 저장된 열 너비를 쓰고, 정하지 않은 열은 남은 너비를 나눈다. 종이보다 넓으면 비율대로 줄인다. */
function columnWidths(rows: HTMLTableRowElement[], available: number): number[] {
  const widths: (number | undefined)[] = [];
  const taken: number[] = [];
  rows.forEach((row, r) => {
    let col = 0;
    for (const cell of row.cells) {
      while (taken[col] > r) col++;
      const saved = (cell.getAttribute('colwidth') ?? '').split(',').map(Number);
      for (let i = 0; i < cell.colSpan; i++, col++) {
        taken[col] = r + cell.rowSpan;
        widths[col] = widths[col] || saved[i] || undefined;
      }
    }
  });
  const known = widths.reduce<number>((sum, w) => sum + (w ?? 0), 0);
  const missing = Array.from(widths).filter((w) => !w).length;
  const rest = missing ? Math.max(40, (available - known) / missing) : 0;
  const all = Array.from(widths, (w) => w ?? rest);
  const scale = Math.min(1, available / all.reduce((a, b) => a + b, 0));
  return all.map((w) => w * scale);
}

async function download(url: string): Promise<Uint8Array | null> {
  const response = await fetch(url);
  return response.ok ? new Uint8Array(await response.arrayBuffer()) : null;
}

async function toPicture(src: string, load: (url: string) => Promise<Uint8Array | null>) {
  let data: Uint8Array | null;
  const inline = /^data:image\/[\w.+-]+;base64,(.*)$/s.exec(src);
  if (inline) data = Uint8Array.from(atob(inline[1]), (ch) => ch.charCodeAt(0));
  else data = src ? await load(new URL(src, document.baseURI).href) : null;
  if (!data) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const head = String.fromCharCode(...data.subarray(0, 4));
  if (head === '\x89PNG') return { type: 'png' as const, data, width: view.getUint32(16), height: view.getUint32(20) };
  if (head.startsWith('GIF8')) return { type: 'gif' as const, data, width: view.getUint16(6, true), height: view.getUint16(8, true) };
  if (head.startsWith('BM')) return { type: 'bmp' as const, data, width: view.getInt32(18, true), height: Math.abs(view.getInt32(22, true)) };
  if (head.startsWith('\xff\xd8')) return { type: 'jpg' as const, data, ...jpegSize(view) };
  // WebP, AVIF, SVG 등은 Word가 읽지 못할 수 있으므로 PNG로 바꾼다.
  const bitmap = await createImageBitmap(new Blob([data as BlobPart]));
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [bitmap.width, bitmap.height];
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png'));
  return { type: 'png' as const, data: new Uint8Array(await blob.arrayBuffer()), width: bitmap.width, height: bitmap.height };
}

function jpegSize(view: DataView): { width: number; height: number } {
  for (let at = 2; at + 9 < view.byteLength; ) {
    if (view.getUint8(at) !== 0xff) break;
    const marker = view.getUint8(at + 1);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: view.getUint16(at + 5), width: view.getUint16(at + 7) };
    }
    at += marker === 0xff ? 1 : 2 + view.getUint16(at + 2);
  }
  return { width: 0, height: 0 };
}
