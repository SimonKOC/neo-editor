import { hasCellBorders, type BorderLine, type BorderMode } from './cells';
import { applyFormat, copyFormat, type CopiedFormat } from './copy-format';
import { Editor, type Extensions } from '@tiptap/core';
import { DOMParser as SchemaParser, DOMSerializer, Fragment, Slice } from '@tiptap/pm/model';
import { EditorState, NodeSelection, TextSelection } from '@tiptap/pm/state';
import { createExtensions } from './extensions';
import { fromStorageHTML, toStorageHTML } from './html';
import { findRemoved, sanitizeHTML } from './sanitize';
import { searchStatus, type SearchStatus } from './search';
import { changeMarks, isSuggestChangesEnabled, listChanges, packTableChanges, resolveChanges, resolveDoc, suggestChangesKey, type TrackedChange } from './track';
import { imageRowAt, PADDING, placeBeside, type ImageAttrs } from './image-row';
import { BORDER, columnWidths, equalWidths, fitWidths, setColumnWidths, tableAt } from './table-width';
import { hasUploads, insertBlock, selectAfter, uploadKey, uploadPosition } from './uploads';

export { formatSource } from './html';
export { sanitizeHTML } from './sanitize';
export { TABLE_STYLES, tableStyleCell, type BorderLine, type BorderMode, type CellEdge, type TableStyle } from './cells';
export type { CopiedFormat } from './copy-format';
export type { SearchStatus } from './search';
export type { TrackedChange } from './track';
export type { Editor } from '@tiptap/core';

export interface EditorCoreOptions {
  content?: string;
  readOnly?: boolean;
  placeholder?: string;
  /** 빈 이미지 캡션에 보여줄 안내 문구 */
  captionPlaceholder?: string;
  /** 변경 기록에 남길 이름. enabled면 처음부터 변경을 추적한다. */
  trackChanges?: { author: string; enabled?: boolean };
  /** @neo-editor/collab의 createCollaboration() 결과. 이때 content는 쓰지 않는다. */
  collaboration?: { extensions: Extensions };
  /** CSP에서 인라인 스타일에 nonce가 필요할 때 */
  nonce?: string;
  /**
   * 이미지를 받아 저장할 서버 주소, 또는 직접 올리고 주소를 돌려주는 함수. 없으면 base64로 문서에 넣는다.
   * 주소를 주면 multipart/form-data의 file로 보내고 { url }을 받는다.
   */
  uploadImage?: string | ((file: File) => Promise<{ url: string }>);
  /** 새로 넣는 이미지의 최대 너비(px). 'full'이면 본문 너비까지. 기본은 240 */
  imageWidth?: number | 'full';
  onError?: (error: unknown) => void;
  /** 붙여넣은 HTML을 XSS 필터 전에 바꾼다. */
  transformPaste?: (html: string, rtf: string) => string;
}

/** 너비(px), 본문이나 칸을 채우는 full, 원래 크기인 original. 모두 놓인 자리를 넘지 않는다. */
export type ImageSize = number | 'full' | 'original';
const DEFAULT_IMAGE_WIDTH = 240;
const MIN_IMAGE_WIDTH = 24;

export interface SetHTMLResult {
  /** 지원하지 않아 정리된 태그, 속성, 스타일 */
  removed: string[];
}

/** change는 사용자가 편집했을 때만 발생하고, setHTML로 바꿀 때는 발생하지 않는다. */
export type EditorEvent = 'change' | 'selection' | 'focus' | 'blur';
const ENGINE_EVENT = { change: 'update', selection: 'transaction', focus: 'focus', blur: 'blur' } as const;

export class EditorError extends Error {
  constructor(
    readonly code: 'unsupported-image' | 'upload-failed',
    readonly detail: string,
  ) {
    super(`${code}: ${detail}`);
    this.name = 'EditorError';
  }
}

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp'];

/** UI 없는 편집 엔진 */
export class EditorCore {
  /** 고급 명령용 Tiptap 인스턴스 */
  readonly engine: Editor;
  private readonly options: EditorCoreOptions;
  private pastedRtf = '';
  /** 올리는 중인 base64 이미지 */
  private readonly embedded = new Map<string, Promise<void>>();

  constructor(element: HTMLElement, options: EditorCoreOptions = {}) {
    this.options = options;
    this.engine = new Editor({
      element,
      injectNonce: options.nonce,
      extensions: createExtensions({
        placeholder: options.placeholder,
        captionPlaceholder: options.captionPlaceholder,
        author: options.trackChanges?.author,
        collaboration: options.collaboration?.extensions,
      }),
      content: options.collaboration ? undefined : prepare(options.content ?? ''),
      editorProps: {
        attributes: { class: 'oe-content', spellcheck: 'false' },
        handleDOMEvents: {
          // transformPastedHTML은 이벤트를 받지 않으므로, 먼저 실행되는 여기서 RTF를 보관한다.
          paste: (_view, event) => {
            this.pastedRtf = event.clipboardData?.getData('text/rtf') ?? '';
            return false;
          },
        },
        // 엔진은 이어진 줄바꿈을 하나로 합쳐 빈 줄을 없애므로, 줄마다 문단을 만든다.
        clipboardTextParser: (text, $context, _plain, { state: { schema } }) => {
          const marks = $context.marks();
          const lines = text.split(/\r\n?|\n/).map((line) => schema.nodes.paragraph.create(null, line ? schema.text(line, marks) : null));
          return Slice.maxOpen(Fragment.from(lines));
        },
        transformPastedHTML: (html) => {
          const rtf = this.pastedRtf;
          this.pastedRtf = '';
          const result = prepare(options.transformPaste?.(html, rtf) ?? html);
          // Word의 그림처럼 HTML에 들어 있는 이미지도 문서에 들어간 다음 올린다.
          if (options.uploadImage && /src="data:image/i.test(result)) setTimeout(() => void this.uploadEmbeddedImages());
          return result;
        },
        // 이미지로 시작하는 문서는 처음부터 그 이미지가 선택되어 있다. 엔진은 이때의 클릭을 바뀐 것이 없다고 넘기고,
        // 이어서 브라우저의 커서를 따라가 선택을 풀어 버리므로 다시 선택한다.
        handleClickOn: (view, _pos, node, nodePos, _event, direct) => {
          const { selection } = view.state;
          if (!direct || node.type.name !== 'image' || !(selection instanceof NodeSelection) || selection.from !== nodePos) return false;
          view.focus();
          view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, nodePos)));
          return true;
        },
        handlePaste: (_view, event) => this.takeImages(event, event.clipboardData),
        handleDrop: (view, event, _slice, moved) => {
          if (moved || !droppedFiles(event.dataTransfer).length) return false;
          const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
          if (at) this.engine.commands.setTextSelection(at.pos);
          return this.takeImages(event, event.dataTransfer);
        },
      },
    });
    // 읽기 전용으로 만들면 열 너비 조절 플러그인이 빠져 나중에 켤 수 없으므로, 만든 뒤에 바꾼다.
    if (options.readOnly) this.setReadOnly(true);
    if (options.trackChanges?.enabled) this.setTracking(true);
  }

  /**
   * 빈 문서는 빈 문자열이다. 추적 중인 변경은 <ins>, <del>로 함께 저장된다.
   * changes를 주면 모두 적용하거나 취소한 결과를 얻는다. 편집 중인 문서는 바뀌지 않는다.
   */
  getHTML(options: { changes?: 'keep' | 'accept' | 'reject' } = {}): string {
    const { changes = 'keep' } = options;
    if (this.isEmpty()) return '';
    const { schema, state } = this.engine;
    const doc = changes === 'keep' ? state.doc : resolveDoc(state.doc, changes);
    const box = document.implementation.createHTMLDocument('').createElement('div');
    DOMSerializer.fromSchema(schema).serializeFragment(doc.content, { document: box.ownerDocument }, box);
    packTableChanges(box);
    return toStorageHTML(box.innerHTML);
  }

  /** 문서를 새로 불러온다. 실행 취소 기록도 새로 시작한다. */
  setHTML(html: string): SetHTMLResult {
    // 함께 편집하는 문서는 상태를 새로 만들면 연결이 끊기므로 내용만 바꾼다.
    if (this.options.collaboration) return this.replaceHTML(html);
    const { engine } = this;
    const tracking = this.isTracking();
    const container = document.createElement('template');
    container.innerHTML = prepare(html);
    const doc = SchemaParser.fromSchema(engine.schema).parse(container.content);
    engine.view.updateState(EditorState.create({ doc, plugins: engine.state.plugins }));
    // 툴바가 새 상태를 읽도록 빈 트랜잭션을 보낸다.
    engine.view.dispatch(engine.state.tr.setMeta('addToHistory', false).setMeta('preventUpdate', true));
    if (tracking) this.setTracking(true);
    return { removed: findRemoved(html, this.getHTML()) };
  }

  /** 사용자의 편집으로 문서를 바꾼다. 실행 취소할 수 있고 change가 발생한다. */
  replaceHTML(html: string): SetHTMLResult {
    this.engine.chain().setMeta(suggestChangesKey, { skip: true }).setContent(prepare(html)).run();
    return { removed: findRemoved(html, this.getHTML()) };
  }

  getText(): string {
    return this.engine.getText({ blockSeparator: '\n' });
  }

  isEmpty(): boolean {
    const { doc } = this.engine.state;
    const only = doc.firstChild;
    return doc.childCount === 1 && only?.type.name === 'paragraph' && only.childCount === 0;
  }

  isTracking(): boolean {
    return isSuggestChangesEnabled(this.engine.state);
  }

  /** 켜면 이후의 편집이 바로 반영되지 않고 변경 기록으로 남는다. */
  setTracking(enabled: boolean): void {
    const { state, view } = this.engine;
    view.dispatch(state.tr.setMeta(suggestChangesKey, { skip: true, enabled }));
  }

  getChanges(): TrackedChange[] {
    return listChanges(this.engine.state.doc);
  }

  /** id를 생략하면 모든 변경을 적용한다. */
  acceptChange(id?: string): void {
    this.resolve('accept', id);
  }

  /** id를 생략하면 모든 변경을 취소하고 원래대로 되돌린다. */
  rejectChange(id?: string): void {
    this.resolve('reject', id);
  }

  private resolve(mode: 'accept' | 'reject', id?: string): void {
    const { state, view } = this.engine;
    const { tr } = state;
    if (resolveChanges(tr, mode, id)) view.dispatch(tr.setMeta(suggestChangesKey, { skip: true }));
  }

  focus(): void {
    this.engine.commands.focus();
  }

  isReadOnly(): boolean {
    return !this.engine.isEditable;
  }

  setReadOnly(readOnly: boolean): void {
    this.engine.setEditable(!readOnly, false);
  }

  on(event: EditorEvent, handler: () => void): () => void {
    const name = ENGINE_EVENT[event];
    const listener = () => handler();
    this.engine.on(name, listener);
    return () => this.engine.off(name, listener);
  }

  /** 현재 편집 폭에 맞춰 같은 너비의 열을 가진 표를 넣는다. */
  insertTable(rows: number, cols: number, withHeaderRow = false): void {
    const { state, view } = this.engine;
    const { node } = view.domAtPos(state.selection.from);
    const start = node instanceof Element ? node : node.parentElement;
    const colwidth = equalWidths(this.contentWidth(start?.closest('td, th, li, blockquote')), cols).slice(0, 1);
    const row = (type: string) => ({
      type: 'tableRow',
      content: Array.from({ length: cols }, () => ({
        type,
        attrs: { colwidth },
        content: [{ type: 'paragraph' }],
      })),
    });
    const table = state.schema.nodeFromJSON({
      type: 'table',
      content: Array.from({ length: rows }, (_, i) => row(withHeaderRow && i === 0 ? 'tableHeader' : 'tableCell')),
    });
    const offset = state.selection.from + 1;
    const tr = state.tr.replaceSelectionWith(table);
    tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(offset, tr.doc.content.size)))).scrollIntoView();
    view.dispatch(tr);
    // 표가 들어가 세로 스크롤바가 생기면 본문이 좁아지므로 실제 너비로 다시 맞춘다.
    const inserted = tableAt(this.engine.state.selection.$from);
    if (inserted) {
      const widths = equalWidths(this.tableSpace(inserted.pos), cols);
      if (widths[0] < colwidth[0]) {
        const fit = this.engine.state.tr.setMeta(suggestChangesKey, { skip: true });
        setColumnWidths(fit, inserted, widths);
        view.dispatch(fit);
      }
    }
    view.focus();
  }

  /** 열을 추가한다. 본문 안에 있던 표는 다른 열을 줄여 계속 본문 안에 있게 한다. */
  addColumn(side: 'before' | 'after'): void {
    const { engine } = this;
    const table = tableAt(engine.state.selection.$from);
    if (!table) return;
    const space = this.tableSpace(table.pos);
    const inside = columnWidths(table.node).reduce((a, b) => a + b, 0) <= space;
    const chain = engine.chain().focus();
    (side === 'before' ? chain.addColumnBefore() : chain.addColumnAfter())
      .command(({ tr }) => {
        // 추적 중에는 너비 변경까지 기록에 남아 번거로우므로 열만 추가한다.
        const changed = inside && !this.isTracking() && tableAt(tr.selection.$from);
        if (changed) setColumnWidths(tr, changed, fitWidths(columnWidths(changed.node), space));
        return true;
      })
      .run();
  }

  /** 선택한 곳의 서식을 읽는다. applyFormat()으로 다른 곳에 입힌다. */
  copyFormat(): CopiedFormat {
    return copyFormat(this.engine.state);
  }

  /** 선택한 글자에 서식을 입힌다. 선택이 없으면 커서가 있는 낱말에 입힌다. */
  applyFormat(format: CopiedFormat): boolean {
    const tr = applyFormat(this.engine.state, format);
    if (tr?.docChanged) this.engine.view.dispatch(tr);
    return !!tr;
  }

  /** 표가 놓인 자리의 너비 */
  private tableSpace(pos: number): number {
    const dom = this.engine.view.nodeDOM(pos);
    return this.contentWidth(dom?.parentElement);
  }

  /** 지금 커서 위치에 넣는다. 업로드하는 동안 편집하거나 커서를 옮겨도 원래 자리에 들어간다. */
  async insertImages(files: File[]): Promise<void> {
    const { engine } = this;
    const pos = engine.state.selection.from;
    const { imageWidth = DEFAULT_IMAGE_WIDTH } = this.options;
    const limit = imageWidth === 'full' ? Infinity : imageWidth;
    const jobs = files.map((file) => ({ id: {}, loaded: this.loadImage(file, limit).catch((error: unknown) => ({ error })) }));
    engine.view.dispatch(engine.state.tr.setMeta(uploadKey, { add: jobs.map(({ id }) => ({ id, pos })) }));
    // 함께 넣은 이미지는 변경 기록도 하나로 남긴다.
    const change = changeMarks(engine.schema, this.options.trackChanges?.author ?? '');
    // 업로드는 동시에 하고, 넣을 때는 고른 순서를 지킨다.
    for (const [i, { id, loaded }] of jobs.entries()) {
      const result = await loaded;
      if (engine.isDestroyed) return;
      const at = uploadPosition(engine.state, id);
      if (at === null) continue; // 그 자리가 지워졌거나 다른 문서를 불러왔다
      if ('error' in result) {
        engine.view.dispatch(engine.state.tr.setMeta(uploadKey, { remove: id }));
        (this.options.onError ?? console.error)(result.error);
        continue;
      }
      const stayed = engine.state.selection.empty && engine.state.selection.from === at;
      const { tr, schema } = engine.state;
      const tracking = this.isTracking();
      const end = insertBlock(tr, at, schema.nodes.image.create(result), tracking ? change : null);
      if (tracking) tr.setMeta(suggestChangesKey, { skip: true }); // 위에서 이미 기록했다
      if (stayed) selectAfter(tr, end);
      const ids = jobs.slice(i + 1).map((job) => job.id);
      engine.view.dispatch(tr.setMeta(uploadKey, { remove: id, following: { ids, pos: end } }));
    }
  }

  /** 이미지를 선택했는지. 이때 insertImagesBeside()를 쓸 수 있다. */
  canInsertBeside(): boolean {
    const { selection } = this.engine.state;
    return selection instanceof NodeSelection && selection.node.type.name === 'image';
  }

  /** 선택한 이미지 옆에 나란히 넣는다. 모두 올린 뒤 한 번에 넣으므로 실행 취소도 한 번이다. */
  async insertImagesBeside(files: File[]): Promise<void> {
    const { engine } = this;
    if (!files.length || !this.canInsertBeside()) return;
    const { from: pos, node } = engine.state.selection as NodeSelection;
    const id = {};
    engine.view.dispatch(engine.state.tr.setMeta(uploadKey, { add: [{ id, pos }] }));
    const results = await Promise.all(files.map((file) => this.loadImage(file).catch((error: unknown) => ({ error }))));
    if (engine.isDestroyed) return;
    const images = results.filter((result) => !('error' in result)) as ImageAttrs[];
    const at = uploadPosition(engine.state, id);
    // 그사이 이미지를 지웠거나 다른 문서를 불러왔으면 넣지 않는다.
    const target = at === null ? null : engine.state.doc.nodeAt(at);
    let { tr } = engine.state;
    if (at !== null && images.length && target?.type.name === 'image' && target.attrs.src === node.attrs.src) {
      const { view } = engine;
      const row = imageRowAt(engine.state.doc, at);
      const parent = view.nodeDOM(row?.pos ?? at)?.parentElement;
      tr = placeBeside(engine.state, at, images, this.contentWidth(parent), (imagePos, { attrs }) => {
        if (attrs.width && attrs.height) return { width: attrs.width, height: attrs.height };
        const img = (view.nodeDOM(imagePos) as HTMLElement | null)?.querySelector('img');
        return img?.offsetWidth && img.offsetHeight ? { width: img.offsetWidth, height: img.offsetHeight } : null;
      });
    }
    engine.view.dispatch(tr.setMeta(uploadKey, { remove: id }));
    for (const result of results) if ('error' in result) (this.options.onError ?? console.error)(result.error);
  }

  /** 선택한 이미지의 크기를 바꾸는 데 필요한 값. 이미지를 선택하지 않았으면 null */
  private selectedImage() {
    if (!this.canInsertBeside()) return null;
    const { state, view } = this.engine;
    const { from: pos, node } = state.selection as NodeSelection;
    const dom = view.nodeDOM(pos) as HTMLElement | null;
    const img = dom?.querySelector('img');
    const [width, height] = img?.naturalWidth ? [img.naturalWidth, img.naturalHeight] : [node.attrs.width, node.attrs.height];
    if (!width || !height) return null;
    // 나란히 놓은 이미지는 칸도 함께 바뀌므로, 줄에서 다른 칸이 쓰고 남은 너비까지 커질 수 있다.
    const row = imageRowAt(state.doc, pos);
    const columns = row && columnWidths(row.node);
    const space = row
      ? this.tableSpace(row.pos) - BORDER - PADDING - columns!.reduce((sum, w, i) => (i === row.index ? sum : sum + w), 0)
      : this.contentWidth(dom?.parentElement);
    const widthOf = (size: ImageSize) =>
      Math.max(MIN_IMAGE_WIDTH, Math.floor(Math.min(size === 'full' ? Infinity : size === 'original' ? width : size, space)));
    const current: number = node.attrs.width ?? img?.offsetWidth ?? width;
    return { pos, current, widthOf, ratio: height / width, row, columns };
  }

  /** 선택한 이미지의 너비(px). 이미지를 선택하지 않았으면 null */
  getImageWidth(): number | null {
    return this.selectedImage()?.current ?? null;
  }

  /** 선택한 셀의 해당 선이 모두 line(null이면 선 없음)과 같은지. 해당하는 선이 없으면 null */
  hasCellBorders(mode: BorderMode, line: BorderLine | null): boolean | null {
    return hasCellBorders(this.engine.state, mode, line);
  }

  /** 선택한 이미지가 이미 그 크기인지 */
  isImageSize(size: ImageSize): boolean {
    const image = this.selectedImage();
    return !!image && Math.abs(image.widthOf(size) - image.current) <= 1;
  }

  /** 선택한 이미지의 크기를 원래 비율로 바꾼다. */
  setImageSize(size: ImageSize): void {
    const image = this.selectedImage();
    if (!image) return;
    const { pos, widthOf, ratio, row, columns } = image;
    const width = widthOf(size);
    const { tr } = this.engine.state;
    tr.setNodeAttribute(pos, 'width', width).setNodeAttribute(pos, 'height', Math.max(1, Math.round(width * ratio)));
    if (row) setColumnWidths(tr, { node: tr.doc.nodeAt(row.pos)!, pos: row.pos }, columns!.map((w, i) => (i === row.index ? width + PADDING : w)));
    this.engine.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)));
  }

  isUploading(): boolean {
    return hasUploads(this.engine.state) || this.embedded.size > 0;
  }

  /**
   * 본문에 base64로 들어 있는 이미지를 모두 올려 주소로 바꾼다. 남은 것이 없으면 true
   * 붙여넣은 이미지는 자동으로 올리므로, Word 파일을 열거나 예전 글을 불러왔을 때 부른다.
   */
  async uploadEmbeddedImages(): Promise<boolean> {
    if (this.options.uploadImage && !this.engine.isDestroyed) {
      const sources = this.embeddedSources().filter((src) => IMAGE_TYPES.includes(dataType(src)));
      await Promise.all(
        sources.map((src) => {
          if (!this.embedded.has(src)) this.embedded.set(src, this.uploadEmbedded(src).finally(() => this.embedded.delete(src)));
          return this.embedded.get(src);
        }),
      );
    }
    return this.engine.isDestroyed || !this.embeddedSources().length;
  }

  private embeddedSources(): string[] {
    const found = new Set<string>();
    this.engine.state.doc.descendants((node) => {
      if (node.type.name === 'image' && dataType(node.attrs.src)) found.add(node.attrs.src);
    });
    return [...found];
  }

  private async uploadEmbedded(src: string): Promise<void> {
    const { engine } = this;
    try {
      const type = dataType(src);
      const bytes = Uint8Array.from(atob(src.slice(src.indexOf(',') + 1)), (c) => c.charCodeAt(0));
      const url = await this.upload(new File([bytes], `image.${type.slice(6).replace('jpeg', 'jpg')}`, { type }));
      if (engine.isDestroyed) return;
      // 올리는 동안 옮기거나 복사했을 수 있으므로 그 이미지를 모두 찾아 바꾼다. 사용자의 편집이 아니므로 실행 취소와 변경 추적에서 뺀다.
      const tr = engine.state.tr.setMeta('addToHistory', false).setMeta(suggestChangesKey, { skip: true });
      engine.state.doc.descendants((node, pos) => {
        if (node.type.name === 'image' && node.attrs.src === src) tr.setNodeAttribute(pos, 'src', url);
      });
      if (tr.docChanged) engine.view.dispatch(tr);
    } catch (error) {
      (this.options.onError ?? console.error)(error);
    }
  }

  private async upload(file: File): Promise<string> {
    const { uploadImage } = this.options;
    if (!uploadImage) return readDataURL(file);
    if (typeof uploadImage === 'function') return (await uploadImage(file)).url;
    const body = new FormData();
    body.append('file', file, file.name);
    const response = await fetch(uploadImage, { method: 'POST', body }).catch((error: Error) => {
      throw new EditorError('upload-failed', error.message);
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || typeof result?.url !== 'string' || !result.url) {
      throw new EditorError('upload-failed', typeof result?.message === 'string' ? result.message : `HTTP ${response.status}`);
    }
    return result.url;
  }

  searchStatus(): SearchStatus {
    return searchStatus(this.engine.state);
  }

  private async loadImage(file: File, limit = Infinity) {
    if (!IMAGE_TYPES.includes(file.type)) throw new EditorError('unsupported-image', file.type || file.name);
    const src = await this.upload(file);
    const natural = await imageSize(src);
    const scale = natural ? Math.min(1, Math.min(this.contentWidth(), limit) / natural.width) : 1;
    return {
      src,
      alt: file.name.replace(/\.[^.]+$/, ''),
      width: natural && Math.round(natural.width * scale),
      height: natural && Math.round(natural.height * scale),
    };
  }

  destroy(): void {
    this.engine.destroy();
  }

  private contentWidth(container?: Element | null): number {
    const dom = container ?? this.engine.view.dom;
    const style = getComputedStyle(dom);
    const width = dom.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
    return width > 0 ? width : 640;
  }

  private takeImages(event: Event, data: DataTransfer | null): boolean {
    const files = droppedFiles(data);
    if (!files.length) return false;
    event.preventDefault();
    void this.insertImages(files);
    return true;
  }
}

function prepare(html: string): string {
  return fromStorageHTML(sanitizeHTML(html));
}

/**
 * 붙여넣거나 끌어다 놓은 파일. 글이나 HTML로 처리해야 하면 빈 배열이다.
 * 지원하지 않는 파일도 돌려준다. 그냥 두면 브라우저가 그 파일을 열어 작성 중인 화면을 벗어난다. 넣을 때 오류로 알린다.
 */
function droppedFiles(data: DataTransfer | null): File[] {
  const files = [...(data?.files ?? [])];
  if (!files.length) return files;
  const html = data!.getData('text/html');
  if (!files.some((file) => IMAGE_TYPES.includes(file.type)) && (html || data!.getData('text/plain'))) return [];
  // Word/Excel은 본문 HTML과 그 그림을 함께 넣으므로, 글이 있으면 HTML을 우선한다.
  const template = document.createElement('template');
  template.innerHTML = sanitizeHTML(html);
  return template.content.textContent?.trim() || template.content.querySelector('table') ? [] : files;
}

/** base64 이미지의 형식. 주소로 된 이미지면 '' */
const dataType = (src: unknown) => /^data:(image\/[\w.+-]+)[;,]/i.exec(String(src))?.[1].toLowerCase() ?? '';

function readDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function imageSize(src: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = document.createElement('img');
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
