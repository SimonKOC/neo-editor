import {
  EditorCore,
  EditorError,
  formatSource,
  type EditorCoreOptions,
  type EditorEvent,
  type GetHTMLOptions,
  type SetHTMLResult,
} from '@neo-editor/core';
import { fillVariables, replaceVideos, toEmail, toEml, type EmailContent, type EmailOptions } from '@neo-editor/email';
import { cleanOfficeHTML, isMarkdown } from '@neo-editor/paste';
import { DraftKeeper, type AutosaveOptions, type Draft } from './drafts';
import { paint, type EditorColors } from './colors';
import { createCropper } from './crop';
import { createFindBar } from './find';
import { DEFAULT_FONTS, toFont, type FontOption } from './fonts';
import { format, MESSAGES, type Language, type Messages } from './i18n';
import { createResizeHandle, createWidthHandle } from './resize';
import contentCss from './content.css?inline';
import css from './style.css?inline';
import { watchRelease } from './release';
import { createSelectionBar } from './selection-bar';
import { toOcrReader, type OcrReader } from './ocr';
import { SignatureKeeper, type SignatureOptions } from './signature';
import { DEFAULT_LAYOUTS } from './layouts';
import { DEFAULT_TEMPLATES, type Template } from './templates';
import { createTemplateStore, type TemplateStore, type UserTemplatesOptions } from './user-templates';
import { EditorTabs, type DocumentTabsOptions, type EditorTabsOptions } from './tabs';
import { isTouch } from './touch';
import { VersionKeeper, type VersionStore, type VersionsOptions } from './versions';
import { createToolbar, DEFAULT_SELECTION_TOOLBAR, DEFAULT_TOOLBAR, type ToolbarItem } from './toolbar';

export { toEml } from '@neo-editor/email';
export { bindValue } from './binding';
export type { SignatureOptions } from './signature';
export type { EditorColors } from './colors';
export type { Template } from './templates';
export type { OcrContext, OcrReader } from './ocr';
export type { TemplateStore, UserTemplatesOptions } from './user-templates';
export type { EmailContent, EmailOptions } from '@neo-editor/email';
export type { CommentThread, EditorEvent, Footnote, GetHTMLOptions, SetHTMLResult, TrackedChange } from '@neo-editor/core';
export type { ToolbarItem } from './toolbar';
export type { AutosaveOptions } from './drafts';
export type { FontOption } from './fonts';
export type { DocumentTabsOptions, EditorTab, EditorTabs, EditorTabsOptions, TabDocument, TabEditorOptions, TabsEvent } from './tabs';
export type { NewVersion, Version, VersionStore, VersionsOptions } from './versions';

export interface NeoEditorOptions extends Omit<EditorCoreOptions, 'onError' | 'transformPaste' | 'convertPastedText' | 'captionPlaceholder' | 'tocPlaceholder'> {
  language?: Language;
  /** 보여줄 도구와 순서. '|'는 구분선, false는 툴바 없음 */
  toolbar?: ToolbarItem[] | false;
  /** 글자를 선택하면 뜨는 메뉴의 도구. false면 뜨지 않는다. 생략하면 기본 구성에서 toolbar에 있는 도구만 보여준다. */
  selectionToolbar?: ToolbarItem[] | false;
  /** 이미지를 선택하면 너비를 적거나 고르는 메뉴를 띄운다. 기본은 true이고, toolbar가 false면 false */
  imageToolbar?: boolean;
  /** 툴바 오른쪽에 접기 버튼을 보여준다. 태그의 data-toolbar-collapsible로도 줄 수 있다. 기본은 true */
  toolbarCollapsible?: boolean;
  /** 처음부터 툴바를 맨 윗줄만 남기고 접어 둔다. 태그의 data-toolbar-collapsed로도 줄 수 있다. 기본은 false */
  toolbarCollapsed?: boolean;
  /** 화면의 모양. 'modern'은 부드러운 회색, 'classic'은 각진 오피스 스타일, 'minimal'은 흰 바탕의 흑백, 'raised'는 입체, 'simple'은 상자 없이 선만, 'soft'는 강조색을 옅게 입힌 것, 'navy'는 남색 툴바, 'aurora'는 그라데이션, 'paper'는 크림색, 'bold'는 굵은 선. 태그의 data-design으로도 줄 수 있다. 기본은 'modern'. theme과 함께 쓸 수 있고, 저장되는 HTML은 바뀌지 않는다. */
  design?: Design;
  /** 디자인의 색 중 사이트에 맞게 바꿀 것. CSS 색이면 되고 var()도 쓸 수 있다. 태그의 data-accent-color, data-toolbar-color, data-footer-color, data-border-color로도 줄 수 있다. */
  colors?: EditorColors;
  /** 에디터 모서리의 둥근 정도(px). 버튼과 창의 모서리도 같은 비율로 바뀐다. 태그의 data-radius로도 줄 수 있다. 기본은 디자인마다 다르다. */
  radius?: number;
  /** 'dark'는 어두운 화면, 'auto'는 사용자의 기기 설정을 따른다. 태그의 data-theme으로도 줄 수 있다. 기본은 'light'. 저장되는 HTML은 바뀌지 않는다. */
  theme?: Theme;
  /** 아래쪽의 편집/HTML/미리보기 탭. 기본은 true */
  tabs?: boolean;
  /** 아래쪽에 글자 수를 보여준다. */
  characterCount?: boolean;
  /** 작성 중인 글을 이 브라우저에 임시 저장하고, 다시 열면 복구를 제안한다. 공동 편집에서는 쓰지 않는다. */
  autosave?: AutosaveOptions;
  /** 템플릿 버튼으로 고를 양식. 생략하면 NeoEditor.defaultTemplates, 빈 배열이면 버튼이 보이지 않는다. */
  templates?: readonly Template[];
  /** 사용자가 추가한 템플릿은 이 브라우저에 저장한다. 서버나 DB에 저장하려면 서버 주소나 함수들을, 브라우저 안에서 사용자마다 나누려면 key를 준다. false면 추가할 수 없다. */
  userTemplates?: string | UserTemplatesOptions | TemplateStore | false;
  /** 저장한 시점별로 글을 남겨 비교하고 되돌린다. 이 브라우저에 남기려면 key를, 서버나 DB에 남기려면 서버 주소나 함수들을 준다. 생략하면 버튼이 보이지 않는다. 저장할 때 saveVersion()을 부른다. */
  versions?: string | VersionsOptions | VersionStore;
  /** 툴바의 탭 추가 버튼으로 다른 글을 함께 연다. 생략하면 버튼이 보이지 않는다. 다른 탭의 글은 getDocumentTabs()로 읽어 저장한다. */
  documentTabs?: boolean | DocumentTabsOptions;
  /** 레이아웃 버튼으로 고를 단 나누기. 생략하면 NeoEditor.defaultLayouts, 빈 배열이면 버튼이 보이지 않는다. */
  layouts?: readonly Template[];
  /** 서명을 서버에 저장하거나 사용자마다 따로 둔다. 생략하면 이 브라우저에 저장한다. */
  signature?: SignatureOptions;
  /** 이미지나 PDF에서 글자를 읽어 줄 서버 주소, 또는 직접 읽는 함수. @neo-editor/ocr의 createOcr()를 주면 브라우저 안에서 읽는다. 생략하면 버튼이 보이지 않는다. */
  ocr?: string | OcrReader;
  /** Markdown으로 적힌 글자를 붙여넣으면 서식으로 바꿀 함수. @neo-editor/markdown의 importMarkdown을 준다. 생략하면 글자 그대로 붙여넣는다. */
  pasteMarkdown?: (text: string) => Promise<{ html: string; lost?: { images?: number; diagrams?: number } }>;
  /** 글꼴 목록. 생략하면 NeoEditor.defaultFonts */
  fonts?: readonly FontOption[];
  /** 글꼴 목록에서 이 PC에 설치된 글꼴을 불러올 수 있게 한다. 기본은 true. 지원하지 않는 브라우저에서는 보이지 않는다. */
  localFonts?: boolean;
  /** toolbar에서 'custom:이름'으로 넣을 버튼 */
  customTools?: Record<string, CustomTool>;
  /** 본문 높이. 숫자는 px. 태그의 data-height로도 줄 수 있다. 생략하면 내용에 맞춰 늘어난다. */
  height?: number | string;
  /** 내용이 적거나 끌어서 줄여도 이보다 작아지지 않는다. */
  minHeight?: number | string;
  /** 내용에 맞춰 늘어나거나 끌어서 늘려도 이보다 커지지 않는다. 넘치면 안에서 스크롤된다. */
  maxHeight?: number | string;
  /** height, minHeight, maxHeight를 툴바와 아래쪽 막대까지 포함한 전체 높이로 본다. */
  heightIncludesToolbar?: boolean;
  /** 편집기 전체의 너비. 숫자는 px. 태그의 data-width로도 줄 수 있다. 생략하면 놓인 자리를 채운다. 그 자리보다 넓어지지는 않는다. */
  width?: number | string;
  /** 끌어서 줄여도 이보다 좁아지지 않는다. */
  minWidth?: number | string;
  /** 끌어서 늘려도 이보다 넓어지지 않는다. */
  maxWidth?: number | string;
  /** 아래쪽을 끌어 크기를 바꿀 수 있게 한다. 'height'나 'width'를 주면 그쪽만 바꾼다. 기본은 true */
  resizable?: boolean | 'height' | 'width';
}

export interface CustomTool {
  label: string;
  title?: string;
  /** `<svg>` 문자열. 넣으면 label 대신 보인다. 그대로 화면에 넣으므로 사용자 입력을 쓰지 않는다. */
  icon?: string;
  run: (editor: NeoEditor) => void;
}

const DESIGNS = ['modern', 'classic', 'minimal', 'raised', 'simple', 'soft', 'navy', 'aurora', 'paper', 'bold'] as const;
export type Design = (typeof DESIGNS)[number];
export type Theme = 'light' | 'dark' | 'auto';
export type EditorView = 'edit' | 'source' | 'preview';

const PAGE_CSS = 'body{margin:0;padding:12px 14px}';
/** 이전 버전과 비교한 곳의 표시. 색을 구분하지 못해도 알 수 있게 밑줄, 취소선, 왼쪽 선을 함께 쓴다. */
const DIFF_CSS = `.oe-content{padding-left:6px}.oe-content [data-diff=insert]{background-color:#dff5e3!important}.oe-content [data-diff=delete]{background-color:#fde4e1!important;color:#a32116;text-decoration:line-through}.oe-content [data-diff=format]{background-color:#fff3d6!important}
.oe-content :is(p,h1,h2,h3,h4,pre,ul,ol,blockquote,table,hr)[data-diff]{box-shadow:-4px 0 #d9a514}.oe-content [data-diff=insert]:not(ins,span){box-shadow:-4px 0 #2f9e4f}.oe-content [data-diff=delete]:not(del,span){box-shadow:-4px 0 #d6473a}
.oe-content img[data-diff=insert],.oe-content ins[data-diff] img{outline:3px solid #2f9e4f}.oe-content img[data-diff=delete],.oe-content del[data-diff] img{outline:3px dashed #d6473a;opacity:.6}`;
const formatTime = (time: number, language: Language) => new Date(time).toLocaleString(language, { dateStyle: 'medium', timeStyle: 'short' });

/** 종이보다 넓은 표는 오른쪽이 잘리므로 열의 비율을 지키며 줄어들게 한다. 좁은 표는 그대로다. */
function shrinkToPage(table: HTMLTableElement): void {
  const columns = [...table.querySelectorAll<HTMLElement>(':scope > colgroup > col')];
  const widths = columns.map((column) => parseFloat(column.style.width));
  const total = widths.reduce((sum, width) => sum + width, 0);
  if (!(total > 0) || columns.some((column) => !column.style.width.endsWith('px'))) return;
  columns.forEach((column, index) => (column.style.width = `${(widths[index] / total) * 100}%`));
  table.style.width = `${total}px`;
  table.style.maxWidth = '100%';
}

/** 툴바를 포함한 완성형 편집기 */
export class NeoEditor {
  static readonly defaultToolbar: readonly ToolbarItem[] = DEFAULT_TOOLBAR;
  static readonly defaultSelectionToolbar: readonly ToolbarItem[] = DEFAULT_SELECTION_TOOLBAR;
  static readonly defaultFonts: readonly FontOption[] = DEFAULT_FONTS;
  /** 고를 수 있는 디자인의 이름 */
  static readonly designs: readonly Design[] = DESIGNS;
  static readonly defaultTemplates = DEFAULT_TEMPLATES;
  static readonly defaultLayouts = DEFAULT_LAYOUTS;
  static readonly toEml = toEml;
  /** HTML 속의 {이름}을 받는 사람의 값으로 바꾼다. */
  static readonly fillVariables = fillVariables;

  readonly core: EditorCore;
  private readonly messages: Messages;
  private readonly root = document.createElement('div');
  private readonly source = document.createElement('textarea');
  private readonly notice = document.createElement('div');
  private readonly draftBar = document.createElement('div');
  private readonly saved = document.createElement('div');
  private readonly drafts?: DraftKeeper;
  private readonly versions: VersionKeeper | null;
  private hasDraft = false;
  private readonly toolbar: ReturnType<typeof createToolbar>;
  private readonly selectionBar: ReturnType<typeof createSelectionBar> | null;
  private readonly imageBar: ReturnType<typeof createSelectionBar> | null;
  private readonly noteBar: ReturnType<typeof createSelectionBar>;
  private readonly commentBar: ReturnType<typeof createSelectionBar> | null;
  private readonly findBar: ReturnType<typeof createFindBar>;
  private readonly cropper: ReturnType<typeof createCropper>;
  private readonly releaseField: () => void;
  private readonly stopWatching: () => void;
  private sourceBefore: string | null = null;
  private view: EditorView = 'edit';
  private readonly area = document.createElement('div');
  private readonly preview = document.createElement('iframe');
  private readonly tabs = document.createElement('div');
  private readonly nonce?: string;
  private readonly hasTabs: boolean;
  private readonly wholeHeight: boolean;
  private readonly collapsible: boolean;
  private documents: EditorTabs | null = null;
  /** 함께 연 탭의 에디터. 모양을 같이 바꾼다. */
  private followers: NeoEditor[] = [];
  private design?: Design;
  private updateCount = () => {};
  private theme: Theme = 'light';
  private colors: EditorColors = {};
  private readonly sizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.fitScreen()) : null;
  private readonly systemDark = matchMedia('(prefers-color-scheme: dark)');
  private destroyed = false;
  /** 소스를 벗어날 때 부를 blur 처리기 */
  private readonly leaveSource = new Set<() => void>();

  /** textarea를 주면 그 자리를 대신하고, 폼을 보낼 때 HTML을 넣는다. */
  static create(target: string | HTMLElement, options: NeoEditorOptions = {}): NeoEditor {
    const element = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
    if (!element) throw new Error(`NeoEditor: element not found: ${target}`);
    return new NeoEditor(element, options);
  }

  /** 여러 글을 탭으로 열어 둔다. 탭마다 에디터를 하나씩 만든다. */
  static createTabs(target: string | HTMLElement, options: EditorTabsOptions = {}): Promise<EditorTabs> {
    return EditorTabs.create(target, options, (element, editor, open) => new NeoEditor(element, editor, open));
  }

  private constructor(element: HTMLElement, options: NeoEditorOptions, openTab?: () => boolean) {
    const { dataset } = element;
    const {
      height = sizeFrom(dataset.height), minHeight = sizeFrom(dataset.minHeight), maxHeight = sizeFrom(dataset.maxHeight),
      width = sizeFrom(dataset.width), minWidth = sizeFrom(dataset.minWidth), maxWidth = sizeFrom(dataset.maxWidth),
      toolbarCollapsible = flagFrom(dataset.toolbarCollapsible) ?? true, toolbarCollapsed = flagFrom(dataset.toolbarCollapsed) ?? false,
      colors = { accent: dataset.accentColor, toolbar: dataset.toolbarColor, footer: dataset.footerColor, border: dataset.borderColor }, radius = dataset.radius ? Number(dataset.radius) : undefined,
      design = dataset.design as Design | undefined, theme = dataset.theme as Theme | undefined, language = 'ko', tabs = true, heightIncludesToolbar = false, resizable = true, customTools = {}, characterCount = false, autosave, fonts = DEFAULT_FONTS, localFonts = true, templates = DEFAULT_TEMPLATES[language] ?? DEFAULT_TEMPLATES.ko, userTemplates, versions, documentTabs, layouts = DEFAULT_LAYOUTS[language] ?? DEFAULT_LAYOUTS.ko, signature, ocr, pasteMarkdown, ...rest
    } = options;
    // 탭이 없으면 소스 보기 버튼을 툴바에 넣는다.
    const { toolbar = tabs ? DEFAULT_TOOLBAR : [...DEFAULT_TOOLBAR, 'source' as const], selectionToolbar, imageToolbar = toolbar !== false, ...coreOptions } = rest;
    const open = documentTabs ? () => !!this.documents?.open() : openTab;
    // 올릴 곳이 없으면 파일을 첨부할 수 없다.
    const shown: readonly ToolbarItem[] = (toolbar || []).filter(
      (item) => (item !== 'file' || options.uploadFile) && (item !== 'ocr' || ocr) && (item !== 'versions' || versions) && (item !== 'newTab' || open) && (item !== 'template' || templates.length || userTemplates) && (item !== 'layout' || layouts.length) && (item !== 'variable' || options.variables?.length),
    );
    const selectionItems = selectionToolbar ?? DEFAULT_SELECTION_TOOLBAR.filter((item) => item === '|' || shown.includes(item));
    this.versions = versions ? new VersionKeeper(versions, options.author) : null;
    this.nonce = options.nonce;
    this.messages = MESSAGES[language] ?? MESSAGES.ko;
    injectStyle(options.nonce);

    this.root.className = 'oe-root';
    this.setDesign(design);
    this.setTheme(theme);
    this.systemDark.addEventListener('change', this.showTheme);
    const { area } = this;
    area.className = 'oe-area';
    this.source.className = 'oe-source';
    this.source.spellcheck = false;
    this.source.setAttribute('aria-label', this.messages.htmlSource);
    // 다른 창에 다녀올 때는 포커스가 소스에 남아 있다. 이때는 쓰던 소스를 건드리지 않는다.
    this.source.addEventListener('blur', () => {
      if (document.activeElement === this.source || this.destroyed) return;
      this.applySource((message) => this.noticeAfterInput(message));
      this.leaveSource.forEach((handler) => handler());
    });
    this.preview.className = 'oe-preview';
    this.preview.title = this.messages.tabPreview;
    // 스크립트는 막고, 링크는 새 창에서 열리게 한다. same-origin은 로그인이 필요한 이미지를 보여주는 데 필요하다.
    this.preview.setAttribute('sandbox', 'allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-downloads');
    this.notice.className = 'oe-notice';
    this.notice.setAttribute('role', 'status');
    this.notice.hidden = true;
    this.wholeHeight = heightIncludesToolbar;
    this.root.classList.toggle('oe-whole', heightIncludesToolbar);
    this.root.classList.toggle('oe-limited', maxHeight !== undefined);
    this.setSize('min', minHeight);
    this.setSize('max', maxHeight);
    this.setHeight(height);
    this.setWidthLimit('min', minWidth);
    this.setWidthLimit('max', maxWidth);
    this.setWidth(width);

    const field = element instanceof HTMLTextAreaElement ? element : null;
    this.core = new EditorCore(area, {
      ...coreOptions,
      captionPlaceholder: this.messages.captionPlaceholder,
      tocPlaceholder: this.messages.tocEmpty,
      content: options.content ?? field?.value,
      onError: (error) => this.showError(error),
      transformPaste: (html, rtf) => {
        const result = cleanOfficeHTML(html, rtf);
        if (result.lostImages) this.showNotice(format(this.messages.lostImages, result.lostImages));
        return result.html;
      },
      convertPastedText: (text, language) => {
        // VS Code에서 복사한 다른 언어의 코드는 Markdown처럼 보여도 코드다.
        if (!pasteMarkdown || !(language ? language === 'markdown' : isMarkdown(text))) return null;
        return pasteMarkdown(text).then(({ html, lost = {} }) => {
          const messages = [lost.images && format(this.messages.markdownImages, lost.images), lost.diagrams && format(this.messages.markdownDiagrams, lost.diagrams)].filter(Boolean);
          if (messages.length && !this.destroyed) this.showNotice(messages.join(' '));
          return html;
        });
      },
    });
    const body = this.core.engine.view.dom;
    this.stopWatching = watchRelease(body);
    body.setAttribute('role', 'textbox');
    body.setAttribute('aria-multiline', 'true');
    body.setAttribute('aria-label', this.messages.editorArea);
    this.findBar = createFindBar(this.core, this.messages);
    this.cropper = createCropper(this.core, this.root, this.messages);
    try {
      this.toolbar = createToolbar(this.core, [...shown], this.messages, {
        toggleSource: () => this.setView(this.view === 'source' ? 'edit' : 'source'),
        openFind: () => this.findBar.open(),
        showError: (error) => this.showError(error),
        print: () => void this.print(),
        toggleFullscreen: () => this.setFullscreen(!this.isFullscreen()),
        isFullscreen: () => this.isFullscreen(),
        fonts: fonts.map(toFont),
        localFonts,
        offerLocalFonts: (load) => this.showNotice(this.messages.localFontsAsk, { label: this.messages.localFontsAllow, run: load }),
        showMessage: (message) => this.showNotice(message),
        templates,
        userTemplates: userTemplates === false ? null : createTemplateStore(userTemplates),
        layouts,
        signature: new SignatureKeeper(signature),
        variables: options.variables ?? [],
        openCrop: () => this.cropper.open(),
        ocr: ocr ? toOcrReader(ocr) : null,
        versions: this.versions,
        openTab: open ? () => void (open() || this.showNotice(this.messages.docsFull)) : null,
        versionPage: (html) => this.page(PAGE_CSS + DIFF_CSS, '', true, html),
        formatTime: (time) => formatTime(time, language),
        custom: Object.fromEntries(
          Object.entries(customTools).map(([name, tool]) => [name, { ...tool, run: () => tool.run(this) }]),
        ),
      }, toolbarCollapsible, selectionItems || []);
    } catch (error) {
      this.stopWatching();
      this.core.destroy();
      throw error;
    }
    this.collapsible = toolbarCollapsible;
    this.setToolbarCollapsed(toolbarCollapsed);
    this.root.append(this.toolbar.element, this.findBar.element, this.draftBar, this.notice, area, this.source, this.preview);
    const { selectionTools, imageTools, commentTools, noteTools } = this.toolbar;
    this.noteBar = createSelectionBar(this.core, this.root, this.toolbar.element, noteTools, this.messages, 'footnote');
    this.commentBar = shown.includes('comment') ? createSelectionBar(this.core, this.root, this.toolbar.element, commentTools, this.messages, 'comment') : null;
    this.imageBar = imageToolbar ? createSelectionBar(this.core, this.root, this.toolbar.element, imageTools, this.messages, 'image') : null;
    this.selectionBar = selectionTools && createSelectionBar(this.core, this.root, this.toolbar.element, selectionTools, this.messages);
    this.createTabs();
    this.tabs.hidden = !tabs || this.core.isReadOnly();
    this.hasTabs = tabs;
    this.draftBar.className = 'oe-draft';
    this.draftBar.setAttribute('role', 'status');
    this.draftBar.hidden = true;
    const keepDrafts = autosave && !options.collaboration;
    if (tabs || characterCount || keepDrafts || resizable) {
      const footer = document.createElement('div');
      footer.className = 'oe-footer';
      footer.append(this.tabs);
      if (resizable === true || resizable === 'height') {
        footer.append(
          createResizeHandle({
            root: this.root,
            label: this.messages.resize,
            body: () => ({ edit: area, source: this.source, preview: this.preview })[this.view],
            whole: heightIncludesToolbar,
            setHeight: (value) => this.setHeight(value),
            reset: () => this.setHeight(height),
          }),
        );
      }
      this.saved.className = 'oe-saved';
      if (keepDrafts) footer.append(this.saved);
      if (characterCount) footer.append(this.createCounter());
      if (resizable === true || resizable === 'width') {
        const widthHandle = (side: 'left' | 'right') =>
          createWidthHandle({
            root: this.root,
            label: side === 'left' ? this.messages.resizeLeft : this.messages.resizeWidth,
            side,
            setWidth: (value) => this.setWidth(value),
            setLeft: (value) => this.root.style.setProperty('--oe-left', `${value}px`),
            reset: () => {
              this.root.style.removeProperty('--oe-left');
              this.setWidth(width);
            },
          });
        footer.prepend(widthHandle('left'));
        footer.append(widthHandle('right'));
      }
      this.root.append(footer);
    }
    // 본문에서 Alt+F10으로 툴바에 간다. Tab은 표와 목록에서 쓰이기 때문이다.
    this.root.addEventListener('keydown', (event) => {
      if (event.altKey && event.key === 'F10') {
        event.preventDefault();
        this.toolbar.focus();
      }
    });
    if (toolbar && toolbar.includes('find')) {
      this.root.addEventListener('keydown', (event) => {
        if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== 'f') return;
        if (this.view !== 'edit' || this.core.isReadOnly()) return;
        event.preventDefault();
        this.findBar.open();
      });
    }

    if (keepDrafts) {
      const drafts = new DraftKeeper(autosave, {
        // 소스를 고치는 중이면 소스를 다시 정리하지 않고 그대로 보관한다.
        read: () => (this.sourceBefore !== null && this.source.value !== this.sourceBefore ? this.source.value : this.core.getHTML()),
        onSaved: (at) => {
          const time = at && new Date(at).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' });
          this.saved.textContent = time ? format(this.messages.draftSaved, time) : this.messages.draftFailed;
        },
        onOffer: (draft) => this.offerDraft(draft, language),
      });
      this.drafts = drafts;
      this.core.on('change', () => drafts.touch());
      this.source.addEventListener('input', () => drafts.touch());
    }
    this.releaseField = field ? this.replaceField(field) : () => {};
    if (field) field.after(this.root);
    else element.append(this.root);
    // var()로 적은 색은 페이지에 놓인 뒤에야 값을 알 수 있다.
    this.setColors(colors);
    this.setRadius(radius);
    this.fitScreen();
    this.sizeObserver?.observe(this.root);
    if (documentTabs) this.documents = this.attachTabs(element, options, documentTabs === true ? {} : documentTabs);
  }

  /** 다른 탭의 에디터는 이 에디터의 옵션을 그대로 쓴다. */
  private attachTabs(element: HTMLElement, options: NeoEditorOptions, own: DocumentTabsOptions): EditorTabs {
    const { versions } = options;
    const editor: DocumentTabsOptions['editor'] = (tab) => ({
      ...options,
      // 다른 글의 버전과 섞이지 않게 한다. 서버 주소나 함수는 글마다 나눌 수 없어 editor 옵션으로 받는다.
      versions: typeof versions === 'object' && 'key' in versions ? { ...versions, key: `${versions.key}:${tab.id}` } : undefined,
      ...(typeof own.editor === 'function' ? own.editor(tab) : own.editor),
    });
    return EditorTabs.attach(this, { ...own, editor, language: options.language }, (mount, tabOptions, open) => {
      Object.assign(mount.dataset, element.dataset);
      const made = new NeoEditor(mount, tabOptions, open);
      this.followers = [...this.followers.filter((follower) => !follower.destroyed), made];
      this.shareLook();
      return made;
    });
  }

  /** 함께 연 다른 글의 탭. documentTabs 옵션을 켜지 않았으면 null */
  getDocumentTabs(): EditorTabs | null {
    return this.documents;
  }

  private shareLook(): void {
    for (const follower of this.followers) {
      if (follower.destroyed) continue;
      follower.setTheme(this.theme);
      follower.setDesign(this.design);
      follower.setColors(this.colors);
      follower.root.style.setProperty('--oe-r', this.root.style.getPropertyValue('--oe-r'));
    }
  }

  /**
   * 소스 보기 중이면 편집 중인 소스를 먼저 반영한다.
   * 추적 중인 변경과 댓글을 뺀 최종본이 필요하면 { changes: 'accept', comments: 'remove' }를 준다.
   */
  getHTML(options?: GetHTMLOptions): string {
    this.applySource();
    return this.core.getHTML(options);
  }

  /** 문서를 불러온다. 실행 취소 기록은 새로 시작하고 change는 발생하지 않는다. */
  setHTML(html: string): SetHTMLResult {
    const result = this.core.setHTML(html);
    this.updateCount();
    this.findBar.refresh();
    if (this.view === 'source') this.fillSource();
    if (this.view === 'preview') this.preview.srcdoc = this.getPreviewHTML();
    this.drafts?.loaded();
    this.documents?.markLoaded();
    return result;
  }

  /**
   * 서버에 저장한 뒤 부르면 임시 저장한 글을 지운다.
   * 저장한 HTML을 주면, 저장하는 동안 더 쓴 내용은 계속 보관한다.
   */
  async clearDraft(savedHTML?: string): Promise<void> {
    this.saved.textContent = '';
    await this.drafts?.clear(savedHTML);
  }

  /**
   * 지금 글을 버전으로 남긴다. 서버에 저장한 뒤 부른다. 비었거나 마지막 버전과 같으면 남기지 않고 false를 돌려준다.
   * versions 옵션이 있어야 한다. 남기지 못하면 오류를 던진다.
   */
  async saveVersion(name?: string): Promise<boolean> {
    if (!this.versions) throw new Error('NeoEditor: versions option is required');
    return this.versions.save(this.getHTML(), name);
  }

  getText(): string {
    this.applySource();
    return this.core.getText();
  }

  isEmpty(): boolean {
    this.applySource();
    return this.core.isEmpty();
  }

  /** 업로드가 끝나지 않은 이미지는 getHTML()에 들어 있지 않다. */
  isUploading(): boolean {
    return this.core.isUploading();
  }

  /**
   * 본문에 base64로 들어 있는 이미지를 모두 uploadImage로 올려 주소로 바꾼다. 남은 것이 없으면 true
   * Word 파일을 열거나 예전 글을 불러왔을 때 부른다. 붙여넣은 이미지는 자동으로 올린다.
   */
  async uploadEmbeddedImages(): Promise<boolean> {
    this.applySource();
    const done = await this.core.uploadEmbeddedImages();
    if (!this.destroyed && this.view === 'source' && this.source.value === this.sourceBefore) this.fillSource();
    return done;
  }

  focus(): void {
    if (this.view === 'source') this.source.focus();
    else if (this.view === 'preview') this.preview.focus();
    else this.core.focus();
  }

  setReadOnly(readOnly: boolean): void {
    if (readOnly) this.setView('edit', false);
    if (readOnly) this.findBar.close();
    if (readOnly) this.cropper.close();
    this.core.setReadOnly(readOnly);
    this.selectionBar?.update();
    this.imageBar?.update();
    this.commentBar?.update();
    this.noteBar.update();
    this.showToolbar();
    this.tabs.hidden = readOnly || !this.hasTabs;
    this.draftBar.hidden = readOnly || !this.hasDraft;
  }

  /** 추적 중인 변경은 모두 적용한 상태로 바꾼다. variables를 주면 본문의 {이름}을 받는 사람의 값으로 바꾼다. */
  exportEmail(options?: EmailOptions): Promise<EmailContent> {
    return toEmail(this.getHTML({ changes: 'accept', comments: 'remove' }), options);
  }

  /** 인쇄용 HTML 문서. 추적 중인 변경은 모두 적용한 상태다. */
  getPrintHTML(): string {
    return this.printPage(false);
  }

  private printPage(framed: boolean): string {
    const page = '@page{margin:15mm}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{margin:0}tr,img{break-inside:avoid}h1,h2,h3,h4{break-after:avoid}.oe-content{overflow:visible}';
    return this.page(page, '', framed, undefined, true);
  }

  /** 인쇄 창을 연다. 여기서 'PDF로 저장'을 고르면 PDF가 된다. */
  async print(): Promise<void> {
    // 인쇄가 끝난 것을 알려주지 않는 브라우저에서도 하나만 남게 한다.
    document.querySelectorAll('iframe[data-oe-print]').forEach((old) => old.remove());
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
    frame.setAttribute('aria-hidden', 'true');
    frame.dataset.oePrint = '';
    // 본문 속 스크립트는 실행되지 않게 한다.
    frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
    const loaded = new Promise((resolve) => (frame.onload = resolve));
    frame.srcdoc = this.printPage(true);
    document.body.append(frame);
    await loaded;
    const target = frame.contentWindow!;
    target.addEventListener('afterprint', () => setTimeout(() => frame.remove()));
    target.focus();
    target.print();
  }

  /** 반환된 함수를 부르면 해제된다. blur는 본문이나 HTML 소스를 벗어날 때 발생한다. */
  on(event: EditorEvent, handler: () => void): () => void {
    const off = this.core.on(event, handler);
    if (event !== 'blur') return off;
    const leave = () => handler();
    this.leaveSource.add(leave);
    return () => {
      off();
      this.leaveSource.delete(leave);
    };
  }

  /** 손가락으로 쓰는 좁은 화면이면 버튼을 키우고 창을 화면에 맞춘다. */
  private fitScreen(): void {
    const touch = isTouch();
    this.root.classList.toggle('oe-touch', touch);
    this.root.classList.toggle('oe-compact', touch && this.root.offsetWidth > 0 && this.root.offsetWidth < 600);
  }

  /** 화면의 모양을 바꾼다. 모르는 이름이면 'modern' */
  setDesign(design: Design = 'modern'): void {
    this.design = design;
    for (const name of DESIGNS) this.root.classList.toggle(`oe-${name}`, name !== 'modern' && name === design);
    paint(this.root, this.colors);
    this.shareLook();
  }

  /** 색을 바꾼다. 적지 않은 색은 디자인의 색으로 돌아간다. */
  setColors(colors: EditorColors = {}): void {
    this.colors = { ...colors };
    paint(this.root, this.colors);
    this.shareLook();
  }

  /** 모서리의 둥근 정도(px)를 바꾼다. null이면 디자인의 모서리로 돌아간다. */
  setRadius(radius: number | null = null): void {
    if (radius === null || !(radius >= 0)) this.root.style.removeProperty('--oe-r');
    else this.root.style.setProperty('--oe-r', `${Math.min(radius, 30) / 12}px`);
    this.shareLook();
  }

  setTheme(theme: Theme = 'light'): void {
    this.theme = theme;
    this.showTheme();
    this.shareLook();
  }

  private readonly showTheme = () => {
    this.root.classList.toggle('oe-dark', this.theme === 'dark' || (this.theme === 'auto' && this.systemDark.matches));
    paint(this.root, this.colors);
  };

  /** 높이를 바꾼다. 숫자는 px. 생략하거나 null이면 내용에 맞춰 늘어난다. */
  setHeight(height?: number | string | null): void {
    this.root.classList.toggle('oe-fixed', height !== undefined && height !== null);
    this.setSize('height', height);
  }

  /** 지금 높이(px). heightIncludesToolbar를 켰으면 전체 높이, 아니면 본문 높이다. */
  getHeight(): number {
    const body = { edit: this.area, source: this.source, preview: this.preview }[this.view];
    return (this.wholeHeight ? this.root : body).offsetHeight;
  }

  /** 편집기 전체의 너비를 바꾼다. 숫자는 px. 생략하거나 null이면 놓인 자리를 채운다. */
  setWidth(width?: number | string | null): void {
    if (width === undefined || width === null) this.root.style.removeProperty('--oe-width');
    else this.root.style.setProperty('--oe-width', cssSize(width));
  }

  /** 지금 너비(px) */
  getWidth(): number {
    return this.root.offsetWidth;
  }

  /** 좁은 화면에서 페이지가 옆으로 밀리지 않도록, 놓인 자리보다 넓게는 만들지 않는다. */
  private setWidthLimit(name: 'min' | 'max', value?: number | string): void {
    if (value !== undefined) this.root.style.setProperty(`--oe-${name}-width`, `min(100%, ${cssSize(value)})`);
  }

  private setSize(name: 'height' | 'min' | 'max', value?: number | string | null): void {
    const property = `--oe-${this.wholeHeight ? 'whole' : 'body'}-${name}`;
    if (value === undefined || value === null) this.root.style.removeProperty(property);
    else this.root.style.setProperty(property, cssSize(value));
    // 전체의 최소 높이를 정했으면 본문은 남는 자리를 채우기만 한다.
    if (name === 'min' && this.wholeHeight && value !== undefined) this.root.style.setProperty('--oe-body-min', '0px');
  }

  /** 툴바를 맨 윗줄만 남기고 접거나 편다. 접기 버튼을 껐으면(toolbarCollapsible: false) 접었을 때 툴바가 완전히 사라진다. */
  setToolbarCollapsed(collapsed: boolean): void {
    this.toolbar.setCollapsed(collapsed);
    this.showToolbar();
  }

  /**
   * 툴바의 도구를 누른 것과 같다. 창이 열리는 도구면 열고 커서를 옮긴다. 직접 만든 메뉴나 단축키에서 쓴다.
   * 툴바에 없거나 지금 쓸 수 없는 도구면 false
   */
  useTool(name: ToolbarItem): boolean {
    return this.toolbar.use(name);
  }

  isToolbarCollapsed(): boolean {
    return this.toolbar.isCollapsed();
  }

  private showToolbar(): void {
    const { element, hasItems } = this.toolbar;
    element.hidden = this.core.isReadOnly() || !hasItems || (this.toolbar.isCollapsed() && !this.collapsible);
  }

  isFullscreen(): boolean {
    return this.root.classList.contains('oe-fullscreen');
  }

  setFullscreen(enabled: boolean): void {
    if (enabled === this.isFullscreen()) return;
    this.root.classList.toggle('oe-fullscreen', enabled);
    // 뒤의 페이지가 함께 스크롤되지 않게 한다.
    document.documentElement.classList.toggle('oe-has-fullscreen', enabled);
    // 읽기 전용에서는 툴바도, 본문의 포커스도 없으므로 문서에서 듣는다. 열린 패널이 닫히기 전에 확인하도록 먼저 받는다.
    if (enabled) document.addEventListener('keydown', this.leaveFullscreen, true);
    else document.removeEventListener('keydown', this.leaveFullscreen, true);
    this.toolbar.refresh();
  }

  /** Esc로 전체 화면에서 나온다. 패널처럼 Esc로 닫을 것이 있거나 툴바에 있으면 그쪽이 먼저다. */
  private readonly leaveFullscreen = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented) return;
    const target = event.target as Element;
    if (target !== document.body && !this.root.contains(target)) return;
    if (target.closest('.oe-toolbar') || this.root.classList.contains('oe-painting')) return;
    if (this.root.querySelector('.oe-panel:not([hidden]), .oe-find:not([hidden]), .oe-selection-bar, .oe-crop')) return;
    this.setFullscreen(false);
  };

  private createCounter(): HTMLElement {
    const counter = document.createElement('div');
    counter.className = 'oe-count';
    let shown: unknown = null;
    const render = () => {
      const { doc } = this.core.engine.state;
      if (doc === shown) return;
      shown = doc;
      const text = this.core.getText().replace(/[\n\u200b]/g, '');
      // 이모지나 조합된 글자도 한 글자로 센다.
      const count = (value: string) => [...new Intl.Segmenter().segment(value)].length;
      counter.textContent = format(this.messages.characters, count(text).toLocaleString(), count(text.replace(/\s/g, '')).toLocaleString());
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    this.core.engine.on('update', () => {
      clearTimeout(timer);
      timer = setTimeout(() => this.destroyed || render(), 200);
    });
    render();
    this.updateCount = render;
    return counter;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.documents?.destroy();
    this.setFullscreen(false);
    this.drafts?.destroy();
    this.releaseField();
    this.destroyed = true;
    this.selectionBar?.destroy();
    this.imageBar?.destroy();
    this.systemDark.removeEventListener('change', this.showTheme);
    this.sizeObserver?.disconnect();
    this.commentBar?.destroy();
    this.noteBar.destroy();
    this.stopWatching();
    this.cropper.close();
    this.toolbar.destroy();
    this.findBar.destroy();
    this.core.destroy();
    this.root.remove();
  }

  private replaceField(field: HTMLTextAreaElement): () => void {
    const { hidden, required, form } = field;
    const sync = () => (field.value = this.getHTML());
    const onFormData = (event: FormDataEvent) => {
      sync();
      if (field.name && !field.matches(':disabled')) setFormValue(event.formData, field);
    };
    field.hidden = true;
    field.required = false; // 숨긴 필수 항목은 브라우저가 폼 전송을 막는다
    form?.addEventListener('formdata', onFormData);
    return () => {
      sync();
      field.hidden = hidden;
      field.required = required;
      form?.removeEventListener('formdata', onFormData);
    };
  }

  getView(): EditorView {
    return this.view;
  }

  /** 편집, HTML 소스, 미리보기를 바꾼다. 읽기 전용이면 편집 화면만 쓴다. */
  setView(view: EditorView, focus = true): void {
    if (this.core.isReadOnly()) view = 'edit';
    if (view !== this.view) {
      if (this.view === 'edit') {
        this.findBar.close();
        this.cropper.close();
        // 탭을 바꿀 때 편집기 높이가 달라지지 않게 한다.
        this.root.style.setProperty('--oe-view-height', `${this.area.offsetHeight}px`);
      }
      this.applySource();
      this.sourceBefore = null;
      this.view = view;
      if (view === 'source') this.fillSource();
      this.preview.srcdoc = view === 'preview' ? this.getPreviewHTML() : '';
      this.root.classList.toggle('oe-source-open', view === 'source');
      this.root.classList.toggle('oe-preview-open', view === 'preview');
      this.toolbar.setView(view);
      for (const tab of this.tabs.children as HTMLCollectionOf<HTMLElement>) {
        const selected = tab.dataset.view === view;
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
      }
    }
    if (focus) this.focus();
  }

  private createTabs(): void {
    const names: [EditorView, string][] = [['edit', this.messages.tabEdit], ['source', 'HTML'], ['preview', this.messages.tabPreview]];
    this.tabs.className = 'oe-tabs';
    this.tabs.setAttribute('role', 'tablist');
    this.tabs.setAttribute('aria-label', this.messages.tabs);
    for (const [view, label] of names) {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'oe-tab';
      tab.dataset.view = view;
      tab.textContent = label;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(view === 'edit'));
      tab.tabIndex = view === 'edit' ? 0 : -1;
      tab.onclick = () => this.setView(view);
      this.tabs.append(tab);
    }
    this.tabs.onkeydown = (event) => {
      const all = [...this.tabs.children] as HTMLElement[];
      const at = all.indexOf(event.target as HTMLElement);
      const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: all.length - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      const tab = all[(next + all.length) % all.length];
      this.setView(tab.dataset.view as EditorView, false);
      tab.focus();
    };
  }

  private getPreviewHTML(): string {
    return this.page(PAGE_CSS, '<base target="_blank">', true);
  }

  /** framed: srcdoc로 여는 문서. 이때 #으로 시작하는 주소는 바깥 페이지를 가리킨다. */
  private page(css: string, head: string, framed: boolean, html = this.getHTML({ changes: 'accept', comments: 'remove' }), fitTables = false): string {
    const title = document.title.replace(/[<>&]/g, '');
    const nonce = this.nonce ? ` nonce="${this.nonce.replace(/[^\w+/=-]/g, '')}"` : '';
    // 여기서는 스크립트가 막혀 재생할 수 없으므로 링크로 보여준다.
    const content = document.createElement('template');
    content.innerHTML = html;
    replaceVideos(content.content);
    if (fitTables) content.content.querySelectorAll('table').forEach(shrinkToPage);
    if (framed) {
      for (const link of content.content.querySelectorAll('nav[data-toc] a, sup[data-footnote] a, section[data-footnotes] a[id]')) {
        link.setAttribute('href', `about:srcdoc${link.getAttribute('href')}`);
        link.setAttribute('target', '_self');
      }
    }
    return `<!DOCTYPE html><html><head><meta charset="utf-8">${head}<title>${title}</title><style${nonce}>${contentCss}${css}</style></head><body><div class="oe-content">${content.innerHTML}</div></body></html>`;
  }

  private offerDraft(draft: Draft | null, language: Language): void {
    this.hasDraft = !!draft;
    this.draftBar.hidden = !draft || this.core.isReadOnly();
    if (!draft) return this.draftBar.replaceChildren();
    const text = document.createElement('span');
    text.textContent = format(this.messages.draftFound, formatTime(draft.savedAt, language));
    const add = (label: string, run: () => void) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'oe-btn';
      el.textContent = label;
      el.onclick = run;
      return el;
    };
    this.draftBar.replaceChildren(
      text,
      add(this.messages.draftRestore, () => {
        this.setView('edit');
        const taken = this.drafts!.take();
        if (taken) this.core.replaceHTML(taken.html); // 실행 취소로 되돌릴 수 있다
      }),
      add(this.messages.draftDiscard, () => this.drafts!.discard()),
    );
  }

  private fillSource(): void {
    this.sourceBefore = formatSource(this.core.getHTML());
    this.source.value = this.sourceBefore;
    // 소스에서 고친 것은 변경 기록으로 남길 수 없다.
    this.source.readOnly = this.core.isTracking();
  }

  private applySource(notify = (message: string) => this.showNotice(message)): void {
    if (this.sourceBefore === null || this.source.value === this.sourceBefore) return;
    const { removed } = this.core.replaceHTML(this.source.value);
    this.fillSource();
    if (removed.length) notify(format(this.messages.removed, removed.join(', ')));
  }

  /** 누르는 도중에 알림이 끼어들면 화면이 밀려 클릭이 빗나가므로, 손을 뗀 다음에 보여준다. */
  private noticeAfterInput(message: string): void {
    const events = ['pointerup', 'pointercancel', 'keyup'];
    const show = () => {
      events.forEach((name) => document.removeEventListener(name, show, true));
      setTimeout(() => this.destroyed || this.showNotice(message));
    };
    events.forEach((name) => document.addEventListener(name, show, true));
  }

  private showError(error: unknown): void {
    if (error instanceof EditorError) this.showNotice(format(this.messages[error.code], error.detail));
    else this.showNotice(error instanceof Error ? error.message : String(error));
  }

  private showNotice(message: string, action?: { label: string; run: () => void }): void {
    const button = (label: string, run?: () => void) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'oe-btn';
      el.textContent = label;
      el.onclick = () => {
        this.notice.hidden = true;
        run?.();
      };
      return el;
    };
    const text = document.createElement('span');
    text.textContent = message;
    this.notice.replaceChildren(text, ...(action ? [button(action.label, action.run)] : []), button(this.messages.close));
    this.notice.hidden = false;
  }
}

/** 폼 데이터에서 이 항목의 값만 바꾼다. name="c[]"처럼 이름이 같은 항목이 여럿이면 순서대로 자리를 찾는다. */
function setFormValue(data: FormData, field: HTMLTextAreaElement): void {
  const values = data.getAll(field.name);
  const same = ([...(field.form?.elements ?? [])] as HTMLInputElement[]).filter(
    (el) =>
      el.name === field.name &&
      !el.matches(':disabled') &&
      !/^(button|submit|reset|image)$/.test(el.type) &&
      (!/^(checkbox|radio)$/.test(el.type) || el.checked),
  );
  if (values.length < 2 || values.length !== same.length) return data.set(field.name, field.value);
  values[same.indexOf(field as unknown as HTMLInputElement)] = field.value;
  data.delete(field.name);
  for (const value of values) data.append(field.name, value);
}

/** 태그에 적은 높이. 숫자만 있으면 px로 본다. */
const cssSize = (value: number | string) => (typeof value === 'number' ? `${value}px` : value);

function sizeFrom(value?: string): number | string | undefined {
  const size = value?.trim();
  return size && /^\d+(\.\d+)?$/.test(size) ? Number(size) : size || undefined;
}

/** 태그에 적은 켜기/끄기. 값 없이 이름만 적으면 켠 것으로 본다. */
function flagFrom(value?: string): boolean | undefined {
  return value === undefined ? undefined : value.trim().toLowerCase() !== 'false';
}

/** 호스트 페이지가 덮어쓸 수 있도록 head의 맨 앞에 한 번만 넣는다. */
function injectStyle(nonce?: string): void {
  if (document.querySelector('style[data-neo-editor]')) return;
  const style = document.createElement('style');
  style.setAttribute('data-neo-editor', '');
  if (nonce) style.nonce = nonce;
  style.textContent = contentCss + css;
  document.head.prepend(style);
}
