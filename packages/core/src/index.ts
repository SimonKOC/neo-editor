import { Editor } from '@tiptap/core';
import { DOMParser as SchemaParser } from '@tiptap/pm/model';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { createExtensions } from './extensions';
import { fromStorageHTML, toStorageHTML } from './html';
import { findRemoved, sanitizeHTML } from './sanitize';
import { searchStatus, type SearchStatus } from './search';
import { hasUploads, insertBlock, selectAfter, uploadKey, uploadPosition } from './uploads';

export { formatSource } from './html';
export { sanitizeHTML } from './sanitize';
export type { BorderLine, BorderMode } from './cells';
export type { SearchStatus } from './search';
export type { Editor } from '@tiptap/core';

export interface EditorCoreOptions {
  content?: string;
  readOnly?: boolean;
  placeholder?: string;
  /** CSP에서 인라인 스타일에 nonce가 필요할 때 */
  nonce?: string;
  /** 이미지 저장 위치는 사용하는 쪽이 정한다. 없으면 base64로 문서에 넣는다. */
  uploadImage?: (file: File) => Promise<{ url: string }>;
  onError?: (error: unknown) => void;
  /** 붙여넣은 HTML을 XSS 필터 전에 바꾼다. */
  transformPaste?: (html: string, rtf: string) => string;
}

export interface SetHTMLResult {
  /** 지원하지 않아 정리된 태그, 속성, 스타일 */
  removed: string[];
}

/** change는 사용자가 편집했을 때만 발생하고, setHTML로 바꿀 때는 발생하지 않는다. */
export type EditorEvent = 'change' | 'selection' | 'focus' | 'blur';
const ENGINE_EVENT = { change: 'update', selection: 'transaction', focus: 'focus', blur: 'blur' } as const;

export class EditorError extends Error {
  constructor(
    readonly code: 'unsupported-image',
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

  constructor(element: HTMLElement, options: EditorCoreOptions = {}) {
    this.options = options;
    this.engine = new Editor({
      element,
      injectNonce: options.nonce,
      extensions: createExtensions(options.placeholder),
      content: prepare(options.content ?? ''),
      editorProps: {
        attributes: { class: 'oe-content', spellcheck: 'false' },
        handleDOMEvents: {
          // transformPastedHTML은 이벤트를 받지 않으므로, 먼저 실행되는 여기서 RTF를 보관한다.
          paste: (_view, event) => {
            this.pastedRtf = event.clipboardData?.getData('text/rtf') ?? '';
            return false;
          },
        },
        transformPastedHTML: (html) => {
          const rtf = this.pastedRtf;
          this.pastedRtf = '';
          return prepare(options.transformPaste?.(html, rtf) ?? html);
        },
        handlePaste: (_view, event) => this.takeImages(event, event.clipboardData),
        handleDrop: (view, event, _slice, moved) => {
          if (moved || !imageFiles(event.dataTransfer).length) return false;
          const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
          if (at) this.engine.commands.setTextSelection(at.pos);
          return this.takeImages(event, event.dataTransfer);
        },
      },
    });
    // 읽기 전용으로 만들면 열 너비 조절 플러그인이 빠져 나중에 켤 수 없으므로, 만든 뒤에 바꾼다.
    if (options.readOnly) this.setReadOnly(true);
  }

  /** 빈 문서는 빈 문자열이다. */
  getHTML(): string {
    return this.isEmpty() ? '' : toStorageHTML(this.engine.getHTML());
  }

  /** 문서를 새로 불러온다. 실행 취소 기록도 새로 시작한다. */
  setHTML(html: string): SetHTMLResult {
    const { engine } = this;
    const container = document.createElement('template');
    container.innerHTML = prepare(html);
    const doc = SchemaParser.fromSchema(engine.schema).parse(container.content);
    engine.view.updateState(EditorState.create({ doc, plugins: engine.state.plugins }));
    // 툴바가 새 상태를 읽도록 빈 트랜잭션을 보낸다.
    engine.view.dispatch(engine.state.tr.setMeta('addToHistory', false).setMeta('preventUpdate', true));
    return { removed: findRemoved(html, this.getHTML()) };
  }

  /** 사용자의 편집으로 문서를 바꾼다. 실행 취소할 수 있고 change가 발생한다. */
  replaceHTML(html: string): SetHTMLResult {
    this.engine.commands.setContent(prepare(html));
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
    const colwidth = [Math.max(32, Math.floor(this.contentWidth() / cols))];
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
    view.focus();
  }

  /** 지금 커서 위치에 넣는다. 업로드하는 동안 편집하거나 커서를 옮겨도 원래 자리에 들어간다. */
  async insertImages(files: File[]): Promise<void> {
    const { engine } = this;
    const pos = engine.state.selection.from;
    const jobs = files.map((file) => ({ id: {}, loaded: this.loadImage(file).catch((error: unknown) => ({ error })) }));
    engine.view.dispatch(engine.state.tr.setMeta(uploadKey, { add: jobs.map(({ id }) => ({ id, pos })) }));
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
      const end = insertBlock(tr, at, schema.nodes.image.create(result));
      if (stayed) selectAfter(tr, end);
      const ids = jobs.slice(i + 1).map((job) => job.id);
      engine.view.dispatch(tr.setMeta(uploadKey, { remove: id, following: { ids, pos: end } }));
    }
  }

  isUploading(): boolean {
    return hasUploads(this.engine.state);
  }

  searchStatus(): SearchStatus {
    return searchStatus(this.engine.state);
  }

  private async loadImage(file: File) {
    if (!IMAGE_TYPES.includes(file.type)) throw new EditorError('unsupported-image', file.type || file.name);
    const src = this.options.uploadImage ? (await this.options.uploadImage(file)).url : await readDataURL(file);
    const natural = await imageSize(src);
    const scale = natural ? Math.min(1, this.contentWidth() / natural.width) : 1;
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

  private contentWidth(): number {
    const dom = this.engine.view.dom;
    const style = getComputedStyle(dom);
    const width = dom.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
    return width > 0 ? width : 640;
  }

  private takeImages(event: Event, data: DataTransfer | null): boolean {
    const files = imageFiles(data);
    if (!files.length) return false;
    // Word/Excel은 본문 HTML과 그 그림을 함께 넣으므로, 글이 있으면 HTML을 우선한다.
    const template = document.createElement('template');
    template.innerHTML = sanitizeHTML(data?.getData('text/html') ?? '');
    if (template.content.textContent?.trim() || template.content.querySelector('table')) return false;
    event.preventDefault();
    void this.insertImages(files);
    return true;
  }
}

function prepare(html: string): string {
  return fromStorageHTML(sanitizeHTML(html));
}

function imageFiles(data: DataTransfer | null): File[] {
  return [...(data?.files ?? [])].filter((file) => IMAGE_TYPES.includes(file.type));
}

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
