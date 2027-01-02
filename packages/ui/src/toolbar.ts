import { MAX_SPACING, MAX_SPLIT, sanitizeHTML, MIN_ROW_HEIGHT, TABLE_STYLES, tableStyleCell, type BorderLine, type BorderMode, type CopiedFormat, type EditorCore, type MoveDirection, type TableAlign, type TableStyle, type TotalMode } from '@neo-editor/core';
import { commentField, createNoteForm, createThreads } from './comments';
import { createBorderPen, type PenMode } from './border-pen';
import { createFontSizeKeys, SIZES, stepFontSize, toPt } from './font-size';
import { canReadLocalFonts, findFont, firstFamily, isLocalFontsAllowed, readLocalFonts, type Font } from './fonts';
import { format, type Messages } from './i18n';
import { drawIcon, ICONS, type Icon } from './icons';
import { textToHTML, type OcrReader } from './ocr';
import { createRowResize } from './row-resize';
import type { SignatureKeeper } from './signature';
import type { Template } from './templates';
import type { TemplateStore } from './user-templates';
import { createTouchDrag } from './touch';
import type { Version, VersionKeeper } from './versions';

interface Actions {
  toggleSource: () => void;
  openFind: () => void;
  showError: (error: unknown) => void;
  print: () => void;
  toggleFullscreen: () => void;
  isFullscreen: () => boolean;
  fonts: readonly Font[];
  localFonts: boolean;
  /** 안내를 보여주고, 사용자가 버튼을 누르면 load를 부른다. */
  offerLocalFonts: (load: () => void) => void;
  showMessage: (message: string) => void;
  templates: readonly Template[];
  /** null이면 사용자가 템플릿을 추가할 수 없다. */
  userTemplates: TemplateStore | null;
  layouts: readonly Template[];
  signature: SignatureKeeper;
  variables: readonly string[];
  openCrop: () => void;
  /** null이면 글자 읽기를 쓸 수 없다. */
  ocr: OcrReader | null;
  /** null이면 이전 버전을 쓸 수 없다. */
  versions: VersionKeeper | null;
  /** null이면 다른 글을 탭으로 열 수 없다. */
  openTab: (() => void) | null;
  /** 버전을 보여줄 HTML 문서 */
  versionPage: (html: string) => string;
  formatTime: (time: number) => string;
  custom: Record<string, { label: string; title?: string; icon?: string; run: () => void }>;
}

const LINE_HEIGHTS = ['1', '1.2', '1.5', '1.6', '1.8', '2', '2.5'];

const ITEMS = [
  'undo', 'redo', 'block', 'font', 'size', 'sizeUp', 'sizeDown', 'bold', 'italic', 'underline', 'strike', 'superscript', 'subscript', 'color', 'background', 'copyFormat', 'clear',
  'alignLeft', 'alignCenter', 'alignRight', 'alignJustify', 'lineHeight', 'spacing', 'letterSpacing', 'bulletList', 'orderedList', 'multilevelList', 'outdent', 'indent',
  'quote', 'hr', 'link', 'image', 'imageBeside', 'caption', 'video', 'file', 'table', 'symbol', 'template', 'layout', 'toc', 'footnote', 'signature', 'variable', 'ocr', 'find', 'track', 'comment', 'versions', 'newTab', 'print', 'fullscreen', 'source',
] as const;
type ItemName = (typeof ITEMS)[number];
export type ToolbarItem = ItemName | '|' | `custom:${string}`;

export const DEFAULT_TOOLBAR: ToolbarItem[] = [
  'undo', 'redo', '|', 'block', 'font', 'size', 'sizeUp', 'sizeDown', '|',
  'bold', 'italic', 'underline', 'strike', 'superscript', 'subscript', 'color', 'background', 'copyFormat', 'clear', '|',
  'alignLeft', 'alignCenter', 'alignRight', 'alignJustify', 'lineHeight', 'spacing', 'letterSpacing', '|',
  'bulletList', 'orderedList', 'multilevelList', 'outdent', 'indent', '|', 'quote', 'hr', '|', 'link', 'image', 'imageBeside', 'caption', 'video', 'file', 'table', 'symbol', '|', 'template', 'layout', 'toc', 'footnote', 'signature', 'variable', 'ocr', '|', 'find', 'track', 'comment', 'versions', 'newTab', 'print', 'fullscreen',
];

/** 글자를 선택하면 뜨는 메뉴 */
export const DEFAULT_SELECTION_TOOLBAR: ToolbarItem[] = [
  'font', 'size', 'sizeUp', 'sizeDown', '|', 'bold', 'italic', 'underline', 'strike', '|', 'color', 'background', '|', 'link', 'comment', 'clear',
];

const SYMBOLS = [
  ['symbolGeneral', '※☆★○●◎◇◆□■△▲▽▼♡♥♠♣♪♬☎☏✓✔✕✗§¶†‡·…‥「」『』【】《》〈〉“”‘’©®™'],
  ['symbolMath', '±×÷=≠≤≥≒≡∞∴∵√∑∏∫∂∈∩∪⊂⊃∠⊥%‰℃℉Å°′″㎜㎝㎞㎟㎠㎡㎢㏄㎖ℓ㎎㎏㎐㎑㎒㎓₩€£¥¢αβγδθλμπσφω'],
  ['symbolNumber', '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑴⑵⑶⑷⑸⑹⑺⑻⑼⑽ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅰⅱⅲⅳⅴ㉠㉡㉢㉣㉤㉮㉯㉰㉱㉲½⅓¼¾¹²³₁₂₃'],
  ['symbolEmoji', '😀😄😂🙂😉😍🤔😢😮😎👍👎👏🙏💪👌🎉🎂🎁🌸🔥⭐💡📌📎📅📞📧📷🏠🚗⏰✅❌❗❓💯❤'],
  ['symbolArrow', '→←↑↓↔↕↗↙↖↘⇒⇐⇔▶◀▷◁☞☜─│┌┐└┘├┤┬┴┼━┃'],
] as const;

/** 검은 글자가 잘 읽히는 연한 색. 이름은 i18n의 recommendedNames와 순서가 같다. */
const RECOMMENDED = ['#dbe9f9', '#d9f1f5', '#dcf3ea', '#eaf5dc', '#fff7d6', '#fdebd9', '#fde2e2', '#fbe1ee', '#efe2f7', '#eceff3'];
/** 흰 바탕에서 잘 읽히는 진한 색. 선 색에도 쓴다. */
const TEXT_COLORS = ['#000000', '#5f6670', '#c00000', '#c2410c', '#7c4a1e', '#2e7d32', '#0b7285', '#1a66c9', '#1e3a8a', '#7e22ce'];
const HIGHLIGHTS = ['#fff2a8', '#ffdcb0', '#ffcfcf', '#fbd0e4', '#e5d2f5', '#cfe2fa', '#c4edf3', '#c8efdd', '#ddf0c2', '#e3e6ea'];
/** 한 줄에 10개. 첫 줄은 무채색, 다음은 같은 색을 연한 것부터 진한 것까지 놓는다. */
const PALETTE = [
  '#ffffff', '#f2f2f2', '#d9d9d9', '#bfbfbf', '#a6a6a6', '#7f7f7f', '#595959', '#404040', '#262626', '#000000',
  '#f8b4b4', '#f9cb9c', '#ffe699', '#c5e0a5', '#a5dfc6', '#a2dce6', '#9fc5f0', '#b6b9ee', '#d3b3ea', '#f4b0d0',
  '#e06666', '#ed9a4a', '#ffd23f', '#8fc256', '#4fbf94', '#45b5c8', '#4a90d9', '#7277d8', '#a56bcf', '#e0609d',
  '#a61c1c', '#b45309', '#a87b00', '#4d7c0f', '#0f766e', '#0e7490', '#1e4f9c', '#3730a3', '#6b21a8', '#9d174d',
];

interface ColorOptions {
  initial: string;
  recommended: string[];
  names: string;
  /** 색을 지우는 버튼의 이름. 없으면 색을 꼭 골라야 한다. */
  none?: string;
  /** 지금 색이 없을 때 마지막에 쓴 색을 대신 골라 두지 않는다. */
  showCurrentOnly?: boolean;
  /** 색을 고르면 적용을 누르지 않아도 바로 반영한다. */
  instant?: boolean;
  current: () => unknown;
  apply: (color: string | null) => void;
}

/** 입력한 주소를 링크로 바꾼다. 쓸 수 없는 주소면 null */
function toHref(input: string): string | null {
  const value = input.trim();
  if (!value || /\s/.test(value)) return null;
  if (/^(https?:\/\/|ftp:\/\/|mailto:|tel:)./i.test(value) || /^[/#?.]/.test(value)) return value;
  if (/^[^/:@]+@[^/:@]+$/.test(value)) return `mailto:${value}`;
  // localhost:3000처럼 포트가 붙은 주소가 아니면 콜론 앞은 프로토콜이다.
  if (/^[^/?#]*:(?!\d+([/?#]|$))/.test(value)) return null;
  return `https://${value}`;
}

/** 저장된 색(rgb(), 색 이름 등)을 #rrggbb로 바꾼다. 읽을 수 없으면 null */
function toHexColor(value: unknown): string | null {
  const context = document.createElement('canvas').getContext('2d');
  if (typeof value !== 'string' || !value || !context) return null;
  context.fillStyle = value;
  return /^#[\da-f]{6}$/.test(context.fillStyle) ? context.fillStyle : null;
}

export function createToolbar(core: EditorCore, items: ToolbarItem[], t: Messages, actions: Actions, collapsible = false, selectionItems: ToolbarItem[] = []) {
  const unknown = [...items, ...selectionItems].filter(
    (item) => item !== '|' && !ITEMS.includes(item as ItemName) && !(item.startsWith('custom:') && actions.custom[item.slice(7)]),
  );
  if (unknown.length) throw new Error(`NeoEditor: unknown toolbar item: ${unknown.join(', ')}`);
  const engine = core.engine;
  const element = document.createElement('div');
  element.className = 'oe-toolbar oe-bar';
  element.setAttribute('role', 'toolbar');
  element.setAttribute('aria-label', t.toolbar);
  const updaters: (() => void)[] = [];
  const cleanups: (() => void)[] = [];
  const closers: (() => void)[] = [];
  /** 테두리 창에서 고른 선. 창을 닫아도 남아 있고, 선 그리기에도 쓴다. */
  const borderLine: BorderLine = { width: 1, style: 'solid', color: '#1f2328' };
  const pen = createBorderPen(core, borderLine, () => refresh());
  cleanups.push(pen.destroy, createRowResize(core), createFontSizeKeys(core), createTouchDrag(engine.view.dom as HTMLElement));

  const main = row();
  const tableRow = row();
  tableRow.classList.add('oe-table-tools');
  element.append(main);
  if (items.includes('table')) element.append(tableRow);

  function row() {
    const el = document.createElement('div');
    el.className = 'oe-row';
    return el;
  }

  function group(parent: HTMLElement, ...items: HTMLElement[]) {
    const el = document.createElement('div');
    el.className = 'oe-group';
    el.append(...items);
    parent.append(el);
  }

  /** 도구는 아이콘으로, 패널 안의 버튼은 글자로 보여준다. 이름(title)은 풍선 도움말과 화면 낭독기가 쓴다. */
  function button(label: string | Icon, title: string, run: () => void, state: { active?: () => boolean; enabled?: () => boolean } = {}) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'oe-btn';
    if (typeof label === 'string') el.textContent = label;
    else el.append(drawIcon(label));
    el.title = title;
    el.setAttribute('aria-label', title);
    el.onmousedown = (event) => event.preventDefault(); // 본문 선택 유지
    el.onclick = run;
    updaters.push(() => {
      if (state.active) el.setAttribute('aria-pressed', String(state.active()));
      if (state.enabled) el.disabled = !state.enabled();
    });
    return el;
  }

  /**
   * 선택한 글자나 문단, 셀의 값이 서로 다르면 null이다. 첫 값을 보여주면 목록에서 그 값을 골라도 바뀐 것이 없어 적용할 수 없다.
   */
  function uniform(kind: 'text' | 'block' | 'cell', read: (attrs: Record<string, any>, node: EditorCore['engine']['state']['doc']) => string | null | undefined, current: () => string): string | null {
    const { selection, doc } = engine.state;
    if (selection.empty) return current();
    const values = new Set<string>();
    for (const { $from, $to } of selection.ranges) {
      doc.nodesBetween($from.pos, $to.pos, (node) => {
        if (values.size > 1) return false;
        if (kind === 'text' ? node.isText : kind === 'block' ? node.isTextblock : /^table(Cell|Header)$/.test(node.type.name)) {
          const attrs = kind === 'text' ? node.marks.find((mark) => mark.type.name === 'textStyle')?.attrs : node.attrs;
          values.add(read(attrs ?? {}, node) ?? '');
        }
        return true;
      });
    }
    return values.size > 1 ? null : current();
  }

  /** current가 null이면 아무것도 고르지 않은 상태로 비워 둔다. */
  function select(title: string, options: [string, string][], apply: (value: string) => void, current: () => string | null) {
    const el = document.createElement('select');
    el.className = 'oe-select';
    el.title = title;
    el.setAttribute('aria-label', title);
    for (const [label, value] of options) el.add(new Option(label, value));
    el.onchange = () => apply(el.value);
    updaters.push(() => {
      const value = current();
      if (value === null) {
        el.selectedIndex = -1;
        return;
      }
      el.value = value;
      if (el.selectedIndex < 0) el.value = '';
    });
    return el;
  }

  /** 아이콘을 누르면 목록이 열린다. 투명한 select를 위에 겹쳐 키보드와 화면 낭독기에서는 일반 목록으로 동작한다. */
  function iconSelect(icon: (value: string) => Icon, ...args: Parameters<typeof select>) {
    const input = select(...args);
    const el = document.createElement('span');
    el.className = 'oe-btn oe-icon-select';
    let shown: Icon | null = null;
    updaters.push(() => {
      const next = icon(input.value);
      if (next !== shown) el.replaceChildren(drawIcon((shown = next)), input);
      el.classList.toggle('oe-chosen', input.selectedIndex > 0);
    });
    el.append(input);
    return el;
  }

  const chain = () => engine.chain().focus();
  /** 선택한 이미지나 동영상의 속성 */
  const media = () => ['image', 'video'].filter((name) => engine.isActive(name)).map((name) => engine.getAttributes(name))[0];
  const align = (value: 'left' | 'center' | 'right' | 'justify') => () => {
    if (media()) chain().setImageAlign(value === 'justify' ? 'left' : value).run();
    else chain().setTextAlign(value).run();
  };
  const isAligned = (value: string) => () =>
    media() ? (media()!.align ?? 'left') === value : engine.isActive({ textAlign: value });

  const inCaption = () => !!engine.getAttributes('paragraph').caption;
  const mark = (name: string) => ({ active: () => engine.isActive(name) });

  const builders: Record<ItemName, () => HTMLElement> = {
    undo: () => button(ICONS.undo, t.undo, () => chain().undo().run(), { enabled: () => engine.can().undo() }),
    redo: () => button(ICONS.redo, t.redo, () => chain().redo().run(), { enabled: () => engine.can().redo() }),
    block: () =>
      select(
        t.block,
        [[t.paragraph, '0'], ...[1, 2, 3, 4].map((n): [string, string] => [format(t.heading, n), String(n)])],
        (v) => (v === '0' ? chain().setParagraph().run() : chain().setHeading({ level: Number(v) as 1 | 2 | 3 | 4 }).run()),
        () => uniform('block', (attrs, node) => (node.type.name === 'heading' ? String(attrs.level) : '0'), () => String(engine.getAttributes('heading').level ?? 0)),
      ),
    font: fontSelect,
    size: sizeSelect,
    sizeUp: () => button(ICONS.sizeUp, t.sizeUp, () => stepFontSize(core, 1)),
    sizeDown: () => button(ICONS.sizeDown, t.sizeDown, () => stepFontSize(core, -1)),
    bold: () => button(ICONS.bold, t.bold, () => chain().toggleBold().run(), mark('bold')),
    italic: () => button(ICONS.italic, t.italic, () => chain().toggleItalic().run(), mark('italic')),
    underline: () => button(ICONS.underline, t.underline, () => chain().toggleUnderline().run(), mark('underline')),
    strike: () => button(ICONS.strike, t.strike, () => chain().toggleStrike().run(), mark('strike')),
    superscript: () => button(ICONS.superscript, t.superscript, () => chain().unsetSubscript().toggleSuperscript().run(), mark('superscript')),
    subscript: () => button(ICONS.subscript, t.subscript, () => chain().unsetSuperscript().toggleSubscript().run(), mark('subscript')),
    color: () =>
      colorPicker(ICONS.color, t.color, {
        initial: '#c00000',
        recommended: TEXT_COLORS,
        names: t.textColorNames,
        none: t.defaultColor,
        instant: true,
        current: () => engine.getAttributes('textStyle').color,
        apply: (v) => (v ? chain().setColor(v) : chain().unsetColor()).run(),
      }),
    background: () =>
      colorPicker(ICONS.background, t.background, {
        initial: '#fff2a8',
        recommended: HIGHLIGHTS,
        names: t.highlightNames,
        none: t.noColor,
        current: () => engine.getAttributes('textStyle').backgroundColor,
        apply: (v) => (v ? chain().setBackgroundColor(v) : chain().unsetBackgroundColor()).run(),
      }),
    clear: () => button(ICONS.clear, t.clear, () => chain().clearFormatting().run()),
    alignLeft: () => button(ICONS.alignLeft, t.alignLeft, align('left')),
    alignCenter: () => button(ICONS.alignCenter, t.alignCenter, align('center'), { active: isAligned('center') }),
    alignRight: () => button(ICONS.alignRight, t.alignRight, align('right'), { active: isAligned('right') }),
    alignJustify: () => button(ICONS.alignJustify, t.alignJustify, align('justify'), { active: isAligned('justify') }),
    lineHeight: () =>
      iconSelect(
        () => ICONS.lineHeight,
        t.lineHeight,
        [[t.defaultValue, ''], ...LINE_HEIGHTS.map((v): [string, string] => [v, v])],
        (v) => chain().setBlockLineHeight(v || null).run(),
        () =>
          uniform('block', (attrs) => attrs.lineHeight, () => engine.getAttributes('heading').lineHeight ?? engine.getAttributes('paragraph').lineHeight ?? ''),
      ),
    letterSpacing: () =>
      iconSelect(
        () => ICONS.letterSpacing,
        t.letterSpacing,
        [[t.defaultValue, ''], ...['-1px', '-0.5px', '0.5px', '1px', '2px', '3px'].map((v): [string, string] => [v.replace(/^(?=\d)/, '+'), v])],
        (v) => chain().setLetterSpacing(v || null).run(),
        () => uniform('text', (attrs) => attrs.letterSpacing, () => engine.getAttributes('textStyle').letterSpacing ?? ''),
      ),
    bulletList: () => button(ICONS.bulletList, t.bulletList, () => chain().toggleBulletList().run(), mark('bulletList')),
    orderedList: () => button(ICONS.orderedList, t.orderedList, () => (core.isMultilevelList() ? chain().toggleMultilevelList() : chain().toggleOrderedList()).run(), {
      ...mark('orderedList'),
      active: () => engine.isActive('orderedList') && !core.isMultilevelList(),
    }),
    multilevelList: () => button(ICONS.multilevelList, t.multilevelList, () => chain().toggleMultilevelList().run(), { active: () => core.isMultilevelList() }),
    spacing: spacingPicker,
    template: templatePicker,
    layout: () => popup(ICONS.layout, t.layout, (panel, close) => {
      panel.classList.add('oe-templates', 'oe-layouts');
      samples(panel, t.layoutHint, actions.layouts, (html) => {
        close();
        core.insertLayout(html);
      });
    }),
    toc: () => button(ICONS.toc, t.toc, () => core.insertTableOfContents()),
    footnote: footnotePicker,
    signature: signaturePicker,
    variable: variablePicker,
    ocr: ocrPicker,
    versions: versionPicker,
    newTab: () => button(ICONS.newTab, t.newTab, () => actions.openTab!()),
    outdent: () => button(ICONS.outdent, t.outdent, () => chain().outdent().run(), { enabled: () => engine.can().outdent() }),
    indent: () => button(ICONS.indent, t.indent, () => chain().indent().run(), { enabled: () => engine.can().indent() }),
    quote: () => button(ICONS.quote, t.quote, () => chain().toggleBlockquote().run(), mark('blockquote')),
    hr: () => button(ICONS.hr, t.hr, () => chain().setHorizontalRule().run()),
    link: linkPicker,
    image: () => fileButton(ICONS.image, t.image, (files) => core.insertImages(files)),
    imageBeside: () =>
      fileButton(ICONS.imageBeside, t.imageBeside, (files) => core.insertImagesBeside(files), () => core.canInsertBeside()),
    video: videoPicker,
    file: () => fileButton(ICONS.file, t.file, (files) => core.insertFiles(files), undefined, ''),
    caption: () =>
      button(
        ICONS.caption,
        t.caption,
        // 캡션 안에서 다시 누르면 보통 문단이 된다.
        () => (inCaption() ? chain().updateAttributes('paragraph', { caption: null }) : chain().insertCaption()).run(),
        { active: inCaption, enabled: () => inCaption() || engine.can().insertCaption() },
      ),
    copyFormat: formatPainter,
    table: tablePicker,
    symbol: symbolPicker,
    find: () => button(ICONS.find, t.find, actions.openFind),
    track: trackPicker,
    comment: commentPicker,
    print: () => button(ICONS.print, t.print, actions.print),
    fullscreen: () => button(ICONS.fullscreen, t.fullscreen, actions.toggleFullscreen, { active: actions.isFullscreen }),
    source: () => button(ICONS.source, t.source, actions.toggleSource),
  };

  let sourceButton: HTMLElement | undefined;
  const viewTools = new Set<HTMLElement>();
  /** added가 true를 돌려준 도구는 줄에 넣지 않는다. */
  function fill(parent: HTMLElement, list: ToolbarItem[], added?: (item: ToolbarItem, el: HTMLElement) => boolean) {
    let current: HTMLElement[] = [];
    for (const item of [...list, '|' as const]) {
      if (item !== '|') {
        const tool = item.startsWith('custom:') ? actions.custom[item.slice(7)] : null;
        const el = tool ? customButton(tool) : builders[item as ItemName]();
        if (!added?.(item, el)) current.push(el);
      } else if (current.length) {
        group(parent, ...current);
        current = [];
      }
    }
  }
  // 전체 화면 버튼은 창 너비가 바뀌거나 툴바를 접어도 찾기 쉽게 오른쪽 위 구석에 둔다. 다른 도구가 없으면 줄에 넣는다.
  const corner = document.createElement('div');
  corner.className = 'oe-corner';
  const pinFullscreen = items.some((item) => item !== '|' && item !== 'fullscreen');
  const tools = new Map<ToolbarItem, HTMLElement>();
  fill(main, items, (item, el) => {
    tools.set(item, el);
    if (item === 'source') sourceButton = el;
    if (item === 'source' || item === 'fullscreen' || item === 'print') viewTools.add(el);
    if (item !== 'fullscreen' || !pinFullscreen) return false;
    corner.append(el);
    return true;
  });
  const selectionTools = row();
  fill(selectionTools, selectionItems);
  // 댓글을 단 글자를 누르면 뜨는 창
  const cursorThreads = createThreads(core, t, () => core.focus());
  updaters.push(() => cursorThreads.render(core.getCommentsAtCursor().filter((thread) => !thread.resolved)));
  // 각주를 누르면 뜨는 창
  const noteForm = createNoteForm(core, t, () => core.focus());
  updaters.push(() => noteForm.render());
  const imageTools = row();
  const imageWidth = numberField({
    label: t.imageWidthLabel,
    title: t.imageWidth,
    min: 24,
    current: () => core.getImageWidth(),
    apply: (width) => width && core.setImageSize(width),
  });
  const applyWidth = button(t.colorApply, t.colorApply, imageWidth.apply);
  applyWidth.classList.add('oe-primary');
  group(imageTools, imageWidth.element, applyWidth);
  group(
    imageTools,
    button(t.imageFull, t.imageFull, () => core.setImageSize('full'), { active: () => core.isImageSize('full') }),
    button(t.imageOriginal, t.imageOriginal, () => core.setImageSize('original'), { active: () => core.isImageSize('original') }),
  );
  const isImage = () => engine.isActive('image');
  group(
    imageTools,
    button(ICONS.crop, t.crop, actions.openCrop, { enabled: isImage }),
    button(ICONS.rotateLeft, t.rotateLeft, () => void core.rotateImage('left'), { enabled: isImage }),
    button(ICONS.rotateRight, t.rotateRight, () => void core.rotateImage('right'), { enabled: isImage }),
  );
  // 다시 누르면 글을 흘리지 않는다.
  const wrapButton = (value: 'wrap-left' | 'wrap-right', icon: Icon, title: string) => {
    const isOn = () => engine.getAttributes('image').align === value;
    return button(icon, title, () => chain().setImageAlign(isOn() ? 'left' : value).run(), { active: isOn, enabled: () => engine.can().setImageAlign(value) });
  };
  const isWrapped = () => String(engine.getAttributes('image').align).startsWith('wrap-');
  // 이미 한 줄을 차지하면 가운데 정렬 등을 건드리지 않는다. 나란히 놓은 이미지는 한 줄을 나눠 쓴다.
  const ownLine = button(ICONS.wrapNone, t.wrapNone, () => (isWrapped() ? chain().setImageAlign('left').run() : core.focus()), {
    active: () => !isWrapped() && !core.isInImageRow(),
    enabled: () => !core.isInImageRow(),
  });
  group(imageTools, ownLine, wrapButton('wrap-left', ICONS.wrapLeft, t.wrapLeft), wrapButton('wrap-right', ICONS.wrapRight, t.wrapRight));

  group(
    tableRow,
    button(ICONS.rowBefore, t.rowBefore, () => chain().addRowBefore().run()),
    button(ICONS.rowAfter, t.rowAfter, () => chain().addRowAfter().run()),
    button(ICONS.rowDelete, t.rowDelete, () => chain().deleteRow().run()),
  );
  group(
    tableRow,
    button(ICONS.colBefore, t.colBefore, () => core.addColumn('before')),
    button(ICONS.colAfter, t.colAfter, () => core.addColumn('after')),
    button(ICONS.colDelete, t.colDelete, () => chain().deleteColumn().run()),
    movePicker(),
    distributePicker(),
  );
  group(
    tableRow,
    button(ICONS.merge, t.merge, () => chain().mergeCells().run(), { enabled: () => engine.can().mergeCells() }),
    splitPicker(),
    button(ICONS.headerRow, t.headerRow, () => chain().toggleHeaderRow().run()),
    tableStylePicker(),
    colorPicker(ICONS.cellColor, t.cellColor, {
      initial: '#dbe9f9',
      recommended: RECOMMENDED,
      names: t.recommendedNames,
      none: t.noColor,
      showCurrentOnly: true,
      current: () => engine.getAttributes(engine.isActive('tableHeader') ? 'tableHeader' : 'tableCell').backgroundColor,
      apply: (v) => chain().setCellBackground(v).run(),
    }),
    borderPicker(),
    iconSelect(
      (value) => ({ middle: ICONS.valignMiddle, bottom: ICONS.valignBottom })[value] ?? ICONS.valignTop,
      t.valign,
      [[t.valignTop, 'top'], [t.valignMiddle, 'middle'], [t.valignBottom, 'bottom']],
      (v) => chain().setCellAttribute('verticalAlign', v).run(),
      () => {
        const current = () => engine.getAttributes('tableHeader').verticalAlign ?? engine.getAttributes('tableCell').verticalAlign ?? 'top';
        return engine.state.selection.ranges.length > 1 ? uniform('cell', (attrs) => attrs.verticalAlign ?? 'top', current) : current();
      },
    ),
  );
  group(
    tableRow,
    numberField({
      label: t.rowHeightLabel,
      title: t.rowHeight,
      min: MIN_ROW_HEIGHT,
      empty: t.auto,
      current: () => core.getRowHeight(),
      apply: (height) => engine.commands.setRowHeight(height),
    }).element,
  );
  group(
    tableRow,
    iconSelect(
      (value) => ({ center: ICONS.placeCenter, right: ICONS.placeRight })[value] ?? ICONS.placeLeft,
      t.tablePlace,
      [[t.placeLeft, 'left'], [t.placeCenter, 'center'], [t.placeRight, 'right']],
      (v) => core.setTableAlign(v as TableAlign),
      () => core.getTableAlign() ?? 'left',
    ),
    sortPicker(),
    totalPicker(),
  );
  group(tableRow, button(ICONS.tableDelete, t.tableDelete, () => chain().deleteTable().run()));

  function sizeSelect() {
    // 목록에 없는 크기가 쓰인 곳에서는 그 크기를 보여준다.
    const other = new Option();
    const el = select(
      t.size,
      [[t.defaultSize, ''], ...SIZES.map((size): [string, string] => [String(size), `${size}pt`])],
      (v) => (v ? chain().setFontSize(v).run() : chain().unsetFontSize().run()),
      () => {
        const value = uniform('text', (attrs) => String(toPt(attrs.fontSize)), () => engine.getAttributes('textStyle').fontSize ?? '');
        if (value === null) return null;
        const size = toPt(value);
        const known = !size || SIZES.includes(size);
        if (known) other.remove();
        else {
          other.value = `${size}pt`;
          other.text = String(size);
          if (!other.isConnected) el.options[0].after(other);
        }
        return size ? `${size}pt` : '';
      },
    );
    return el;
  }

  function fontSelect() {
    const LOAD = 'oe:load-local-fonts';
    const { fonts } = actions;
    let local: Font[] = [];
    let askLocal = async () => {};
    // 목록에 없는 글꼴이 쓰인 곳에서는 그 이름을 보여준다.
    const other = new Option();
    const el = select(
      t.font,
      [[t.defaultFont, ''], ...fonts.map((font): [string, string] => [font.label, font.family])],
      (v) => {
        if (v === LOAD) {
          refresh();
          void askLocal();
        } else if (v) chain().setFontFamily(v).run();
        else chain().unsetFontFamily().run();
      },
      () => {
        const family = uniform('text', (attrs) => attrs.fontFamily, () => engine.getAttributes('textStyle').fontFamily ?? '');
        if (family === null) return null;
        const known = family && (findFont(fonts, family) ?? findFont(local, family));
        if (!family || known) {
          other.remove();
          return known ? known.family : '';
        }
        if (other.value !== family) {
          other.value = family;
          other.text = firstFamily(family);
        }
        if (!other.isConnected) el.options[0].after(other);
        return family;
      },
    );
    el.classList.add('oe-font');
    fonts.forEach((font, i) => (el.options[i + 1].style.fontFamily = font.family));
    if (!actions.localFonts || !canReadLocalFonts()) return el;

    const loader = new Option(t.localFontsLoad, LOAD);
    el.add(loader);
    const load = async (quiet = false) => {
      try {
        const found = (await readLocalFonts()).filter((font) => !findFont(fonts, font.family));
        if (engine.isDestroyed || local.length) return;
        local = found;
        const list = document.createElement('optgroup');
        list.label = t.localFonts;
        list.append(...local.map((font) => new Option(font.label, font.family)));
        loader.replaceWith(list);
        refresh();
        if (!quiet) actions.showMessage(format(t.localFontsAdded, local.length));
      } catch {
        if (!quiet && !engine.isDestroyed) actions.showMessage(t.localFontsFailed);
      }
    };
    askLocal = async () => {
      if (await isLocalFontsAllowed()) await load();
      else actions.offerLocalFonts(() => void load());
    };
    // 전에 허용한 사이트에서는 다시 묻지 않고 채운다.
    void isLocalFontsAllowed().then((allowed) => (allowed ? load(true) : undefined));
    return el;
  }

  function customButton({ label, title = label, icon, run }: Actions['custom'][string]) {
    const el = button(label, title, run);
    if (!icon) return el;
    // 아이콘은 편집기를 설치하는 개발자가 넣는 값이다. 사용자 입력을 넣으면 안 된다.
    el.innerHTML = icon;
    const svg = el.querySelector('svg');
    svg?.classList.add('oe-icon', 'oe-custom-icon');
    svg?.setAttribute('aria-hidden', 'true');
    return el;
  }

  /** 누른 뒤 본문에서 글자를 선택하면 서식을 입힌다. 키보드로는 글자를 선택하고 버튼을 한 번 더 누른다. */
  function formatPainter() {
    const { dom } = engine.view;
    let format: CopiedFormat | null = null;
    let keep = false;
    let source = engine.state.selection;
    let pressed = false;
    const set = (next: CopiedFormat | null, keepUsing = false) => {
      format = next;
      keep = keepUsing;
      source = engine.state.selection;
      element.closest('.oe-root')?.classList.toggle('oe-painting', !!next);
      refresh();
    };
    const apply = () => {
      if (!format || engine.isDestroyed || !engine.isEditable) return;
      if (core.applyFormat(format) && !keep) set(null);
    };
    const el = button(
      ICONS.copyFormat,
      t.copyFormat,
      () => {
        if (!format) set(core.copyFormat());
        else if (!engine.state.selection.empty && !engine.state.selection.eq(source)) apply();
        else set(null);
        core.focus();
      },
      { active: () => !!format, enabled: () => !!format || !media() },
    );
    el.ondblclick = () => set(core.copyFormat(), true);
    const onMouseDown = (event: MouseEvent) => (pressed = !!format && event.button === 0 && dom.contains(event.target as Node));
    const onMouseUp = () => {
      // 편집기가 새 선택을 읽은 뒤에 입힌다.
      if (pressed) setTimeout(apply, 30);
      pressed = false;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && format) set(null);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('mouseup', onMouseUp);
    document.addEventListener('keydown', onKeyDown);
    cleanups.push(() => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('keydown', onKeyDown);
    });
    return el;
  }

  function tableStylePicker() {
    return popup(ICONS.tableStyle, t.tableStyle, (panel, close) => {
      const list = document.createElement('div');
      list.className = 'oe-table-styles';
      const names = t.tableStyleNames.split(',');
      Object.values<TableStyle>(TABLE_STYLES).forEach((style, i) => {
        const el = gridButton('', names[i], () => {
          close();
          chain().setTableStyle(style).run();
        });
        const sample = document.createElement('span');
        sample.className = 'oe-table-sample';
        for (let i = 0; i < 12; i++) {
          const box = document.createElement('i');
          const [left, top] = [i % 3, Math.floor(i / 3)];
          const { borders, backgroundColor, whiteText } = tableStyleCell(style, { left, top, right: left + 1, bottom: top + 1 }, 3, 4);
          for (const [side, value] of Object.entries(borders)) box.style.setProperty(`border-${side}`, value);
          box.style.backgroundColor = backgroundColor ?? '';
          // 글자가 들어갈 자리
          box.style.setProperty('--oe-text', whiteText ? '#ffffff' : '#9aa1ac');
          sample.append(box);
        }
        el.append(sample, names[i]);
        list.append(el);
      });
      panel.append(list);
    });
  }

  /** 셀을 몇 칸으로 나눌지 정한다. */
  function spacingPicker() {
    return popup(ICONS.spacing, t.spacing, (panel, close) => {
      panel.classList.add('oe-spacing');
      const fields = document.createElement('div');
      fields.className = 'oe-split-fields';
      const field = (name: string) => {
        const label = document.createElement('label');
        const input = document.createElement('input');
        Object.assign(input, { type: 'number', className: 'oe-number', min: '0', max: String(MAX_SPACING), step: '1', placeholder: t.defaultValue });
        input.onkeydown = (event) => {
          if (event.key !== 'Enter' || event.isComposing) return;
          event.preventDefault(); // 편집기를 감싼 폼이 전송되지 않게 한다
          apply();
        };
        label.append(name, input);
        fields.append(label);
        return input;
      };
      const before = field(t.spacingBefore);
      const after = field(t.spacingAfter);
      let shown = ['', ''];
      const apply = () => {
        close();
        const read = (input: HTMLInputElement) => (input.value === '' ? null : Number(input.value));
        // 문단마다 달라 비어 있던 칸은 건드리지 않았으면 그대로 둔다.
        const { before: b, after: a } = core.getParagraphSpacing();
        chain()
          .setParagraphSpacing({
            before: before.value === shown[0] && b === undefined ? undefined : read(before),
            after: after.value === shown[1] && a === undefined ? undefined : read(after),
          })
          .run();
      };
      const reset = button(t.spacingDefault, t.spacingDefault, () => {
        close();
        chain().setParagraphSpacing({ before: null, after: null }).run();
      });
      panel.append(fields, actionsRow(close, apply, reset));
      panel.addEventListener('oe-open', () => {
        const now = core.getParagraphSpacing();
        before.value = String(now.before ?? '');
        after.value = String(now.after ?? '');
        shown = [before.value, after.value];
        before.focus();
        before.select();
      });
    });
  }

  /** HTML을 작게 그린 견본. 읽거나 누를 수 없는 그림으로 다룬다. */
  function thumbnail(html: string) {
    const frame = document.createElement('span');
    frame.className = 'oe-thumb';
    frame.setAttribute('aria-hidden', 'true');
    const page = document.createElement('div');
    page.className = 'oe-content';
    page.innerHTML = sanitizeHTML(html);
    page.inert = true;
    // 편집기는 colwidth로 열 너비를 정하지만 보통 HTML에서는 읽지 않는다.
    for (const cell of page.querySelectorAll<HTMLElement>('[colwidth]')) {
      cell.style.width = `${cell.getAttribute('colwidth')!.split(',').reduce((sum, width) => sum + Number(width), 0)}px`;
      if (!/border/.test(cell.getAttribute('style') ?? '')) cell.style.border = '1px solid #bfbfbf';
    }
    for (const table of page.querySelectorAll('table')) table.style.borderCollapse = 'collapse';
    frame.append(page);
    return frame;
  }

  function sampleCard({ name, html }: Template, insert: (html: string) => void) {
    // 견본의 글자가 버튼의 이름으로 읽히지 않게 버튼 밖에 둔다. 견본을 눌러도 버튼이 눌린다.
    const card = document.createElement('div');
    card.className = 'oe-template';
    card.append(thumbnail(html), button(name, name, () => insert(html)));
    return card;
  }

  /** 견본 목록과 안내. 목록을 담은 스크롤 영역을 돌려준다. */
  function samples(panel: HTMLElement, note: string, items: readonly Template[], insert: (html: string) => void) {
    const scroll = document.createElement('div');
    scroll.className = 'oe-template-scroll';
    const list = document.createElement('div');
    list.className = 'oe-template-list';
    scroll.append(list);
    const hint = document.createElement('p');
    hint.textContent = note;
    panel.append(scroll, hint);
    // 견본은 처음 열 때 한 번만 그린다
    panel.addEventListener('oe-open', () => list.append(...items.map((item) => sampleCard(item, insert))), { once: true });
    return scroll;
  }

  function templatePicker() {
    return popup(ICONS.template, t.template, (panel, close) => {
      panel.classList.add('oe-templates');
      const insert = (html: string) => {
        close();
        core.insertHTML(html, 'start');
      };
      const scroll = samples(panel, t.templateHint, actions.templates, insert);
      const store = actions.userTemplates;
      if (!store) return;
      let items: Template[] = [];
      /** 목록을 바꾸거나 다시 읽을 때마다 늘린다. 늦게 온 지난 목록이 새 목록을 덮지 않게 한다. */
      let revision = 0;
      const reload = () => {
        const current = ++revision;
        store.load().then((loaded) => {
          if (current !== revision || JSON.stringify(loaded) === JSON.stringify(items)) return;
          items = loaded;
          draw();
        }, (error) => current === revision && failed(error));
      };

      const heading = (text: string) => Object.assign(document.createElement('div'), { className: 'oe-template-title', textContent: text });
      const mine = document.createElement('div');
      mine.className = 'oe-template-list oe-template-mine';
      const titles = [heading(t.templateMine), heading(t.templateDefault)];
      scroll.prepend(titles[0], mine, titles[1]);

      const form = document.createElement('div');
      form.className = 'oe-template-add';
      const input = document.createElement('input');
      input.type = 'text';
      input.maxLength = 40;
      input.setAttribute('aria-label', t.templateName);
      const error = document.createElement('p');
      error.className = 'oe-link-error';
      error.setAttribute('role', 'alert');
      const fail = (message: string) => {
        if (message) input.setAttribute('aria-invalid', 'true');
        else input.removeAttribute('aria-invalid');
        error.textContent = message;
        error.hidden = !message;
      };
      const failed = (error: unknown) => fail(error instanceof DOMException && error.name === 'QuotaExceededError' ? t.templateFull : format(t.templateFailed, error instanceof Error ? error.message : String(error)));
      const setBusy = (busy: boolean) => {
        input.readOnly = busy;
        save.disabled = busy || core.isEmpty();
      };
      const add = async () => {
        if (save.disabled) return;
        const name = input.value.trim();
        const isUsed = [...items, ...actions.templates].some((item) => item.name === name);
        const problem = !name ? t.templateNoName : isUsed ? t.templateSameName : '';
        fail(problem);
        if (problem) return input.focus();
        // 댓글과 변경 기록은 이 글에만 해당하므로 빼고 저장한다.
        const template = { name, html: core.getHTML({ changes: 'accept', comments: 'remove' }) };
        setBusy(true);
        try {
          await store.add(template);
          items = [template, ...items];
          reload(); // 목록이 오기 전에 추가했으면 나머지도 보이게 한다
          input.value = '';
          draw();
          scroll.scrollTop = 0;
          actions.showMessage(format(t.templateAdded, name));
        } catch (error) {
          failed(error);
        }
        setBusy(false);
      };
      input.oninput = () => fail('');
      input.onkeydown = (event) => {
        if (event.key !== 'Enter' || event.isComposing) return;
        event.preventDefault(); // 편집기를 감싼 폼이 전송되지 않게 한다
        void add();
      };
      const save = button(t.templateAdd, t.templateAdd, () => void add());
      save.classList.add('oe-primary');
      save.title = t.templateAddHint;
      form.append(input, save);
      panel.prepend(form, error);

      /** 되돌릴 수 없으므로 카드 위에서 한 번 더 묻는다. */
      const askDelete = (card: HTMLElement, name: string, from: HTMLElement) => {
        const ask = document.createElement('div');
        ask.className = 'oe-template-ask';
        ask.setAttribute('role', 'group');
        ask.setAttribute('aria-label', format(t.templateDelete, name));
        const yes = button(t.templateDeleteYes, t.templateDeleteYes, async () => {
          yes.disabled = no.disabled = true;
          try {
            await store.remove(name);
          } catch (error) {
            ask.remove();
            return failed(error);
          }
          items = items.filter((item) => item.name !== name);
          reload();
          draw();
          (input.disabled ? panel.querySelector<HTMLElement>('.oe-template .oe-btn') : input)?.focus();
        });
        yes.classList.add('oe-danger');
        const no = button(t.cancel, t.cancel, () => {
          ask.remove();
          from.focus();
        });
        ask.append(Object.assign(document.createElement('span'), { textContent: t.templateDeleteAsk }), yes, no);
        card.append(ask);
        no.focus();
      };
      const draw = () => {
        mine.replaceChildren(...items.map((item) => {
          const card = sampleCard(item, insert);
          const remove = button(ICONS.trash, format(t.templateDelete, item.name), () => askDelete(card, item.name, remove));
          remove.classList.add('oe-template-remove');
          card.append(remove);
          return card;
        }));
        titles[0].hidden = mine.hidden = !items.length;
        titles[1].hidden = !items.length || !actions.templates.length;
      };
      panel.addEventListener('oe-open', () => {
        input.disabled = core.isEmpty();
        setBusy(false);
        input.placeholder = input.disabled ? t.templateEmpty : t.templateName;
        fail('');
        draw(); // 새 목록이 올 때까지 지난번 목록을 보여준다
        reload();
      });
    });
  }

  function signaturePicker() {
    return popup(ICONS.signature, t.signature, (panel, close) => {
      panel.classList.add('oe-list', 'oe-signature');
      const preview = document.createElement('div');
      const hint = document.createElement('p');
      hint.textContent = t.signatureNone;
      const item = (name: string, run: () => void) => {
        const el = button(name, name, () => {
          close();
          run();
        });
        el.classList.add('oe-list-btn');
        return el;
      };
      const insert = item(t.signatureInsert, () => core.insertHTML(actions.signature.get()));
      const save = item(t.signatureSave, () => actions.showMessage(actions.signature.set(core.getSelectionHTML()) ? t.signatureSaved : t.signatureFailed));
      const remove = item(t.signatureRemove, () => actions.signature.set(''));
      panel.append(preview, insert, save, remove, hint);
      panel.addEventListener('oe-open', () => {
        const html = actions.signature.get();
        preview.replaceChildren(...(html ? [thumbnail(html)] : []));
        insert.disabled = !html;
        save.disabled = engine.state.selection.empty;
        remove.hidden = !html;
        hint.hidden = !!html;
      });
    });
  }

  function variablePicker() {
    return popup(ICONS.variable, t.variable, (panel, close) => {
      panel.classList.add('oe-list');
      for (const name of actions.variables) {
        const el = button(name, name, () => {
          close();
          chain().insertContent({ type: 'text', text: `{${name}}`, marks: engine.state.storedMarks?.map((m) => m.toJSON()) ?? engine.state.selection.$from.marks().map((m) => m.toJSON()) }).run();
        });
        el.classList.add('oe-list-btn');
        panel.append(el);
      }
      panel.append(Object.assign(document.createElement('p'), { textContent: t.variableHint }));
    });
  }

  /** 왼쪽의 원본과 비교하며, 이미지나 PDF에서 읽은 글을 고쳐 본문에 넣는다. 창을 닫아도 계속 읽는다. */
  function ocrPicker() {
    return popup(ICONS.ocr, t.ocr, (panel, close) => {
      panel.classList.add('oe-ocr');
      let work: AbortController | null = null;
      let addresses: string[] = [];
      const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
      const pane = (title: string, content: HTMLElement, ...tools: HTMLElement[]) => {
        const el = make('div', 'oe-ocr-pane');
        const head = make('div', 'oe-ocr-title');
        head.append(make('span', '', title), ...tools);
        el.append(head, content);
        return el;
      };

      const input = document.createElement('input');
      Object.assign(input, { type: 'file', multiple: true, hidden: true, accept: 'image/png,image/jpeg,image/gif,image/webp,image/bmp,application/pdf,.pdf' });
      const choose = button(t.ocrChoose, t.ocrChoose, () => input.click());
      const preview = make('div', 'oe-ocr-preview');
      const text = document.createElement('textarea');
      text.spellcheck = false;
      text.setAttribute('aria-label', t.ocrResult);
      const panes = make('div', 'oe-ocr-panes');
      panes.append(pane(t.ocrOriginal, preview, choose, input), pane(t.ocrResult, text));

      const error = make('p', 'oe-link-error');
      error.setAttribute('role', 'alert');
      const status = make('span', '');
      status.setAttribute('role', 'status');
      const bar = document.createElement('progress');
      bar.setAttribute('aria-label', t.ocr);
      const stop = button(t.cancel, t.cancel, () => work?.abort());
      const progress = make('div', 'oe-ocr-progress');
      progress.append(status, bar, stop);
      const check = make('p', 'oe-hint');
      const insert = button(t.ocrInsert, t.ocrInsert, () => {
        close();
        core.insertHTML(textToHTML(text.value));
      });
      insert.classList.add('oe-primary');
      const foot = make('div', 'oe-ocr-foot');
      const state = make('div', '');
      state.append(check, progress);
      foot.append(state, insert);

      const fail = (message: string) => {
        error.textContent = message;
        error.hidden = !message;
      };
      const setBusy = (busy: boolean) => {
        // 누른 버튼이 사라지면 포커스를 잃고, 다음 키에서 창이 닫힌다.
        const isInside = panel.contains(document.activeElement);
        choose.disabled = text.readOnly = busy;
        progress.hidden = !busy;
        check.hidden = busy;
        if (isInside && !panel.hidden) (busy ? stop : choose).focus();
      };
      const setText = (value: string) => {
        text.value = value;
        text.disabled = !value;
        insert.disabled = !value.trim();
        check.textContent = value ? t.ocrCheck : '';
      };
      text.oninput = () => (insert.disabled = !text.value.trim());

      const release = () => {
        addresses.forEach((address) => URL.revokeObjectURL(address));
        addresses = [];
      };
      const showFiles = (files: File[]) => {
        release();
        preview.replaceChildren(...files.map((file) => {
          const address = URL.createObjectURL(file);
          addresses.push(address);
          if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
            return Object.assign(document.createElement('iframe'), { src: `${address}#toolbar=0&navpanes=0&view=FitH`, title: file.name });
          }
          const zoom = button('', t.ocrZoom, () => {
            const isLarge = zoom.getAttribute('aria-pressed') !== 'true';
            zoom.setAttribute('aria-pressed', String(isLarge));
            zoom.title = isLarge ? t.ocrFit : t.ocrZoom;
          });
          zoom.setAttribute('aria-pressed', 'false');
          zoom.replaceChildren(Object.assign(document.createElement('img'), { src: address, alt: file.name }));
          return zoom;
        }));
        preview.scrollTop = 0;
      };

      const read = async (files: File[]) => {
        const current = (work = new AbortController());
        const { signal } = current;
        const found: string[] = [];
        fail('');
        setText('');
        showFiles(files);
        setBusy(true);
        const problems: string[] = [];
        for (const [i, file] of files.entries()) {
          try {
            const show = (ratio?: number) => {
              if (signal.aborted) return;
              const count = files.length > 1 ? ` (${i + 1}/${files.length})` : '';
              status.textContent = format(t.ocrReading, file.name) + count;
              // 얼마나 남았는지 모르면 움직이는 막대로 보여준다.
              if (ratio === undefined) bar.removeAttribute('value');
              else bar.value = (i + ratio) / files.length;
            };
            show();
            const { text: part } = await actions.ocr!(file, { signal, onProgress: show });
            signal.throwIfAborted();
            if (part.trim()) found.push(part.trim());
          } catch (reason) {
            if (signal.aborted) break;
            const { code, message = String(reason) } = (reason ?? {}) as { code?: string; message?: string };
            const problem = format(t.ocrFailed, code && code in t ? t[code as keyof Messages] : message);
            problems.push(files.length > 1 ? `${file.name}: ${problem}` : problem);
          }
        }
        if (work !== current) return; // 편집기가 없어졌다
        work = null;
        setBusy(false);
        if (signal.aborted) return;
        // 여러 파일 중 일부가 실패해도 나머지는 보여준다.
        fail(problems.join('\n'));
        if (found.length) setText(found.join('\n\n'));
        else if (!problems.length) fail(t.ocrNothing);
        if (panel.hidden) actions.showMessage(found.length ? t.ocrDone : error.textContent!);
      };
      input.onchange = () => {
        const files = [...(input.files ?? [])];
        input.value = '';
        if (files.length) void read(files);
      };
      cleanups.push(() => {
        const current = work;
        work = null;
        current?.abort();
        release();
      });
      preview.append(make('p', 'oe-hint', t.ocrHint));
      fail('');
      setText('');
      setBusy(false);
      panel.append(panes, error, foot);
      // 편집기보다 넓어지지 않게 한다. 좁은 화면에서는 화면 너비를 따른다.
      panel.addEventListener('oe-open', () => {
        panel.style.maxWidth = panel.closest('.oe-compact') ? '' : `${panel.closest('.oe-root')!.clientWidth - 12}px`;
      });
    });
  }

  function versionPicker() {
    return popup(ICONS.versions, t.versions, (panel, close) => {
      panel.classList.add('oe-versions');
      const keeper = actions.versions!;
      const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
      let versions: Version[] = [];
      let chosen: { id: string; html: string } | null = null;
      /** 고르거나 창을 다시 열 때마다 늘린다. 늦게 온 응답이 새로 고른 것을 덮지 않게 한다. */
      let revision = 0;

      const form = make('div', 'oe-version-add');
      const input = document.createElement('input');
      Object.assign(input, { type: 'text', maxLength: 60, placeholder: t.versionName });
      input.setAttribute('aria-label', t.versionName);
      const keep = button(t.versionSave, t.versionSave, () => void add());
      form.append(input, keep);
      const error = make('p', 'oe-link-error');
      error.setAttribute('role', 'alert');

      const list = make('div', 'oe-version-list');
      list.setAttribute('role', 'group');
      list.setAttribute('aria-label', t.versions);
      const view = make('div', 'oe-version-view');
      const hint = make('p', 'oe-hint');
      const frame = document.createElement('iframe');
      frame.title = t.versions;
      // 스크립트는 막는다. same-origin은 로그인이 필요한 이미지를 보여주는 데 필요하다.
      frame.setAttribute('sandbox', 'allow-same-origin');
      view.append(hint, frame);
      const panes = make('div', 'oe-version-panes');
      panes.append(list, view);
      const body = make('div', 'oe-version-body');
      body.append(panes);

      const compare = document.createElement('input');
      Object.assign(compare, { type: 'checkbox', checked: true });
      const compareLabel = make('label', 'oe-version-compare');
      compareLabel.append(compare, t.versionCompare);
      const count = make('span', '');
      count.setAttribute('role', 'status');
      const legend = make('p', 'oe-hint', t.versionLegend);
      const restore = button(t.versionRestore, t.versionRestore, () => void apply());
      restore.classList.add('oe-primary');
      const foot = make('div', 'oe-ocr-foot');
      const state = make('div', '');
      const line = make('div', 'oe-version-line');
      line.append(compareLabel, count);
      state.append(line, legend);
      foot.append(state, restore);
      panel.append(form, error, body, foot);

      const fail = (reason?: unknown) => {
        const isFull = reason instanceof DOMException && reason.name === 'QuotaExceededError';
        error.textContent = reason === undefined ? '' : isFull ? t.versionFull : format(t.versionFailed, reason instanceof Error ? reason.message : String(reason));
        error.hidden = !error.textContent;
      };
      const show = () => {
        frame.hidden = !chosen;
        // 창은 연 순간의 크기로 자리를 잡으므로, 숨겨도 자리는 남긴다.
        foot.style.visibility = chosen ? '' : 'hidden';
        hint.hidden = !!chosen;
        hint.textContent = versions.length ? t.versionsPick : t.versionsNone;
        if (!chosen) return;
        const result = core.compareWith(chosen.html);
        count.textContent = result.changes ? format(t.versionChanges, result.changes) : t.versionNoChanges;
        legend.style.visibility = compare.checked && result.changes ? '' : 'hidden';
        restore.disabled = chosen.html === core.getHTML();
        frame.srcdoc = actions.versionPage(compare.checked ? result.html : result.before);
      };
      compare.onchange = show;
      const draw = () => {
        list.replaceChildren(...versions.map((version) => {
          const el = make('button', 'oe-version');
          el.type = 'button';
          el.append(make('strong', '', version.name ?? actions.formatTime(version.savedAt)));
          const detail = [version.name && actions.formatTime(version.savedAt), version.author].filter(Boolean).join(' · ');
          if (detail) el.append(make('span', '', detail));
          el.dataset.id = version.id;
          el.setAttribute('aria-pressed', String(version.id === chosen?.id));
          el.onclick = () => void choose(version.id);
          return el;
        }));
      };
      const choose = async (id: string) => {
        const current = ++revision;
        fail();
        for (const el of list.children as HTMLCollectionOf<HTMLElement>) el.setAttribute('aria-pressed', String(el.dataset.id === id));
        try {
          const html = await keeper.read(id);
          if (current !== revision) return;
          chosen = { id, html };
        } catch (reason) {
          if (current !== revision) return;
          chosen = null;
          fail(reason);
        }
        show();
      };
      const reload = async () => {
        const current = ++revision;
        try {
          const loaded = await keeper.list();
          if (current !== revision) return;
          versions = loaded;
        } catch (reason) {
          if (current === revision) fail(reason);
          return;
        }
        chosen = null;
        draw();
        show();
        if (versions.length) await choose(versions[0].id);
      };
      const add = async () => {
        if (keep.disabled) return;
        keep.disabled = true;
        fail();
        try {
          const isSaved = await keeper.save(core.getHTML(), input.value.trim() || undefined);
          actions.showMessage(isSaved ? t.versionSaved : t.versionSame);
          input.value = '';
          await reload();
        } catch (reason) {
          fail(reason);
        }
        keep.disabled = core.isEmpty();
      };
      input.onkeydown = (event) => {
        if (event.key !== 'Enter' || event.isComposing) return;
        event.preventDefault(); // 편집기를 감싼 폼이 전송되지 않게 한다
        void add();
      };
      const apply = async () => {
        if (!chosen || restore.disabled) return;
        const { html } = chosen;
        restore.disabled = true;
        // 지금 글도 남겨 둔다. 남기지 못해도 실행 취소로 되돌릴 수 있으므로 복원은 한다.
        await keeper.save(core.getHTML()).catch(() => {});
        if (engine.isDestroyed || core.isReadOnly()) return;
        close();
        core.replaceHTML(html);
        core.focus();
        actions.showMessage(t.versionRestored);
      };
      panel.addEventListener('oe-open', () => {
        panel.style.maxWidth = panel.closest('.oe-compact') ? '' : `${panel.closest('.oe-root')!.clientWidth - 12}px`;
        keep.disabled = core.isEmpty();
        fail();
        void reload();
      });
      fail();
      draw();
      show();
    });
  }

  function splitPicker() {
    return popup(ICONS.split, t.split, (panel, close) => {
      panel.classList.add('oe-split');
      const fields = document.createElement('div');
      fields.className = 'oe-split-fields';
      const field = (name: string) => {
        const label = document.createElement('label');
        const input = document.createElement('input');
        Object.assign(input, { type: 'number', className: 'oe-number', min: '1', max: String(MAX_SPLIT) });
        input.onkeydown = (event) => {
          if (event.key !== 'Enter' || event.isComposing) return;
          event.preventDefault(); // 편집기를 감싼 폼이 전송되지 않게 한다
          apply();
        };
        label.append(name, input);
        fields.append(label);
        return input;
      };
      const columns = field(t.splitColumns);
      const rows = field(t.splitRows);
      const read = (input: HTMLInputElement) => Math.min(MAX_SPLIT, Math.max(1, Math.round(Number(input.value)) || 1));
      const apply = () => {
        close();
        core.splitCells(read(rows), read(columns));
      };
      panel.append(fields, actionsRow(close, apply));
      panel.addEventListener('oe-open', () => {
        const size = core.getSplitSize();
        columns.value = String(size?.columns ?? 2);
        rows.value = String(size?.rows ?? 1);
        columns.focus();
        columns.select();
      });
    });
  }

  /** 패널에 세로로 놓는, 이름이 보이는 버튼 */
  function listButton(icon: Icon, name: string, run: () => void, enabled?: () => boolean) {
    const el = button(icon, name, run, { enabled });
    el.classList.add('oe-list-btn');
    el.append(name);
    return el;
  }

  /** 여러 칸을 옮길 수 있도록 눌러도 닫지 않는다. */
  function movePicker() {
    return popup(ICONS.moveLines, t.moveLines, (panel) => {
      panel.classList.add('oe-list');
      const item = (icon: Icon, name: string, direction: MoveDirection, key: string) => {
        const el = listButton(icon, name, () => core.moveTableLine(direction), () => core.canMoveTableLine(direction));
        el.dataset.key = `Alt+Shift+${key}`;
        panel.append(el);
      };
      item(ICONS.moveUp, t.moveUp, 'up', '↑');
      item(ICONS.moveDown, t.moveDown, 'down', '↓');
      item(ICONS.moveLeft, t.moveLeft, 'left', '←');
      item(ICONS.moveRight, t.moveRight, 'right', '→');
    });
  }

  function distributePicker() {
    return popup(ICONS.distribute, t.distribute, (panel, close) => {
      panel.classList.add('oe-list');
      panel.append(
        listButton(ICONS.distributeColumns, t.distributeColumns, () => (close(), core.distributeColumns())),
        listButton(ICONS.distributeRows, t.distributeRows, () => (close(), core.distributeRows())),
      );
    });
  }

  function sortPicker() {
    return popup(ICONS.sort, t.sort, (panel, close) => {
      panel.classList.add('oe-list');
      const hint = document.createElement('p');
      const can = () => core.canSortTable();
      panel.append(
        listButton(ICONS.sortAsc, t.sortAsc, () => (close(), core.sortTable('asc')), can),
        listButton(ICONS.sortDesc, t.sortDesc, () => (close(), core.sortTable('desc')), can),
        hint,
      );
      panel.addEventListener('oe-open', () => (hint.textContent = can() ? t.sortHint : t.sortBlocked));
    });
  }

  /** 넣기 전에 값을 보여준다. */
  function totalPicker() {
    return popup(ICONS.total, t.total, (panel, close) => {
      panel.classList.add('oe-list');
      const hint = document.createElement('p');
      const item = (mode: TotalMode, name: string) => {
        const el = document.createElement('button');
        const value = document.createElement('b');
        Object.assign(el, { type: 'button', className: 'oe-btn oe-list-btn' });
        el.onmousedown = (event) => event.preventDefault(); // 본문 선택 유지
        el.onclick = () => {
          close();
          core.insertTableTotal(mode, name);
        };
        el.append(name, value);
        panel.append(el);
        return { mode, el, value };
      };
      const items = [item('sum', t.totalSum), item('average', t.totalAverage)];
      panel.append(hint);
      panel.addEventListener('oe-open', () => {
        for (const { mode, el, value } of items) {
          const texts = core.getTableTotal(mode);
          el.disabled = !texts;
          value.textContent = texts?.join(' / ') ?? '';
        }
        const mode = items.find(({ el }) => !el.disabled)?.mode;
        hint.textContent = !mode ? t.totalHint : core.isTableTotalAuto(mode) ? t.totalAuto : t.totalFixed;
      });
    });
  }

  function linkPicker() {
    const active = () => engine.isActive('link');
    return popup(ICONS.link, t.link, (panel, close) => {
      panel.classList.add('oe-link');
      const field = (name: string) => {
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'text';
        label.append(name, input);
        input.onkeydown = (event) => {
          if (event.key !== 'Enter' || event.isComposing) return;
          event.preventDefault(); // 편집기를 감싼 폼이 전송되지 않게 한다
          apply();
        };
        panel.append(label);
        return input;
      };
      const url = field(t.linkUrl);
      url.inputMode = 'url';
      url.spellcheck = false;
      url.placeholder = 'https://';
      const text = field(t.linkText);
      const error = document.createElement('p');
      error.className = 'oe-link-error';
      error.setAttribute('role', 'alert');
      url.oninput = () => {
        url.removeAttribute('aria-invalid');
        error.textContent = '';
      };
      let original = '';
      const remove = () => {
        close();
        chain().extendMarkRange('link').unsetLink().run();
      };
      const apply = () => {
        if (!url.value.trim() && active()) return remove();
        const href = url.value === original && original ? original : toHref(url.value);
        if (!href) {
          url.setAttribute('aria-invalid', 'true');
          error.textContent = t.linkInvalid;
          return url.focus();
        }
        close();
        if (engine.state.selection.empty && !active()) {
          const label = text.value.trim() || url.value.trim();
          chain().insertContent({ type: 'text', text: label, marks: [{ type: 'link', attrs: { href } }] }).run();
        } else chain().extendMarkRange('link').setLink({ href }).run();
      };
      const unlink = button(t.linkRemove, t.linkRemove, remove);
      panel.append(error, actionsRow(close, apply, unlink));
      panel.addEventListener('oe-open', () => {
        original = engine.getAttributes('link').href ?? '';
        url.value = original;
        url.dispatchEvent(new Event('input'));
        text.value = '';
        // 글자를 선택했거나 링크 안이면 있는 글자에 링크를 건다.
        text.parentElement!.hidden = !engine.state.selection.empty || active();
        unlink.hidden = !active();
        url.focus();
        url.select();
      });
    }, active);
  }

  function videoPicker() {
    return popup(ICONS.video, t.video, (panel, close) => {
      panel.classList.add('oe-link');
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'text';
      input.inputMode = 'url';
      input.spellcheck = false;
      input.placeholder = 'https://youtu.be/…';
      label.append(t.videoUrl, input);
      const hint = document.createElement('p');
      hint.className = 'oe-hint';
      hint.textContent = t.videoHint;
      const error = document.createElement('p');
      error.className = 'oe-link-error';
      error.setAttribute('role', 'alert');
      const apply = () => {
        if (core.insertVideo(input.value)) return close();
        input.setAttribute('aria-invalid', 'true');
        error.textContent = t.videoInvalid;
        input.focus();
      };
      input.oninput = () => {
        input.removeAttribute('aria-invalid');
        error.textContent = '';
      };
      input.onkeydown = (event) => {
        if (event.key !== 'Enter' || event.isComposing) return;
        event.preventDefault(); // 편집기를 감싼 폼이 전송되지 않게 한다
        apply();
      };
      panel.append(label, hint, error, actionsRow(close, apply));
      panel.addEventListener('oe-open', () => {
        input.value = '';
        input.dispatchEvent(new Event('input'));
        input.focus();
      });
    });
  }

  /** 패널 아래쪽의 취소와 적용 버튼 */
  function actionsRow(close: () => void, apply: () => void, first?: HTMLElement) {
    const row = document.createElement('div');
    row.className = 'oe-color-row oe-color-actions';
    const ok = button(t.colorApply, t.colorApply, apply);
    ok.classList.add('oe-primary');
    const cancel = button(t.cancel, t.cancel, () => {
      close();
      core.focus();
    });
    row.append(...(first ? [first] : []), cancel, ok);
    return row;
  }

  /**
   * px를 적는 칸. Enter를 누르거나 칸을 벗어나면 적용하고, 화살표로 바꾸면 바로 적용된다.
   * empty를 주면 비워 둘 수 있고, 그때 그 글자를 흐리게 보여준다.
   */
  function numberField({ label, title, min, empty, current, apply: write }: { label: string; title: string; min: number; empty?: string; current: () => number | null; apply: (value: number | null) => void }) {
    const input = document.createElement('input');
    input.type = 'number';
    input.min = String(min);
    input.className = 'oe-number';
    input.placeholder = empty ?? '';
    input.setAttribute('aria-label', title);
    input.title = title;
    let target = -1;
    let shown: number | null = null;
    const read = () => {
      const value = current();
      return value === null ? null : Math.round(value);
    };
    const sync = () => {
      shown = read();
      input.value = String(shown ?? '');
    };
    const apply = () => {
      const value = Math.round(Number(input.value)) || null;
      const valid = value ? value > 0 : empty !== undefined && !input.validity.badInput;
      // 다른 곳을 눌러 칸을 벗어났으면 새로 고른 것을 바꾸지 않는다.
      if (valid && engine.state.selection.from === target && value !== read()) write(value);
      sync(); // 범위를 벗어나게 적었으면 실제로 적용된 값을 보여준다
    };
    input.onfocus = () => {
      target = engine.state.selection.from;
      input.select();
    };
    input.onchange = apply;
    input.onkeydown = (event) => {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault(); // 편집기를 감싼 폼이 보내지지 않게 한다
      apply();
      input.select();
    };
    updaters.push(() => {
      // 적는 중에는 지우지 않되, 다른 버튼 등으로 값이 바뀌었으면 새 값을 보여준다.
      if (document.activeElement !== input || read() !== shown) sync();
    });
    const element = document.createElement('label');
    element.className = 'oe-number-field';
    element.append(label, input, 'px');
    return { element, apply };
  }

  function fileButton(icon: Icon, title: string, insert: (files: File[]) => Promise<void>, enabled?: () => boolean, accept = 'image/png,image/jpeg,image/gif,image/webp,image/bmp') {
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = accept;
    file.multiple = true;
    file.hidden = true;
    file.onchange = () => {
      void insert([...(file.files ?? [])]).catch(actions.showError);
      file.value = '';
    };
    const wrap = document.createElement('div');
    wrap.append(button(icon, title, () => file.click(), { enabled }), file);
    return wrap;
  }

  function popup(label: string | Icon, title: string, build: (panel: HTMLElement, close: () => void) => void, active?: () => boolean) {
    const wrap = document.createElement('div');
    wrap.className = 'oe-picker';
    const panel = document.createElement('div');
    panel.className = 'oe-panel';
    panel.hidden = true;
    /** 좁은 화면에서는 버튼 바로 아래에, 화면 안에 들어오게 놓는다. */
    const placeCompact = () => {
      if (panel.hidden || !wrap.closest('.oe-compact')) return;
      const screen = window.visualViewport;
      const [screenTop, height] = [screen?.offsetTop ?? 0, screen?.height ?? innerHeight];
      const bar = wrap.getBoundingClientRect();
      const below = screenTop + height - bar.bottom - 12;
      const above = bar.top - screenTop - 12;
      const room = Math.min(440, Math.max(below, above, 120));
      Object.assign(panel.style, { top: '0px', left: '0px', maxHeight: `${room}px` });
      // 페이지에 transform을 준 요소가 있으면 화면이 아니라 그 요소가 기준이 된다.
      const box = panel.getBoundingClientRect();
      const top = below >= Math.min(box.height, above) ? bar.bottom + 4 : bar.top - box.height - 4;
      const left = Math.max(8, Math.min(bar.left, innerWidth - box.width - 8));
      Object.assign(panel.style, { top: `${top - box.top}px`, left: `${left - box.left}px` });
    };
    const onScroll = (event: Event) => {
      if (!(event.target instanceof Node && panel.contains(event.target))) placeCompact();
    };
    document.addEventListener('scroll', onScroll, true);
    window.visualViewport?.addEventListener('resize', placeCompact);
    cleanups.push(() => {
      document.removeEventListener('scroll', onScroll, true);
      window.visualViewport?.removeEventListener('resize', placeCompact);
    });
    const toggle = button(label, title, () => {
      panel.hidden = !panel.hidden;
      toggle.setAttribute('aria-expanded', String(!panel.hidden));
      if (panel.hidden) return;
      panel.dispatchEvent(new Event('oe-open'));
      // 편집기 오른쪽 밖으로 나가지 않게 민다.
      panel.style.left = '0px';
      panel.style.top = '';
      panel.style.maxHeight = '';
      if (wrap.closest('.oe-compact')) return placeCompact();
      const box = panel.getBoundingClientRect();
      const root = wrap.closest('.oe-root')!.getBoundingClientRect();
      const over = box.right - root.right + 6;
      // 편집기가 창보다 좁으면 왼쪽을 맞춘다.
      if (over > 0) panel.style.left = `${Math.max(-over, root.left + 6 - box.left)}px`;
      // 화면 아래로 넘치고 위에 자리가 있으면 위로 연다.
      if (box.bottom > innerHeight && wrap.getBoundingClientRect().top > box.height + 4) panel.style.top = `${-box.height - 4}px`;
    }, { active });
    const close = () => {
      panel.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
    };
    closers.push(close);
    toggle.setAttribute('aria-expanded', 'false');
    toggle.classList.add('oe-has-panel');
    const onMouseDown = (event: MouseEvent) => {
      if (!wrap.contains(event.target as Node)) close();
    };
    wrap.onkeydown = (event) => {
      if (event.key !== 'Escape' || panel.hidden) return;
      event.stopPropagation(); // 패널 안에서 연 패널만 닫는다
      close();
      toggle.focus();
    };
    // 본문에 입력하거나 단축키를 쓰면 닫는다.
    const onKeyDown = (event: KeyboardEvent) => {
      if (panel.hidden || wrap.contains(event.target as Node)) return;
      // Escape는 패널 안에서 연 패널부터 하나씩 닫는다.
      if (event.key !== 'Escape' || !panel.querySelector('.oe-panel:not([hidden])')) close();
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    build(panel, close);
    cleanups.push(() => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    });
    wrap.append(toggle, panel);
    return wrap;
  }

  function gridButton(label: string, title: string, run: () => void) {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = label;
    el.setAttribute('aria-label', title);
    el.onmousedown = (event) => event.preventDefault();
    el.onclick = run;
    return el;
  }

  function tablePicker() {
    return popup(ICONS.table, t.table, (panel, close) => {
      const label = document.createElement('div');
      label.textContent = t.tablePick;
      const grid = document.createElement('div');
      grid.className = 'oe-grid';
      const highlight = (r: number, c: number) => {
        label.textContent = format(t.tableSize, r, c);
        [...grid.children].forEach((cell, i) => cell.classList.toggle('oe-on', Math.floor(i / 8) < r && i % 8 < c));
      };
      for (let r = 1; r <= 8; r++) {
        for (let c = 1; c <= 8; c++) {
          const cell = gridButton('', format(t.tableInsert, r, c), () => {
            close();
            core.insertTable(r, c);
          });
          cell.onmouseenter = cell.onfocus = () => highlight(r, c);
          grid.append(cell);
        }
      }
      panel.append(grid, label);
    });
  }

  function symbolPicker() {
    return popup(ICONS.symbol, t.symbol, (panel) => {
      panel.classList.add('oe-symbols');
      for (const [name, chars] of SYMBOLS) {
        const title = document.createElement('div');
        title.textContent = t[name];
        const grid = document.createElement('div');
        grid.className = 'oe-symbol-grid';
        grid.append(...[...chars].map((ch) => gridButton(ch, ch, () => chain().insertContent({ type: 'text', text: ch }).run())));
        panel.append(title, grid);
      }
    });
  }

  /** 색을 고른 뒤 적용을 눌러야 반영된다. instant면 고르는 즉시 반영하고, 적용은 색상 코드를 입력했을 때 쓴다. */
  function colorPicker(icon: string | Icon, title: string, options: ColorOptions) {
    let last: string | null = options.initial;
    const wrap = popup(icon, title, (panel, close) => {
      panel.classList.add('oe-colors');
      let value: string | null = null;
      const swatches: HTMLElement[] = [];
      const palette = (title: string, colors: string[], names: string[] = []) => {
        const heading = document.createElement('div');
        heading.className = 'oe-palette-title';
        heading.textContent = title;
        const grid = document.createElement('div');
        grid.className = 'oe-palette';
        grid.setAttribute('role', 'group');
        grid.setAttribute('aria-label', title);
        colors.forEach((color, i) => {
          const name = names[i] ?? color;
          const el = gridButton('', name, () => pick(color));
          el.dataset.color = color;
          el.title = name;
          el.style.backgroundColor = color;
          el.ondblclick = apply;
          grid.append(el);
          swatches.push(el);
        });
        panel.append(heading, grid);
      };
      const sample = document.createElement('span');
      sample.className = 'oe-color-sample';
      const code = document.createElement('input');
      code.type = 'text';
      code.maxLength = 7;
      code.spellcheck = false;
      code.setAttribute('aria-label', t.colorCode);
      const more = document.createElement('input');
      more.type = 'color';
      const moreLabel = document.createElement('label');
      moreLabel.className = 'oe-btn oe-more-colors';
      moreLabel.append(t.moreColors, more);

      const show = (next: string | null, typing = false) => {
        value = next;
        sample.style.backgroundColor = next ?? '';
        sample.classList.toggle('oe-no-color', !next);
        if (!typing) code.value = next ?? '';
        if (next) more.value = next;
        code.removeAttribute('aria-invalid');
        for (const el of swatches) el.setAttribute('aria-pressed', String(el.dataset.color === next));
      };
      const apply = () => {
        if (!value && !options.none) code.setAttribute('aria-invalid', 'true');
        if (code.getAttribute('aria-invalid')) return code.focus();
        close();
        options.apply(value);
        if (value) toggle.style.setProperty('--oe-color', (last = value));
      };
      const pick = (next: string | null) => {
        show(next);
        if (options.instant) apply();
      };
      palette(t.recommended, options.recommended, options.names.split(','));
      palette(t.allColors, PALETTE);
      more.oninput = () => show(more.value);
      more.onchange = () => pick(more.value); // 색 선택 창에서 끄는 동안이 아니라 다 고른 뒤에 반영한다
      code.oninput = () => {
        const text = code.value.trim().replace(/^#?/, '#').toLowerCase();
        if (/^#([\da-f]{3}|[\da-f]{6})$/.test(text)) show(text.length === 4 ? text.replace(/[\da-f]/g, '$&$&') : text, true);
        else if (text === '#') show(null, true);
        else code.setAttribute('aria-invalid', 'true');
      };
      code.onkeydown = (event) => {
        if (event.key !== 'Enter' || event.isComposing) return;
        event.preventDefault(); // 편집기를 감싼 폼이 전송되지 않게 한다
        apply();
      };
      const current = document.createElement('div');
      current.className = 'oe-color-row';
      current.append(sample, code, moreLabel);
      const none = options.none ? button(options.none, options.none, () => pick(null)) : undefined;
      panel.append(current, actionsRow(close, apply, none));
      panel.addEventListener('oe-open', () => {
        show(toHexColor(options.current()) ?? (options.showCurrentOnly ? null : last));
      });
    });
    const toggle = wrap.querySelector('button')!;
    toggle.classList.add('oe-color');
    toggle.style.setProperty('--oe-color', options.initial);
    return wrap;
  }

  function trackPicker() {
    const wrap = popup(ICONS.track, t.trackTitle, (panel) => {
      panel.classList.add('oe-changes');
      const toggle = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.onchange = () => core.setTracking(box.checked);
      toggle.append(box, t.trackOn);
      const acceptAll = button(t.acceptAll, t.acceptAll, () => core.acceptChange());
      const rejectAll = button(t.rejectAll, t.rejectAll, () => core.rejectChange());
      const bar = document.createElement('div');
      bar.className = 'oe-group';
      bar.append(acceptAll, rejectAll);
      const list = document.createElement('ul');
      const names = { insert: t.changeInsert, delete: t.changeDelete, format: t.changeFormat };
      let shown: unknown = null;
      const render = () => {
        box.checked = core.isTracking();
        if (panel.hidden || shown === engine.state.doc) return;
        shown = engine.state.doc;
        const changes = core.getChanges();
        acceptAll.disabled = rejectAll.disabled = !changes.length;
        list.replaceChildren(
          ...changes.slice(0, 200).map((change) => {
            const li = document.createElement('li');
            li.dataset.type = change.type;
            const text = document.createElement('div');
            text.textContent = `${names[change.type]}: ${change.text.slice(0, 60) || '¶'}`;
            const who = document.createElement('small');
            who.textContent = [change.author, change.at?.toLocaleString()].filter(Boolean).join(' · ');
            const label = (action: string) => `${action}: ${text.textContent}`;
            const actionsRow = document.createElement('div');
            const accept = button(t.accept, label(t.accept), () => core.acceptChange(change.id));
            const reject = button(t.reject, label(t.reject), () => core.rejectChange(change.id));
            actionsRow.append(accept, reject);
            li.append(text, who, actionsRow);
            return li;
          }),
        );
        if (!changes.length) list.append(Object.assign(document.createElement('li'), { textContent: t.noChanges }));
      };
      updaters.push(render);
      panel.addEventListener('oe-open', () => {
        shown = null;
        render();
      });
      panel.append(toggle, bar, list);
    });
    const opener = wrap.querySelector('button')!;
    updaters.push(() => opener.classList.toggle('oe-tracking', core.isTracking()));
    return wrap;
  }

  function footnotePicker() {
    return popup(ICONS.footnote, t.footnote, (panel, close) => {
      panel.classList.add('oe-notes');
      const form = createNoteForm(core, t, (ok) => {
        if (!ok) actions.showMessage(t.footnoteFailed);
        close();
        core.focus();
      });
      panel.append(form.element);
      panel.addEventListener('oe-open', () => {
        form.render(true);
        form.input.focus();
      });
    });
  }

  function commentPicker() {
    return popup(ICONS.comment, t.comment, (panel, close) => {
      panel.classList.add('oe-comments');
      const { input, run } = commentField(t.commentPlaceholder, (text) => {
        if (!core.addComment(text)) actions.showMessage(t.commentFailed);
        close();
        core.focus();
      });
      const add = button(t.commentAdd, t.commentAdd, run);
      add.classList.add('oe-primary');
      const compose = document.createElement('div');
      compose.className = 'oe-comment-new';
      compose.append(input, add);
      const hint = document.createElement('p');
      hint.className = 'oe-hint';
      hint.textContent = t.commentHint;
      const threads = createThreads(core, t, ({ pos, quote }) => {
        close();
        engine.view.focus();
        engine.chain().setTextSelection(pos + (quote ? 1 : 0)).scrollIntoView().run();
      });
      const render = () => {
        if (panel.hidden) return;
        const { selection } = engine.state;
        const canAdd = !selection.empty && !('node' in selection);
        compose.hidden = !canAdd;
        hint.hidden = canAdd;
        threads.render(core.getComments());
      };
      updaters.push(render);
      panel.append(compose, hint, threads.element);
      panel.addEventListener('oe-open', () => {
        render();
        if (!compose.hidden) input.focus();
      });
    });
  }

  function borderPicker() {
    return popup(ICONS.border, t.border, (panel, close) => {
      panel.classList.add('oe-borders');
      const updates: (() => void)[] = [];
      const update = () => updates.forEach((run) => run());
      const section = (title: string, className: string, ...items: HTMLElement[]) => {
        const el = document.createElement('div');
        el.className = className;
        el.setAttribute('role', 'group');
        el.setAttribute('aria-label', title);
        el.append(...items);
        return el;
      };
      /** 선을 직접 보여주는 버튼 */
      const lineButton = (title: string, css: string, pick: () => void, isOn: () => boolean) => {
        const el = button('', title, () => {
          pick();
          update();
        });
        const sample = document.createElement('i');
        sample.style.borderTop = css;
        el.append(sample);
        updates.push(() => el.setAttribute('aria-pressed', String(isOn())));
        return el;
      };
      const styles = ([['solid', t.solid], ['dashed', t.dashed], ['dotted', t.dotted], ['double', t.double]] as const).map(([style, label]) =>
        lineButton(label, `${style === 'double' ? 3 : 1}px ${style}`, () => (borderLine.style = style), () => borderLine.style === style),
      );
      const widths = ([1, 2, 3] as const).map((width) => {
        const isOn = () => (borderLine.style === 'double' ? 3 : borderLine.width) === width;
        const el = lineButton(`${width}px`, `${width}px solid`, () => (borderLine.width = width), isOn);
        updates.push(() => (el.disabled = borderLine.style === 'double'));
        return el;
      });

      const place = (icon: Icon, label: string, title: string, run: () => void) => {
        const el = button(icon, title, run);
        el.setAttribute('aria-label', label);
        el.append(label);
        return el;
      };
      const mode = (value: BorderMode, icon: Icon, label: string) => {
        // 한쪽 선은 여러 개를 이어서 고르므로 창을 닫지 않고, 다시 누르면 지운다.
        const toggles = !['all', 'outer', 'inner', 'none'].includes(value);
        const el = place(icon, label, label, () => {
          chain().setCellBorders(value, toggles && core.hasCellBorders(value, borderLine) ? null : borderLine).run();
          if (toggles) update();
          else close();
        });
        updates.push(() => {
          const state = core.hasCellBorders(value, borderLine);
          el.disabled = state === null;
          if (toggles) el.setAttribute('aria-pressed', String(!!state));
        });
        return el;
      };
      const penButton = (value: PenMode, icon: Icon, label: string) => {
        const el = place(icon, label, value === 'draw' ? t.borderDrawHint : t.borderEraseHint, () => {
          pen.set(pen.mode() === value ? null : value);
          close();
        });
        updates.push(() => el.setAttribute('aria-pressed', String(pen.mode() === value)));
        return el;
      };

      const color = colorPicker(t.borderColor, t.borderColor, {
        initial: borderLine.color,
        recommended: TEXT_COLORS,
        names: t.textColorNames,
        current: () => borderLine.color,
        apply: (v) => {
          borderLine.color = v!;
          update();
        },
      });
      const line = document.createElement('div');
      line.className = 'oe-border-line';
      line.append(color, section(t.borderStyle, 'oe-line-options', ...styles), section(t.borderWidth, 'oe-line-options', ...widths));
      const places = section(
        t.borderPlace,
        'oe-border-places',
        mode('all', ICONS.borderAll, t.borderAll),
        mode('outer', ICONS.borderOuter, t.borderOuter),
        mode('inner', ICONS.borderInner, t.borderInner),
        mode('none', ICONS.borderNone, t.borderNone),
        mode('top', ICONS.borderTop, t.borderTop),
        mode('bottom', ICONS.borderBottom, t.borderBottom),
        mode('left', ICONS.borderLeft, t.borderLeft),
        mode('right', ICONS.borderRight, t.borderRight),
        mode('horizontal', ICONS.borderHorizontal, t.borderHorizontal),
        mode('vertical', ICONS.borderVertical, t.borderVertical),
        penButton('draw', ICONS.borderDraw, t.borderDraw),
        penButton('erase', ICONS.borderErase, t.borderErase),
      );
      panel.append(line, places);
      panel.addEventListener('oe-open', update);
      updaters.push(() => {
        if (!panel.hidden) update();
      });
    }, () => pen.mode() !== null);
  }

  let collapsed = false;
  const fold = collapsible ? button(ICONS.fold, t.toolbarFold, () => setCollapsed(!collapsed)) : null;
  if (fold) {
    fold.classList.add('oe-fold');
    corner.append(fold);
  }
  // 접기 버튼이 있으면 더보기 자리도 늘 비워 두어, 접고 펼 때 맨 윗줄이 달라지지 않게 한다.
  element.style.setProperty('--oe-corner', String(corner.childElementCount));
  element.style.setProperty('--oe-reserve', String(corner.childElementCount + (fold ? 1 : 0)));
  if (corner.childElementCount) element.append(corner);

  // 접었을 때 보이는 마지막 도구 뒤에 놓인다. 누르면 나머지 도구가 본문을 밀지 않고 그 위에 뜬다.
  let expanded = false;
  let foldedHeight = 0;
  let barWidth = 0;
  const more = button(ICONS.more, t.toolbarMore, () => setExpanded(!expanded));
  more.classList.add('oe-more');
  more.setAttribute('aria-expanded', 'false');
  more.hidden = true;
  (tableRow.parentElement ? tableRow : main).after(more);
  function setExpanded(value: boolean) {
    if (value === expanded) return;
    closers.forEach((close) => close());
    if (value) foldedHeight = element.offsetHeight;
    expanded = value;
    more.setAttribute('aria-expanded', String(value));
    element.classList.toggle('oe-expanded', value);
    element.classList.toggle('oe-collapsed', collapsed && !value);
    tableRow.hidden = collapsed && !value;
    foldLines();
    keepStop();
  }
  const onOutside = (event: Event) => {
    if (expanded && !element.contains(event.target as Node)) setExpanded(false);
  };
  // 본문을 누르거나 쓰기 시작하거나, 찾기 막대처럼 다른 곳으로 옮겨 가면 닫는다.
  const onOutsideFocus = (event: FocusEvent) => {
    if (!engine.view.dom.contains(event.target as Node)) onOutside(event);
  };
  const onMoreKey = (event: KeyboardEvent) => {
    if (!expanded || event.defaultPrevented) return;
    // 도구에서 연 창이 있으면 그 창부터 닫는다.
    if (event.key === 'Escape' && element.querySelector('.oe-panel:not([hidden])')) return;
    if (!element.contains(event.target as Node)) {
      if (event.key === 'Escape') event.preventDefault(); // 전체 화면까지 끝내지 않는다
      return setExpanded(false);
    }
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    setExpanded(false);
    more.focus();
  };
  document.addEventListener('mousedown', onOutside);
  document.addEventListener('focusin', onOutsideFocus);
  document.addEventListener('keydown', onMoreKey, true);
  cleanups.push(() => {
    document.removeEventListener('mousedown', onOutside);
    document.removeEventListener('focusin', onOutsideFocus);
    document.removeEventListener('keydown', onMoreKey, true);
  });

  // 행을 숨기면 본문이 움직여 표 드래그를 방해하므로, 자리는 유지하고 비활성으로만 바꾼다.
  const refresh = () => {
    updaters.forEach((update) => update());
    tableRow.classList.toggle('oe-inactive', !engine.isActive('table'));
    tableRow.inert = !engine.isActive('table');
  };
  // 툴바 전체는 Tab 한 번으로 지나가고, 안에서는 화살표로 옮긴다 (WAI-ARIA toolbar 방식).
  let tabStop: HTMLElement | null = null;
  const stops = () =>
    [...element.querySelectorAll<HTMLElement>('button, select, input:not([hidden])')].filter(
      (el) => !el.closest('.oe-panel, .oe-folded, [inert], [hidden]') && !(el as HTMLButtonElement).disabled,
    );
  const setStop = (el: HTMLElement | undefined) => {
    tabStop = el ?? null;
    for (const item of element.querySelectorAll<HTMLElement>('button, select, input')) {
      if (!item.closest('.oe-panel')) item.tabIndex = item === el ? 0 : -1;
    }
  };
  element.addEventListener('focusin', (event) => {
    const el = event.target as HTMLElement;
    if (!el.closest('.oe-panel')) setStop(el);
  });
  element.addEventListener('keydown', (event) => {
    const el = event.target as HTMLElement;
    if (el.closest('.oe-panel') || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === 'Escape' && !element.querySelector('.oe-panel:not([hidden])')) return core.focus();
    const list = stops();
    const at = list.indexOf(el);
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: list.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    list[(next + list.length) % list.length]?.focus();
  });
  const keepStop = () => {
    if (!tabStop || (tabStop as HTMLButtonElement).disabled || tabStop.closest('.oe-folded, [inert], [hidden]')) setStop(stops()[0]);
  };
  /** 접으면 맨 윗줄만 남긴다. 줄바꿈은 너비에 따라 달라지므로, 자리는 그대로 두고 둘째 줄부터 보이지 않게 한다. */
  function foldLines() {
    const groups = [...main.children] as HTMLElement[];
    const isFolded = (el: HTMLElement) => el.offsetTop > groups[0].offsetTop;
    for (const el of groups) el.classList.toggle('oe-folded', collapsed && !expanded && isFolded(el));
    const last = groups.filter((el) => !isFolded(el)).at(-1);
    more.hidden = !collapsed || !(tableRow.parentElement || groups.some(isFolded));
    if (last && !expanded) more.style.left = `${last.offsetLeft + last.offsetWidth}px`;
    // 커진 만큼 아래 여백을 줄여 본문이 움직이지 않게 한다.
    element.style.marginBottom = expanded ? `${foldedHeight - element.offsetHeight}px` : '';
    // 줄 끝에 놓인 묶음은 구분선을 그리지 않는다.
    for (const el of element.querySelectorAll<HTMLElement>('.oe-row > .oe-group')) {
      const next = el.nextElementSibling as HTMLElement | null;
      el.classList.toggle('oe-line-end', !!next && next.offsetTop > el.offsetTop);
    }
  }
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    if (element.offsetWidth !== barWidth) setExpanded(false); // 접었을 때의 자리가 달라진다
    barWidth = element.offsetWidth;
    foldLines();
    if (collapsed) keepStop();
  }) : null;
  observer?.observe(main);
  observer?.observe(tableRow);
  cleanups.push(() => observer?.disconnect());
  function setCollapsed(value: boolean) {
    if (value === collapsed) return;
    setExpanded(false);
    const focused = element.contains(document.activeElement) ? document.activeElement : null;
    collapsed = value;
    closers.forEach((close) => close());
    pen.set(null);
    element.classList.toggle('oe-collapsed', value);
    tableRow.hidden = value;
    foldLines();
    if (fold) {
      fold.title = value ? t.toolbarUnfold : t.toolbarFold;
      fold.setAttribute('aria-label', fold.title);
    }
    // 펼치면 접기 버튼이 아니라 첫 도구부터 시작한다.
    if (document.activeElement !== fold) tabStop = null;
    keepStop();
    // 숨긴 도구에 있던 커서를 잃지 않게 한다.
    if (focused?.closest('.oe-folded, [hidden]')) (fold ?? core).focus();
  }
  const off = core.on('selection', () => {
    refresh();
    keepStop();
  });
  refresh();
  setStop(stops()[0]);

  return {
    element,
    /** 글자를 선택했을 때 보여줄 도구. 없으면 null */
    selectionTools: selectionTools.childElementCount ? selectionTools : null,
    /** 이미지를 선택했을 때 보여줄 크기 버튼 */
    imageTools,
    /** 커서가 놓인 글자의 댓글 */
    commentTools: cursorThreads.element,
    /** 선택한 각주의 내용 */
    noteTools: noteForm.element,
    hasItems: items.length > 0,
    isCollapsed: () => collapsed,
    setCollapsed,
    refresh,
    focus: () => (tabStop ?? stops()[0])?.focus(),
    /** 도구를 누른 것과 같다. 창이 열리는 도구면 첫 칸에 커서를 둔다. */
    use(item: ToolbarItem): boolean {
      const tool = tools.get(item);
      const control = tool?.matches('button, select') ? tool : tool?.querySelector<HTMLElement>('button, select');
      refresh();
      if (!tool || !control || tool.inert || (control as HTMLButtonElement).disabled || element.hidden) return false;
      const opens = control.classList.contains('oe-has-panel');
      if (opens || control instanceof HTMLSelectElement) {
        if (tool.closest('.oe-folded')) setExpanded(true);
        if (control.getAttribute('aria-expanded') !== 'true' && opens) control.click();
        const panel = tool.querySelector<HTMLElement>('.oe-panel');
        if (!opens) control.focus();
        else if (!panel?.contains(document.activeElement)) {
          const first = [...(panel?.querySelectorAll<HTMLElement>('input:not([type=file]), textarea, select, button') ?? [])].find((el) => !(el as HTMLButtonElement).disabled && el.offsetParent);
          (first ?? control).focus();
        }
      } else control.click();
      return true;
    },
    /** 편집 화면이 아니면 보기와 관련된 도구만 남긴다. */
    setView(view: 'edit' | 'source' | 'preview') {
      sourceButton?.setAttribute('aria-pressed', String(view === 'source'));
      if (view !== 'edit') pen.set(null);
      setExpanded(false);
      for (const el of element.querySelectorAll<HTMLElement>('.oe-row > .oe-group > *')) el.inert = view !== 'edit' && !viewTools.has(el);
      keepStop();
    },
    destroy() {
      off();
      cleanups.forEach((run) => run());
    },
  };
}
