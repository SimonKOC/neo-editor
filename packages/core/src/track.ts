import {
  applySuggestion,
  applySuggestions,
  deletion,
  insertion,
  isSuggestChangesEnabled,
  modification,
  revertSuggestion,
  revertSuggestions,
  suggestChanges,
  suggestChangesKey,
  transformToSuggestionTransaction,
} from '@handlewithcare/prosemirror-suggest-changes';
import { Extension, Mark, resolveExtensions, type AnyExtension } from '@tiptap/core';
import type { Mark as PMMark, Node, Schema } from '@tiptap/pm/model';
import { EditorState, type Command, type Transaction } from '@tiptap/pm/state';

export interface TrackedChange {
  id: string;
  type: 'insert' | 'delete' | 'format';
  author: string;
  at: Date | null;
  text: string;
  /** 문서 안의 시작 위치 */
  pos: number;
}

const TYPES = { insertion: 'insert', deletion: 'delete', modification: 'format' } as const;
type MarkName = keyof typeof TYPES;
const isTracked = (mark: PMMark) => mark.type.name in TYPES;

/** 변경 ID는 '시각-난수|작성자'다. 별도 저장소 없이 HTML만으로 작성자와 시각을 알 수 있다. */
export const createChangeId = (author: string) =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}|${author.replace(/[|\x00-\x1f]/g, ' ').slice(0, 80)}`;
const authorOf = (id: unknown) => String(id).split('|')[1] ?? '';
function timeOf(id: string): Date | null {
  const ms = parseInt(/^([\da-z]{8,9})-/.exec(id)?.[1] ?? '', 36);
  return ms ? new Date(ms) : null;
}

function parseId(el: HTMLElement): string | false {
  try {
    const id: unknown = JSON.parse(el.dataset.id ?? '');
    return typeof id === 'string' || typeof id === 'number' ? String(id) : false;
  } catch {
    return false; // 다른 곳에서 온 <ins>, <del>은 변경 기록이 아니다
  }
}
const json = (text: string | undefined) => {
  try {
    return text === undefined ? null : JSON.parse(text);
  } catch {
    return null;
  }
};

const idAttribute = { id: { default: '', rendered: false } };
const Insertion = Mark.create({
  name: 'insertion',
  inclusive: false,
  excludes: 'deletion modification insertion',
  addAttributes: () => idAttribute,
  parseHTML: () => [{ tag: 'ins', getAttrs: (el) => { const id = parseId(el); return id !== false && { id }; } }],
  renderHTML: ({ mark }) => insertion.toDOM!(mark, true) as any,
});
const Deletion = Mark.create({
  name: 'deletion',
  inclusive: false,
  excludes: 'insertion modification deletion',
  addAttributes: () => idAttribute,
  // 취소선의 <del> 규칙보다 먼저 확인한다
  parseHTML: () => [{ tag: 'del', priority: 60, getAttrs: (el) => { const id = parseId(el); return id !== false && { id }; } }],
  renderHTML: ({ mark }) => deletion.toDOM!(mark, true) as any,
});
const Modification = Mark.create({
  name: 'modification',
  inclusive: false,
  excludes: 'deletion insertion',
  addAttributes: () => ({
    ...idAttribute,
    type: { default: 'mark', rendered: false },
    attrName: { default: null, rendered: false },
    previousValue: { default: null, rendered: false },
    newValue: { default: null, rendered: false },
  }),
  parseHTML: () => [
    {
      tag: '[data-type="modification"]',
      priority: 60,
      getAttrs: (el) => {
        const id = parseId(el);
        return id !== false && {
          id,
          type: el.dataset.modType ?? 'mark',
          attrName: el.dataset.modAttr ?? null,
          previousValue: json(el.dataset.modPrevVal),
          newValue: json(el.dataset.modNewVal),
        };
      },
    },
  ],
  renderHTML: ({ mark }) => {
    const [tag, attrs, hole] = modification.toDOM!(mark, true) as any;
    return [tag, { ...attrs, ...(mark.attrs.attrName ? { 'data-mod-attr': mark.attrs.attrName } : {}) }, hole];
  },
});

const TrackPlugin = Extension.create<{ author: string }>({
  name: 'trackChanges',
  addOptions: () => ({ author: '' }),
  addProseMirrorPlugins: () => [suggestChanges()],
  dispatchTransaction({ transaction: tr, next }) {
    const { state } = this.editor;
    const sync = tr.getMeta('y-sync$');
    const skip =
      !tr.docChanged ||
      !isSuggestChangesEnabled(state) ||
      tr.getMeta('history$') ||
      sync?.isUndoRedoOperation ||
      sync?.isChangeOrigin ||
      'skip' in (tr.getMeta(suggestChangesKey) ?? {});
    if (skip) return next(tr);
    const id = createChangeId(this.options.author);
    const tracked = transformToSuggestionTransaction(tr, state, () => id);
    separateAuthors(tracked, state.doc, id);
    next(tracked);
  },
});

/**
 * 라이브러리는 붙어 있는 변경을 앞사람의 ID로 합치고, 남의 변경 안에 쓴 글자는 그 표시를 물려받는다.
 * 결과 문서에서 원래 있던 내용이면 원래 ID로 되돌리고, 새로 표시된 내용이면 내 ID를 붙인다.
 */
function separateAuthors(tr: Transaction, before: Node, id: string) {
  const mine = authorOf(id);
  const back = tr.mapping.invert();
  const fixes: { from: number; to: number; mark: PMMark; inline: boolean }[] = [];
  tr.doc.descendants((node, pos) => {
    const mark = node.marks.find(isTracked);
    if (!mark) return;
    for (let at = pos; at < pos + (node.isText ? node.nodeSize : 1); at++) {
      const old = back.mapResult(at, 1);
      const original = old.deletedAfter ? undefined : before.nodeAt(old.pos)?.marks.find((m) => m.type === mark.type);
      let right = original ?? mark;
      if (!original && authorOf(mark.attrs.id) !== mine) right = mark.type.create({ ...mark.attrs, id });
      if (right.attrs.id === mark.attrs.id) continue;
      const last = fixes.at(-1);
      if (node.isText && last?.inline && last.to === at && last.mark.eq(right)) last.to++;
      else fixes.push({ from: at, to: at + 1, mark: right, inline: node.isInline });
    }
  });
  for (const { from, to, mark, inline } of fixes) {
    if (inline) tr.addMark(from, to, mark);
    else tr.addNodeMark(from, mark);
  }
}

/** 변경 표시는 글자뿐 아니라 문단, 표의 행 등 블록에도 붙는다. 블록을 담는 노드가 이를 허용하게 한다. */
export function allowBlockChanges(extensions: AnyExtension[]): AnyExtension[] {
  const containers = ['doc', 'blockquote', 'listItem', 'bulletList', 'orderedList', 'table', 'tableRow', 'tableCell', 'tableHeader'];
  return resolveExtensions(extensions).map((extension) => {
    // 확장 객체는 같은 페이지의 다른 Tiptap 편집기와 공유될 수 있으므로 복사본을 바꾼다.
    const copy = Object.assign(Object.create(Object.getPrototypeOf(extension)), extension);
    copy.config = {
      ...extension.config,
      // 이미 펼쳤으므로 비운다. 남겨 두면 편집기가 다시 펼쳐 중복된다.
      addExtensions: () => [],
      ...(containers.includes(extension.name) ? { marks: 'insertion modification deletion' } : {}),
    };
    return copy;
  });
}

export const trackExtensions = (author: string) => [Insertion, Deletion, Modification, TrackPlugin.configure({ author })];

export function listChanges(doc: Node): TrackedChange[] {
  const changes = new Map<string, TrackedChange>();
  doc.descendants((node, pos) => {
    for (const mark of node.marks.filter(isTracked)) {
      const id = String(mark.attrs.id);
      const type = TYPES[mark.type.name as MarkName];
      const key = `${type}:${id}`;
      const text = (node.isText ? node.text! : node.textContent || (node.type.name === 'image' ? '[이미지]' : '')).replace(/\u200b/g, '');
      const found = changes.get(key);
      if (found) found.text += text;
      else changes.set(key, { id, type, author: authorOf(id), at: timeOf(id), text, pos });
    }
  });
  // 글자 서식을 바꾸면 같은 글자의 삭제와 추가로 기록된다. 사용자에게는 서식 변경 하나로 보여준다.
  return [...changes.values()].flatMap((change) => {
    const pair = change.type === 'format' ? undefined : changes.get(`${change.type === 'insert' ? 'delete' : 'insert'}:${change.id}`);
    if (!pair || pair.text !== change.text) return [change];
    return change.type === 'delete' ? [{ ...change, type: 'format' as const }] : [];
  });
}

/** 직접 변경 기록을 남길 때 쓰는 표시 */
export function changeMarks(schema: Schema, author: string) {
  const id = createChangeId(author);
  return { insertion: schema.marks.insertion.create({ id }), deletion: schema.marks.deletion.create({ id }) };
}

/**
 * 변경을 취소한다. id를 생략하면 모두 취소한다.
 * 라이브러리는 맞닿은 문단만 다시 합치므로, 문단을 나누고 그 사이에 넣은 이미지를 먼저 지운다.
 */
export const revertChanges = (id?: string): Command => (state, dispatch) => {
  const { tr } = state;
  state.doc.descendants((node, pos) => {
    if (node.type.name !== 'image') return;
    if (!node.marks.some((mark) => mark.type.name === 'insertion' && (id === undefined || mark.attrs.id === id))) return;
    const $at = tr.doc.resolve(tr.mapping.map(pos));
    // 셀에 이미지만 있는 경우처럼 비울 수 없는 곳은 라이브러리가 처리한다.
    if ($at.parent.canReplace($at.index(), $at.index() + 1)) tr.delete($at.pos, $at.pos + node.nodeSize);
  });
  const command = id === undefined ? revertSuggestions : revertSuggestion(id);
  const found = command(EditorState.create({ doc: tr.doc }), (rest) => rest.steps.forEach((step) => tr.step(step)));
  if (!found && !tr.docChanged) return false;
  dispatch?.(tr);
  return true;
};

/** 모두 적용하거나 취소했을 때의 문서. 편집 중인 문서는 바뀌지 않는다. */
export function resolvedDoc(state: EditorState, mode: 'accept' | 'reject'): Node {
  let doc = state.doc;
  (mode === 'accept' ? applySuggestions : revertChanges())(state, (tr) => (doc = tr.doc));
  return doc;
}

export const trackCommands = { applySuggestion, applySuggestions };
export { isSuggestChangesEnabled, suggestChangesKey };
