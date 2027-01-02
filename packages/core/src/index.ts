import { hasCellBorders, type BorderLine, type BorderMode } from './cells';
import { splitLinks } from './attachment';
import { clipboardSerializer, restoreImageUrls } from './clipboard';
import { addComment, changeComment, commentsAt, listComments, type CommentThread } from './comments';
import { compareHTML, type Comparison } from './diff';
import { applyFormat, copyFormat, type CopiedFormat } from './copy-format';
import { Editor, type Extensions } from '@tiptap/core';
import { closeHistory } from '@tiptap/pm/history';
import { DOMParser as SchemaParser, DOMSerializer, Fragment, Slice, type Mark, type Node, type Schema } from '@tiptap/pm/model';
import { EditorState, NodeSelection, Selection, TextSelection, type Transaction } from '@tiptap/pm/state';
import { CellSelection, isInTable, selectedRect } from '@tiptap/pm/tables';
import { Transform } from '@tiptap/pm/transform';
import { createExtensions } from './extensions';
import { addFootnote, changeFootnote, fillFootnotes, listFootnotes, selectedFootnote, type Footnote } from './footnote';
import { fromStorageHTML, tidyHTML, tidyInline, toStorageHTML } from './html';
import { safeUrl } from './safe-url';
import { findRemoved, sanitizeHTML } from './sanitize';
import { searchStatus, type SearchStatus } from './search';
import { changeMarks, isSuggestChangesEnabled, listChanges, packTableChanges, resolveChanges, resolveDoc, suggestChangesKey, type TrackedChange } from './track';
import { imageRowAt, PADDING, placeBeside, type ImageAttrs } from './image-row';
import { MIN_ROW_HEIGHT, rowHeight } from './row-height';
import { drawTableLine, planTableLine, type TableLine } from './draw-line';
import { splitCells, splitSize } from './split-cells';
import type { TableAlign } from './table-align';
import { moveLines, sortRows, type MoveDirection, type SortDirection } from './table-order';
import { insertTotals, isAutoTotals, readTotals, type TotalMode } from './table-total';
import { BORDER, columnWidths, equalWidths, fitWidths, setColumnWidths, shareWidths, stretchTables, tableAt } from './table-width';
import { fillToc } from './toc';
import { editImage, type CropArea, type ImageEdit } from './image-edit';
import { isMultilevelList, paragraphSpacing } from './paragraph';
import { pasteConverted } from './paste-text';
import { readVideo, VIDEO_WIDTH } from './video';
import { hasUploads, insertBlock, selectAfter, uploadKey, uploadPosition } from './uploads';

export { formatSource } from './html';
export type { Comparison } from './diff';
export { sanitizeHTML } from './sanitize';
export { TABLE_STYLES, tableStyleCell, type BorderLine, type BorderMode, type CellEdge, type TableStyle } from './cells';
export { readVideo, type VideoSource } from './video';
export { MIN_ROW_HEIGHT } from './row-height';
export { MAX_SPLIT } from './split-cells';
export type { TableLine } from './draw-line';
export { MAX_SPACING, type ParagraphSpacing } from './paragraph';
export type { CropArea } from './image-edit';
export type { TableAlign } from './table-align';
export type { MoveDirection, SortDirection } from './table-order';
export type { TotalMode } from './table-total';
export type { CommentItem, CommentThread } from './comments';
export type { Footnote } from './footnote';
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
  /** 제목이 없을 때 목차에 보여줄 안내 문구 */
  tocPlaceholder?: string;
  /** 메일을 보낼 때 바꿀 자리의 이름. 본문의 {이름}을 눈에 띄게 보여준다. */
  variables?: string[];
  /** 댓글과 변경 기록에 남길 이름 */
  author?: string;
  /** enabled면 처음부터 변경을 추적한다. author를 주면 변경 기록에는 이 이름을 쓴다. */
  trackChanges?: { author?: string; enabled?: boolean };
  /** @neo-editor/collab의 createCollaboration() 결과. 이때 content는 쓰지 않는다. */
  collaboration?: { extensions: Extensions };
  /** CSP에서 인라인 스타일에 nonce가 필요할 때 */
  nonce?: string;
  /**
   * 이미지를 받아 저장할 서버 주소, 또는 직접 올리고 주소를 돌려주는 함수. 없으면 base64로 문서에 넣는다.
   * 주소를 주면 multipart/form-data의 file로 보내고 { url }을 받는다.
   */
  uploadImage?: string | ((file: File) => Promise<{ url: string }>);
  /**
   * 첨부 파일을 받아 저장할 서버 주소, 또는 직접 올리고 주소를 돌려주는 함수. 요청과 응답은 uploadImage와 같다.
   * 없으면 파일을 첨부할 수 없다.
   */
  uploadFile?: string | ((file: File) => Promise<{ url: string }>);
  /** 새로 넣는 이미지의 최대 너비(px). 'full'이면 본문 너비까지. 기본은 240 */
  imageWidth?: number | 'full';
  onError?: (error: unknown) => void;
  /** 붙여넣은 HTML을 XSS 필터 전에 바꾼다. */
  transformPaste?: (html: string, rtf: string) => string;
  /** 서식 없이 붙여넣은 글자를 HTML로 바꾼다. 바꾸지 않을 글이면 null. language는 VS Code에서 복사한 글의 언어 */
  convertPastedText?: (text: string, language: string) => Promise<string> | null;
}

/** 너비(px), 본문이나 칸을 채우는 full, 원래 크기인 original. 모두 놓인 자리를 넘지 않는다. */
export type ImageSize = number | 'full' | 'original';
const DEFAULT_IMAGE_WIDTH = 240;
const MIN_IMAGE_WIDTH = 24;

export interface GetHTMLOptions {
  changes?: 'keep' | 'accept' | 'reject';
  comments?: 'keep' | 'remove';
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
    readonly code: 'unsupported-image' | 'upload-failed' | 'file-upload-failed' | 'image-edit-failed',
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
  /** Shift를 누르고 있는지. Ctrl+Shift+V는 글자 그대로 붙여넣는다. */
  private shift = false;
  /** 올리는 중인 base64 이미지 */
  private readonly embedded = new Map<string, Promise<void>>();
  /** 돌리거나 자른 이미지를 만들어 올리는 중인 개수 */
  private editing = 0;

  constructor(element: HTMLElement, options: EditorCoreOptions = {}) {
    this.options = options;
    this.engine = new Editor({
      element,
      injectNonce: options.nonce,
      extensions: createExtensions({
        placeholder: options.placeholder,
        captionPlaceholder: options.captionPlaceholder,
        tocPlaceholder: options.tocPlaceholder,
        variables: options.variables,
        author: this.trackAuthor(),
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
          keydown: (_view, event) => {
            this.shift = event.shiftKey && event.key !== 'Insert'; // Shift+Insert는 보통 붙여넣기다
            return false;
          },
          keyup: (_view, event) => {
            this.shift = event.shiftKey;
            return false;
          },
          blur: () => {
            this.shift = false;
            return false;
          },
        },
        // 엔진은 이어진 줄바꿈을 하나로 합쳐 빈 줄을 없애므로, 줄마다 문단을 만든다.
        clipboardTextParser: (text, $context, _plain, { state: { schema } }) => textSlice(schema, text, $context.marks()),
        transformPastedHTML: (html) => {
          const rtf = this.pastedRtf;
          this.pastedRtf = '';
          const source = restoreImageUrls(html);
          const result = prepare(options.transformPaste?.(source, rtf) ?? source);
          // Word의 그림처럼 HTML에 들어 있는 이미지도 문서에 들어간 다음 올린다.
          if (options.uploadImage && /src="data:image/i.test(result)) setTimeout(() => void this.uploadEmbeddedImages());
          return result;
        },
        // 이미지로 시작하는 문서는 처음부터 그 이미지가 선택되어 있다. 엔진은 이때의 클릭을 바뀐 것이 없다고 넘기고,
        // 이어서 브라우저의 커서를 따라가 선택을 풀어 버리므로 다시 선택한다.
        handleClickOn: (view, _pos, node, nodePos, _event, direct) => {
          const { selection } = view.state;
          if (!direct || !['image', 'video'].includes(node.type.name) || !(selection instanceof NodeSelection) || selection.from !== nodePos) return false;
          view.focus();
          view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, nodePos)));
          return true;
        },
        handlePaste: (_view, event) => this.takeImages(event, event.clipboardData) || this.takeText(event.clipboardData),
        handleDrop: (view, event, _slice, moved) => {
          if (moved || !droppedFiles(event.dataTransfer).length) return false;
          const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
          if (at) this.engine.commands.setTextSelection(at.pos);
          return this.takeImages(event, event.dataTransfer);
        },
      },
    });
    this.engine.view.setProps({ clipboardSerializer: clipboardSerializer(this.engine.schema) });
    this.engine.on('focus', () => this.restoreCursor());
    // 읽기 전용으로 만들면 열 너비 조절 플러그인이 빠져 나중에 켤 수 없으므로, 만든 뒤에 바꾼다.
    if (options.readOnly) this.setReadOnly(true);
    if (options.trackChanges?.enabled) this.setTracking(true);
  }

  /**
   * 빈 문서는 빈 문자열이다. 추적 중인 변경은 <ins>, <del>로 함께 저장된다.
   * changes를 주면 모두 적용하거나 취소한 결과를, comments에 'remove'를 주면 댓글을 뺀 결과를 얻는다. 편집 중인 문서는 바뀌지 않는다.
   */
  getHTML(options: GetHTMLOptions = {}): string {
    const { changes = 'keep', comments = 'keep' } = options;
    const { schema, state } = this.engine;
    let doc = changes === 'keep' ? state.doc : resolveDoc(state.doc, changes);
    if (isEmptyDoc(doc)) return '';
    if (comments === 'remove') doc = new Transform(doc).removeMark(0, doc.content.size, schema.marks.comment).doc;
    return this.serialize(doc.content);
  }

  /** 선택한 내용의 HTML. 추적 중인 변경은 적용하고 댓글은 뺀다. 선택한 것이 없으면 빈 문자열 */
  getSelectionHTML(): string {
    const { selection, schema, doc } = this.engine.state;
    if (selection.empty) return '';
    const { content } = doc.slice(selection.from, selection.to);
    // 문단 하나의 일부만 선택하면 글자만 나오므로 문단으로 감싼다.
    const part = schema.topNodeType.create(null, content.firstChild?.isInline ? schema.nodes.paragraph.create(null, content) : content);
    const clean = new Transform(resolveDoc(part, 'accept'));
    clean.removeMark(0, clean.doc.content.size, schema.marks.comment);
    return this.serialize(clean.doc.content);
  }

  /**
   * 예전 글을 지금 글로 고치면서 바뀐 곳을 표시한다. 양쪽 모두 추적 중인 변경은 적용하고 댓글은 뺀다.
   * before는 같은 방법으로 정리한 예전 글이다.
   */
  compareWith(before: string): Comparison & { before: string } {
    const { schema, state } = this.engine;
    const container = document.createElement('template');
    container.innerHTML = prepare(before);
    const read = (doc: Node) => {
      const clean = new Transform(resolveDoc(doc, 'accept'));
      clean.removeMark(0, clean.doc.content.size, schema.marks.comment);
      return isEmptyDoc(clean.doc) ? '' : this.serialize(clean.doc.content);
    };
    const old = read(SchemaParser.fromSchema(schema).parse(container.content));
    return { ...compareHTML(old, read(state.doc)), before: old };
  }

  /** 커서 자리에 HTML을 넣는다. 빈 문단에서는 그 문단을 대신한다. 실행 취소할 수 있다. cursor는 넣은 뒤 커서를 둘 곳이다. */
  insertHTML(html: string, cursor: 'start' | 'end' = 'end'): void {
    const { engine } = this;
    const container = document.createElement('template');
    container.innerHTML = prepare(html);
    const { content } = SchemaParser.fromSchema(engine.schema).parse(container.content);
    if (!engine.isEditable || !content.size) return;
    const { $from } = engine.state.selection;
    const start = $from.parent.content.size ? $from.pos : $from.before($from.depth || undefined);
    engine
      .chain()
      .focus()
      .insertContent(content.toJSON())
      .command(({ tr }) => {
        if (cursor === 'start') tr.setSelection(Selection.near(tr.doc.resolve(Math.min(start, tr.doc.content.size))));
        closeHistory(tr.scrollIntoView());
        return true;
      })
      .run();
  }

  /**
   * 단을 나눈 표를 본문 너비에 맞춰 넣는다. 커서가 있는 문단, 목록, 표를 나누지 않고 그 아래에 넣으며, 빈 문단이면 그 자리에 넣는다.
   * 이어서 넣어도 표 안에 표가 생기지 않는다.
   */
  insertLayout(html: string): void {
    const { state, view, schema, isEditable } = this.engine;
    const container = document.createElement('template');
    container.innerHTML = prepare(html);
    const { content } = SchemaParser.fromSchema(schema).parse(container.content);
    if (!isEditable || !content.size) return;
    const { $from, $to } = state.selection;
    let to = $to.depth ? $to.after(1) : $to.pos;
    // 표끼리 붙으면 사이에 글을 쓸 수 없으므로, 표 아래의 빈 문단은 남기고 그다음에 넣는다.
    const next = state.doc.nodeAt(to);
    if (state.doc.resolve(to).nodeBefore?.type.name === 'table' && next?.type.name === 'paragraph' && !next.content.size) to += next.nodeSize;
    const isBlank = $from.depth === 1 && $from.sameParent($to) && $from.parent.type.name === 'paragraph' && !$from.parent.content.size;
    const from = isBlank ? $from.before(1) : to;
    const tr = state.tr.replaceWith(from, to, stretchTables(content, this.contentWidth(), schema));
    tr.setSelection(Selection.near(tr.doc.resolve(from)));
    view.dispatch(closeHistory(tr.scrollIntoView()));
    view.focus();
  }

  private serialize(content: Fragment): string {
    const box = document.implementation.createHTMLDocument('').createElement('div');
    DOMSerializer.fromSchema(this.engine.schema).serializeFragment(content, { document: box.ownerDocument }, box);
    packTableChanges(box);
    fillToc(box);
    splitLinks(box);
    tidyInline(box);
    fillFootnotes(box);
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
    return { removed: findRemoved(tidyHTML(html), this.getHTML()) };
  }

  /** 사용자의 편집으로 문서를 바꾼다. 실행 취소할 수 있고 change가 발생한다. */
  replaceHTML(html: string): SetHTMLResult {
    this.engine.chain().setMeta(suggestChangesKey, { skip: true }).setContent(prepare(html)).run();
    return { removed: findRemoved(tidyHTML(html), this.getHTML()) };
  }

  getText(): string {
    return this.engine.getText({ blockSeparator: '\n' });
  }

  isEmpty(): boolean {
    return isEmptyDoc(this.engine.state.doc);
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

  private trackAuthor(): string {
    return this.options.trackChanges?.author ?? this.options.author ?? '';
  }

  /** 선택한 이미지가 다른 이미지와 나란히 놓여 있다. */
  isInImageRow(): boolean {
    const { doc, selection } = this.engine.state;
    return 'node' in selection && !!imageRowAt(doc, selection.from);
  }

  getComments(): CommentThread[] {
    return listComments(this.engine.state.doc);
  }

  /** 커서가 놓인 글자의 댓글 */
  getCommentsAtCursor(): CommentThread[] {
    const ids = commentsAt(this.engine.state);
    return ids.length ? this.getComments().filter(({ id }) => ids.includes(id)) : [];
  }

  /** 선택한 글자에 댓글을 달고 id를 돌려준다. 선택한 글자가 없거나 달 수 없는 곳이면 null */
  addComment(text: string): string | null {
    const added = addComment(this.engine.state, this.options.author ?? this.trackAuthor(), text);
    if (added) this.engine.view.dispatch(added.tr.setMeta(suggestChangesKey, { skip: true }));
    return added?.id ?? null;
  }

  replyComment(id: string, text: string): void {
    const author = this.options.author ?? this.trackAuthor();
    if (text.trim()) this.changeComment(id, (thread) => ({ ...thread, items: [...thread.items, { author, at: Date.now(), text: text.trim() }] }));
  }

  /** 해결한 댓글은 본문에 표시하지 않고 목록에만 남는다. */
  resolveComment(id: string, resolved = true): void {
    this.changeComment(id, (thread) => ({ ...thread, resolved }));
  }

  /** 답글까지 모두 지운다. */
  deleteComment(id: string): void {
    this.changeComment(id, () => null);
  }

  /** 댓글은 본문이 아니므로 변경 기록으로 남기지 않는다. */
  private changeComment(...change: Parameters<typeof changeComment> extends [unknown, ...infer Rest] ? Rest : never): void {
    const tr = changeComment(this.engine.state, ...change);
    if (tr) this.engine.view.dispatch(tr.setMeta(suggestChangesKey, { skip: true }));
  }

  focus(): void {
    this.engine.commands.focus();
  }

  /** 사이트의 <dialog>가 닫히면 포커스는 돌아오는데 커서는 본문 밖에 남아, 글자를 쳐도 들어가지 않는다. 원래 자리로 되돌린다. */
  private restoreCursor(): void {
    const { view } = this.engine;
    // 눌러서 들어온 것이면 브라우저가 커서를 옮길 때까지 기다린다.
    setTimeout(() => {
      if (this.engine.isDestroyed || !view.editable || !view.hasFocus() || view.composing) return;
      const anchor = (view.root as Document).getSelection()?.anchorNode;
      if (!anchor || !view.dom.contains(anchor)) view.focus();
    }, 30);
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

  /** 셀을 나눌 때 처음 보여줄 칸 수. 병합된 셀이면 병합하기 전의 칸 수이고, 표 밖이면 null */
  getSplitSize(): { rows: number; columns: number } | null {
    return splitSize(this.engine.state);
  }

  /** 선택한 셀(없으면 커서가 있는 셀)을 rows행 columns열로 나눈다. 본문 안에 있던 표는 계속 본문 안에 있게 한다. */
  splitCells(rows: number, columns: number): boolean {
    const { state, view } = this.engine;
    const tr = state.tr;
    const table = tableAt(state.selection.$from);
    if (!table || !this.engine.isEditable || !splitCells(state, tr, rows, columns)) return false;
    this.keepInside(tr, table);
    if (tr.docChanged) view.dispatch(closeHistory(tr)); // 바로 앞의 편집과 따로 취소되게 한다
    view.focus();
    return true;
  }

  /** 칸이 늘어 넓어진 표를, 전에 본문 안에 있었으면 계속 본문 안에 있게 한다. */
  private keepInside(tr: Transaction, table: { node: Node; pos: number }): void {
    const space = this.tableSpace(table.pos);
    const total = (node: Node) => columnWidths(node).reduce((a, b) => a + b, 0);
    const changed = { ...table, node: tr.doc.nodeAt(table.pos)! };
    if (!this.isTracking() && total(table.node) <= space && total(changed.node) > space) setColumnWidths(tr, changed, fitWidths(columnWidths(changed.node), space));
  }

  /** 표에서 화면의 from부터 to까지 끌었을 때 그을 선. cellPos는 끌기 시작한 셀의 위치다. 그을 곳이 없으면 null */
  planTableLine(cellPos: number, from: { x: number; y: number }, to: { x: number; y: number }): TableLine | null {
    return planTableLine(this.engine.view, cellPos, from, to);
  }

  /** planTableLine()으로 찾은 선을 긋는다. 셀 안을 지나면 그 자리에서 셀을 나눈다. */
  drawTableLine(plan: TableLine, line: BorderLine): boolean {
    const { state, view, isEditable } = this.engine;
    const node = state.doc.nodeAt(plan.tablePos);
    if (!isEditable || node?.type.name !== 'table') return false;
    const { tr } = state;
    drawTableLine(tr, plan, line);
    this.keepInside(tr, { node, pos: plan.tablePos });
    view.dispatch(closeHistory(tr));
    return true;
  }

  /** 셀을 선택했으면 그 열들을, 아니면 표의 모든 열을 같은 너비로 맞춘다. 전체 너비는 그대로다. */
  distributeColumns(): boolean {
    return this.changeTable((state, tr) => {
      const { table, tableStart, left, right, map } = selectedRect(state);
      const [from, to] = state.selection instanceof CellSelection && right - left > 1 ? [left, right] : [0, map.width];
      const widths = columnWidths(table);
      const known = widths.some(Boolean) ? fitWidths(widths, Infinity) : equalWidths(this.tableSpace(tableStart - 1), map.width);
      setColumnWidths(tr, { node: table, pos: tableStart - 1 }, shareWidths(known, from, to));
      return true;
    });
  }

  /** 셀을 선택했으면 그 행들을, 아니면 표의 모든 행을 같은 높이로 맞춘다. 내용이 가장 많은 행보다 낮아지지는 않는다. */
  distributeRows(): boolean {
    return this.changeTable((state, tr) => {
      const { table, tableStart, top, bottom, map } = selectedRect(state);
      const [from, to] = state.selection instanceof CellSelection && bottom - top > 1 ? [top, bottom] : [0, map.height];
      const dom = (this.engine.view.nodeDOM(tableStart - 1) as Element).querySelector('table')!;
      const heights = (el: HTMLTableElement) => [...el.rows].slice(from, to).map((row) => row.getBoundingClientRect().height);
      // 정해 둔 높이를 뺀 사본으로 내용에 필요한 높이를 잰다.
      const copy = dom.cloneNode(true) as HTMLTableElement;
      copy.style.cssText += ';position:absolute;visibility:hidden';
      for (const row of copy.rows) row.style.height = '';
      dom.after(copy);
      const needed = heights(copy);
      copy.remove();
      const average = heights(dom).reduce((a, b) => a + b, 0) / (to - from);
      const height = Math.max(MIN_ROW_HEIGHT, Math.ceil(Math.max(average, ...needed) - 0.1));
      table.forEach((_row, offset, index) => {
        if (index >= from && index < to) tr.setNodeAttribute(tableStart + offset, 'height', height);
      });
      return true;
    });
  }

  /** 선택한 행이나 열을 그쪽으로 옮길 수 있는지 */
  canMoveTableLine(direction: MoveDirection): boolean {
    return moveLines(this.engine.state, direction);
  }

  /** 선택한 행(up, down)이나 열(left, right)을 옆 줄과 바꾼다. 병합된 셀은 함께 옮긴다. */
  moveTableLine(direction: MoveDirection): boolean {
    return this.changeTable((state, tr) => moveLines(state, direction, tr.scrollIntoView()));
  }

  /** 표가 놓인 위치. 표 밖이면 null */
  getTableAlign(): TableAlign | null {
    const table = tableAt(this.engine.state.selection.$from);
    return table && (table.node.attrs.align ?? 'left');
  }

  setTableAlign(align: TableAlign): boolean {
    return this.engine.chain().focus().setTableAlign(align).run();
  }

  canSortTable(): boolean {
    return sortRows(this.engine.state, 'asc');
  }

  /** 커서가 있는 열을 기준으로 행을 정렬한다. 제목 행과 맨 아래 합계 행은 그대로 둔다. */
  sortTable(direction: SortDirection): boolean {
    return this.changeTable((state, tr) => sortRows(state, direction, tr));
  }

  /** insertTableTotal()로 넣을 값. 더할 수가 없거나 적을 자리가 없으면 null */
  getTableTotal(mode: TotalMode): string[] | null {
    return readTotals(this.engine.state, mode);
  }

  /** insertTableTotal()로 넣을 값이 표를 고칠 때마다 다시 계산되는지. 아니면 지금 값만 넣는다. */
  isTableTotalAuto(mode: TotalMode): boolean {
    return isAutoTotals(this.engine.state, mode);
  }

  /**
   * 선택한 칸의 합계나 평균을 아래(한 행이면 오른쪽)에 넣는다. 셀 하나에 커서가 있으면 위나 왼쪽의 수로 계산해 그 셀에 넣는다.
   * 자리가 없어 새 행을 만들면 첫 칸에 label을 적는다. 숫자나 행을 고치면 다시 계산하고, 그 셀을 직접 고치면 멈춘다.
   */
  insertTableTotal(mode: TotalMode, label?: string): boolean {
    return this.changeTable((state, tr) => insertTotals(state, tr, mode, label));
  }

  /** 바로 앞의 편집과 따로 실행 취소되는 표 편집 */
  private changeTable(change: (state: EditorState, tr: Transaction) => boolean): boolean {
    const { state, view, isEditable } = this.engine;
    const { tr } = state;
    if (!isEditable || !isInTable(state) || !change(state, tr)) return false;
    if (tr.docChanged) view.dispatch(closeHistory(tr));
    view.focus();
    return true;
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
    const change = changeMarks(engine.schema, this.trackAuthor());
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

  /** 지금 커서 위치에 동영상을 넣는다. 유튜브, Vimeo, 네이버 TV의 주소나 공유 코드, 동영상 파일의 주소를 받는다. 쓸 수 없는 주소면 false */
  insertVideo(address: string): boolean {
    const video = readVideo(address);
    if (!video) return false;
    const { engine } = this;
    const { tr, schema } = engine.state;
    const width = Math.min(video.vertical ? 315 : VIDEO_WIDTH, Math.floor(this.contentWidth()));
    const node = schema.nodes.video.create({ src: video.src, width, height: Math.round(video.vertical ? (width * 16) / 9 : (width * 9) / 16) });
    const tracking = this.isTracking();
    const change = tracking ? changeMarks(schema, this.trackAuthor()) : null;
    selectAfter(tr, insertBlock(tr, tr.selection.from, node, change));
    if (tracking) tr.setMeta(suggestChangesKey, { skip: true }); // 위에서 이미 기록했다
    engine.view.dispatch(tr);
    engine.view.focus();
    return true;
  }

  canAttachFiles(): boolean {
    return !!this.options.uploadFile;
  }

  /** 파일을 올리고 지금 커서 위치에 링크로 넣는다. 이미지도 본문에 보이지 않고 파일로 첨부된다. */
  async insertFiles(files: File[]): Promise<void> {
    const { engine } = this;
    if (!this.canAttachFiles() || !files.length) return;
    const pos = engine.state.selection.from;
    const jobs = files.map((file) => ({
      id: {},
      file,
      loaded: this.upload(file, 'file').catch((error: unknown) => ({ error })),
    }));
    engine.view.dispatch(engine.state.tr.setMeta(uploadKey, { add: jobs.map(({ id }) => ({ id, pos })) }));
    const change = changeMarks(engine.schema, this.trackAuthor());
    for (const { id, file, loaded } of jobs) {
      const result = await loaded;
      if (engine.isDestroyed) return;
      const at = uploadPosition(engine.state, id);
      if (at === null) continue; // 그 자리가 지워졌거나 다른 문서를 불러왔다
      const { tr, schema } = engine.state;
      const href = typeof result === 'string' ? safeUrl(result) : '';
      if (!href) {
        engine.view.dispatch(tr.setMeta(uploadKey, { remove: id }));
        (this.options.onError ?? console.error)(typeof result === 'string' ? new EditorError('file-upload-failed', result.slice(0, 80)) : result.error);
        continue;
      }
      const tracking = this.isTracking();
      const marks = tracking ? [change.insertion] : [];
      const content = [schema.nodes.attachment.create({ href, name: file.name, size: file.size }, null, marks), schema.text(' ', marks)];
      const { parent } = tr.doc.resolve(at);
      if (parent.inlineContent && !parent.type.spec.code) tr.insert(at, content);
      else insertBlock(tr, at, schema.nodes.paragraph.create(null, content), tracking ? change : null);
      if (tracking) tr.setMeta(suggestChangesKey, { skip: true }); // 위에서 이미 기록했다
      engine.view.dispatch(tr.setMeta(uploadKey, { remove: id }).scrollIntoView());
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

  /** 선택한 이미지나 동영상의 크기를 바꾸는 데 필요한 값. 선택하지 않았으면 null */
  private selectedImage() {
    const { state, view } = this.engine;
    if (!(state.selection instanceof NodeSelection) || !['image', 'video'].includes(state.selection.node.type.name)) return null;
    const { from: pos, node } = state.selection;
    const isVideo = node.type.name === 'video';
    const dom = view.nodeDOM(pos) as HTMLElement | null;
    const img = dom?.querySelector('img');
    let [width, height] = img?.naturalWidth ? [img.naturalWidth, img.naturalHeight] : [node.attrs.width, node.attrs.height];
    if (isVideo) {
      const ratio = width && height ? height / width : 9 / 16;
      width = ratio > 1 ? 315 : VIDEO_WIDTH;
      height = width * ratio;
    }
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

  /** 선택한 이미지나 동영상의 너비(px). 선택하지 않았으면 null */
  getImageWidth(): number | null {
    return this.selectedImage()?.current ?? null;
  }

  /** 선택한 셀의 해당 선이 모두 line(null이면 선 없음)과 같은지. 해당하는 선이 없으면 null */
  hasCellBorders(mode: BorderMode, line: BorderLine | null): boolean | null {
    return hasCellBorders(this.engine.state, mode, line);
  }

  /** 선택한 행의 높이(px). 내용에 맞추고 있거나 행마다 다르면 null */
  getRowHeight(): number | null {
    return rowHeight(this.engine.state);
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

  /** 선택한 이미지를 90도 돌린다. */
  rotateImage(direction: 'left' | 'right'): Promise<void> {
    return this.editImage({ rotate: direction });
  }

  /** 선택한 이미지를 자른다. 영역은 이미지의 너비와 높이를 1로 본 값이다. */
  cropImage(crop: CropArea): Promise<void> {
    const size = (value: number) => Math.min(1, Math.max(0, value));
    const [x, y] = [size(crop.x), size(crop.y)];
    const area = { x, y, width: Math.min(size(crop.width), 1 - x), height: Math.min(size(crop.height), 1 - y) };
    return area.width > 0 && area.height > 0 ? this.editImage({ crop: area }) : Promise.resolve();
  }

  /** 새 이미지를 만들어 올린 뒤 원래 이미지와 바꾼다. 실행 취소하면 원래 이미지로 돌아온다. */
  private async editImage(edit: ImageEdit): Promise<void> {
    const { engine } = this;
    const { selection } = engine.state;
    if (!engine.isEditable || !(selection instanceof NodeSelection) || selection.node.type.name !== 'image') return;
    const { src } = selection.node.attrs;
    const shown = this.getImageWidth() ?? 0;
    // 올리는 동안 앞에 글을 써도 같은 이미지를 찾는다.
    let at = selection.from;
    const follow = ({ transaction }: { transaction: Transaction }) => {
      at = transaction.mapping.map(at);
    };
    engine.on('transaction', follow);
    this.editing++;
    try {
      const made = await editImage(src, edit).catch(() => {
        throw new EditorError('image-edit-failed', '');
      });
      const url = await this.upload(made.file);
      const node = engine.isDestroyed ? null : engine.state.doc.nodeAt(at);
      if (node?.type.name !== 'image' || node.attrs.src !== src) return; // 그사이 지웠거나 다른 문서를 불러왔다
      const ratio = made.height / made.width;
      const row = imageRowAt(engine.state.doc, at);
      const space = row ? Infinity : this.contentWidth((engine.view.nodeDOM(at) as Element | null)?.parentElement);
      // 돌리면 보이던 높이가 너비가 된다. 나란히 놓은 이미지는 줄이 어긋나지 않게 칸 너비를 지킨다.
      const wanted = 'crop' in edit ? shown * edit.crop.width : row ? shown : shown / ratio;
      const width = Math.max(MIN_IMAGE_WIDTH, Math.round(Math.min(wanted, space)));
      const { tr } = engine.state;
      tr.setNodeMarkup(at, null, { ...node.attrs, src: url, width, height: Math.max(1, Math.round(width * ratio)) });
      if (row) {
        const widths = columnWidths(row.node).map((w, i) => (i === row.index ? width + PADDING : w));
        setColumnWidths(tr, { node: tr.doc.nodeAt(row.pos)!, pos: row.pos }, widths);
      }
      const now = engine.state.selection;
      if (now instanceof NodeSelection && now.from === at) tr.setSelection(NodeSelection.create(tr.doc, at));
      engine.view.dispatch(closeHistory(tr));
    } catch (error) {
      (this.options.onError ?? console.error)(error);
    } finally {
      this.editing--;
      engine.off('transaction', follow);
    }
  }

  /** 선택한 문단의 위아래 간격(pt). 기본 간격이면 null, 문단마다 다르면 undefined */
  getParagraphSpacing(): { before?: number | null; after?: number | null } {
    return paragraphSpacing(this.engine.state);
  }

  /** 커서가 1.1.처럼 번호를 매기는 목록 안에 있는지 */
  isMultilevelList(): boolean {
    return isMultilevelList(this.engine.state);
  }

  /** 제목을 모은 목차를 넣는다. 제목을 고치면 저절로 바뀐다. */
  insertTableOfContents(): void {
    this.engine.chain().focus().insertContent({ type: 'tableOfContents' }).run();
  }

  /** 글에 나오는 순서대로 */
  getFootnotes(): Footnote[] {
    return listFootnotes(this.engine.state.doc);
  }

  /** 번호를 눌러 선택한 각주. 없으면 null */
  getSelectedFootnote(): Footnote | null {
    return selectedFootnote(this.engine.state);
  }

  /** 커서나 선택한 글자 뒤에 각주를 넣는다. 내용이 없거나 코드 블록처럼 넣을 수 없는 곳이면 false */
  insertFootnote(text: string): boolean {
    return this.changeFootnotes(addFootnote(this.engine.state, text));
  }

  /** 선택한 각주의 내용을 바꾼다. 빈 글을 주면 각주를 지운다. */
  updateFootnote(text: string): boolean {
    return this.changeFootnotes(changeFootnote(this.engine.state, text));
  }

  private changeFootnotes(tr: Transaction | null): boolean {
    const { view, isEditable } = this.engine;
    if (!tr || !isEditable) return false;
    view.dispatch(closeHistory(tr).scrollIntoView());
    view.focus();
    return true;
  }

  isUploading(): boolean {
    return this.editing > 0 || hasUploads(this.engine.state) || this.embedded.size > 0;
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

  private async upload(file: File, kind: 'image' | 'file' = 'image'): Promise<string> {
    const target = kind === 'image' ? this.options.uploadImage : this.options.uploadFile;
    const code = kind === 'image' ? 'upload-failed' : 'file-upload-failed';
    if (!target) return readDataURL(file);
    if (typeof target === 'function') return (await target(file)).url;
    const body = new FormData();
    body.append('file', file, file.name);
    const response = await fetch(target, { method: 'POST', body }).catch((error: Error) => {
      throw new EditorError(code, error.message);
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || typeof result?.url !== 'string' || !result.url) {
      throw new EditorError(code, typeof result?.message === 'string' ? result.message : `HTTP ${response.status}`);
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

  /** 서식 없는 글자를 바꿀 수 있으면 직접 넣는다. */
  private takeText(data: DataTransfer | null): boolean {
    const { engine, options } = this;
    const { selection } = engine.state;
    const text = data?.getData('text/plain');
    if (!text || this.shift || !options.convertPastedText || selection instanceof CellSelection || !selection.$from.parent.inlineContent || selection.$from.parent.type.spec.code) return false;
    let language = '';
    try {
      language = String(JSON.parse(data!.getData('vscode-editor-data') || '{}').mode ?? '');
    } catch {
      // 다른 프로그램이 넣은 값
    }
    // VS Code는 글자의 색을 HTML로 함께 넣는다. 그 밖의 HTML은 이미 서식이 있는 글이다.
    if (!language && data!.getData('text/html')) return false;
    const converted = options.convertPastedText(text, language);
    if (!converted) return false;
    const inTable = isInTable(engine.state);
    const ready = converted.then((html) => {
      const container = document.createElement('template');
      container.innerHTML = prepare(html);
      // 표 안에 표를 넣지 않는다.
      return inTable && container.content.querySelector('table') ? null : SchemaParser.fromSchema(engine.schema).parse(container.content);
    });
    void pasteConverted(engine, textSlice(engine.schema, text, selection.$from.marks()), ready).then((done) => {
      if (done && options.uploadImage && this.embeddedSources().length) void this.uploadEmbeddedImages();
    });
    return true;
  }

  private takeImages(event: Event, data: DataTransfer | null): boolean {
    const files = droppedFiles(data);
    if (!files.length) return false;
    event.preventDefault();
    // 첨부할 수 없으면 이미지가 아닌 파일도 넘겨 지원하지 않는다고 알린다.
    const isImage = (file: File) => !this.canAttachFiles() || IMAGE_TYPES.includes(file.type);
    const images = files.filter(isImage);
    const others = files.filter((file) => !isImage(file));
    // 이미지를 올리는 동안 커서를 옮겨도 놓은 자리에 들어가도록 함께 시작한다.
    if (images.length) void this.insertImages(images);
    void this.insertFiles(others);
    return true;
  }
}

function isEmptyDoc(doc: Node): boolean {
  const only = doc.firstChild;
  return doc.childCount === 1 && only?.type.name === 'paragraph' && only.childCount === 0;
}

/** 줄마다 한 문단인 글 */
function textSlice(schema: Schema, text: string, marks: readonly Mark[]): Slice {
  const lines = text.split(/\r\n?|\n/).map((line) => schema.nodes.paragraph.create(null, line ? schema.text(line, marks) : null));
  return Slice.maxOpen(Fragment.from(lines));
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
