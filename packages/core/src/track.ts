import {
  deletion,
  insertion,
  isSuggestChangesEnabled,
  modification,
  suggestChanges,
  suggestChangesKey,
  transformToSuggestionTransaction,
} from '@handlewithcare/prosemirror-suggest-changes';
import { Extension, Mark, resolveExtensions, type AnyExtension } from '@tiptap/core';
import { Fragment, Mark as PMMark, type MarkType, type Node, type Schema } from '@tiptap/pm/model';
import { Selection, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { TableMap } from '@tiptap/pm/tables';
import { AddMarkStep, AttrStep, RemoveMarkStep, ReplaceAroundStep, ReplaceStep, Transform, type Step } from '@tiptap/pm/transform';
import { updateTotalsIn } from './table-total';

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

function parseId(text: string | undefined): string | false {
  try {
    const id: unknown = JSON.parse(text ?? '');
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

type Data = Record<string, string | undefined>;
const readId = (data: Data) => {
  const id = parseId(data.id);
  return id !== false && { id };
};
const readModification = (data: Data) => {
  const id = parseId(data.id);
  return id !== false && {
    id,
    type: data.modType ?? 'mark',
    attrName: data.modAttr ?? null,
    previousValue: json(data.modPrevVal),
    newValue: json(data.modNewVal),
  };
};

/** 행이나 셀 하나에 붙는 변경 표시의 최대 개수. 셀의 속성 수보다 넉넉하다. */
const MAX_CHANGES = 12;

/** packTableChanges()가 행과 셀의 속성에 적은 기록을 읽는다. 규칙 하나가 표시를 하나만 만들므로 개수만큼 둔다. */
const tableRules = (tag: string, read: (data: Data) => Record<string, unknown> | false) =>
  Array.from({ length: MAX_CHANGES }, (_, i) => ({
    tag: 'tr[data-changes], td[data-changes], th[data-changes]',
    priority: 60,
    consuming: false,
    getAttrs: (el: HTMLElement) => {
      const list: unknown = json(el.dataset.changes);
      const entry: unknown = Array.isArray(list) ? list[i] : null;
      return Array.isArray(entry) && entry[0] === tag && !!entry[1] && read(entry[1]);
    },
  }));

const idAttribute = { id: { default: '', rendered: false } };
const Insertion = Mark.create({
  name: 'insertion',
  inclusive: false,
  excludes: 'deletion modification insertion',
  addAttributes: () => idAttribute,
  parseHTML: () => [{ tag: 'ins', getAttrs: (el) => readId(el.dataset) }, ...tableRules('ins', readId)],
  renderHTML: ({ mark }) => insertion.toDOM!(mark, true) as any,
});
const Deletion = Mark.create({
  name: 'deletion',
  inclusive: false,
  excludes: 'insertion modification deletion',
  addAttributes: () => idAttribute,
  // 취소선의 <del> 규칙보다 먼저 확인한다
  parseHTML: () => [{ tag: 'del', priority: 60, getAttrs: (el) => readId(el.dataset) }, ...tableRules('del', readId)],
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
    { tag: '[data-type="modification"]', priority: 60, getAttrs: (el) => readModification(el.dataset) },
    ...tableRules('span', readModification),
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
    next(record(tr, state, this.options.author, this.editor.view.composing));
  },
});

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** 크기는 그대로 두고 블록의 종류나 속성만 바꾸는 단계 */
function isMarkupStep(step: Step, doc: Node): boolean {
  if (step instanceof AttrStep) return true;
  if (step instanceof ReplaceAroundStep) {
    const { from, to, gapFrom, gapTo, slice } = step;
    // 목록에서 꺼내는 단계도 크기는 같으므로, 정말 블록 하나의 겉만 바꾸는지 확인한다.
    const same = step.insert === 1 && slice.size === 2 && !slice.openStart && !slice.openEnd && gapFrom === from + 1 && gapTo === to - 1;
    return same && doc.nodeAt(from)?.nodeSize === to - from;
  }
  if (!(step instanceof ReplaceStep) || step.to !== step.from + 1 || step.slice.size !== 1) return false;
  const node = step.slice.content.firstChild;
  return !!node?.isBlock && doc.nodeAt(step.from)?.type === node.type;
}

const isMarkStep = (step: Step) => step instanceof AddMarkStep || step instanceof RemoveMarkStep;

/** 한 문단 안에 글자만 넣는 단계. 입력할 때마다 문서 전체를 확인하지 않도록 구분한다. */
const isTyping = (step: Step) => step instanceof ReplaceStep && step.from === step.to && step.slice.openStart === 0 && !!step.slice.content.firstChild?.isInline;

/**
 * 편집을 변경 기록으로 바꾼다. 모두 취소하면 원래 문서가, 모두 적용하면 편집한 결과가 나와야 한다.
 * 글자 편집은 라이브러리에 맡기고, 그 결과가 이 조건에 맞지 않으면 바뀐 블록을 통째로 지우고 넣은 것으로 기록한다.
 */
function record(tr: Transaction, state: EditorState, author: string, composing: boolean): Transaction {
  const id = createChangeId(author);
  if (tr.steps.every((step, i) => isMarkupStep(step, tr.docs[i]))) return recordMarkup(tr, id);
  const marked = tr.steps.filter(isMarkStep).length;
  if (marked && tr.steps.every((step, i) => isMarkStep(step) || isMarkupStep(step, tr.docs[i]))) return recordMarks(tr, state, id);
  // 표 등으로 끝나면 엔진이 나중에 빈 문단을 붙인다. 취소할 때 함께 사라지도록 미리 넣어 기록한다.
  if (!ENDINGS.includes(tr.doc.lastChild?.type.name ?? '')) tr.insert(tr.doc.content.size, state.schema.nodes.paragraph.create());
  if (tr.steps.some((step, i) => step instanceof ReplaceAroundStep && !isMarkupStep(step, tr.docs[i]))) return recordBlocks(tr, state, id);
  // 라이브러리는 서식 단계마다 글을 새로 넣어, 단계가 많으면 글이 끝없이 불어나 화면이 멈춘다.
  if (marked > 2) return recordBlocks(tr, state, id);
  try {
    const tracked = transformToSuggestionTransaction(tr, state, () => createChangeId(author));
    separateAuthors(tracked, state.doc, id);
    if (composing || tr.steps.every(isTyping)) return tracked;
    if (!hasBrokenTable(tracked.doc) && isExact(tracked.doc, state.doc, tr.doc)) return tracked;
  } catch {
    // 라이브러리가 처리하지 못하는 편집이다
  }
  return recordBlocks(tr, state, id);
}

/** 모두 취소하면 before가, 모두 적용하면 after가 나오는지 */
const isExact = (tracked: Node, before: Node, after: Node) =>
  resolveDoc(tracked, 'reject').eq(resolveDoc(before, 'reject')) && resolveDoc(tracked, 'accept').eq(resolveDoc(after, 'accept'));

/** 글자 서식이 바뀐 곳은 처음 모습을 지운 것으로, 바뀐 모습을 넣은 것으로 나란히 둔다. */
function recordMarks(tr: Transaction, state: EditorState, id: string): Transaction {
  const { insertion, deletion } = state.schema.marks;
  const work = new Transform(state.doc);
  for (const step of tr.steps) work.step(step);
  recordMarkup(work, id);

  const changes: { from: number; to: number; old: Node[] }[] = [];
  work.doc.descendants((node, pos) => {
    if (hasMark(node, 'insertion')) return false; // 새로 넣은 글은 그대로 바꾸면 된다
    if (!node.isInline) return true;
    const end = pos + node.nodeSize;
    state.doc.nodesBetween(pos, end, (before, at) => {
      if (!before.isInline || PMMark.sameSet(before.marks, node.marks)) return;
      const [from, to] = [Math.max(pos, at), Math.min(end, at + before.nodeSize)];
      const old = before.isText ? before.cut(from - at, to - at) : before;
      const last = changes.at(-1);
      if (last?.to === from && !hasMark(last.old[0], 'deletion') && !hasMark(old, 'deletion')) {
        last.to = to;
        last.old.push(old);
      } else changes.push({ from, to, old: [old] });
    });
    return false;
  });
  for (const { from, to, old } of changes.reverse()) {
    if (hasMark(old[0], 'deletion')) {
      work.replaceWith(from, to, old); // 지운 글은 취소하면 그대로 돌아와야 하므로 바꾸지 않는다
      continue;
    }
    work.addMark(from, to, insertion.create({ id }));
    work.insert(from, old.map((node) => node.mark(deletion.create({ id }).addToSet(node.marks))));
  }
  // 코드처럼 다른 표시를 함께 둘 수 없는 서식이 있다.
  if (!isExact(work.doc, state.doc, tr.doc)) return recordBlocks(tr, state, id);
  const { storedMarks, storedMarksSet } = tr;
  for (const step of work.steps.slice(tr.steps.length)) tr.step(step);
  return storedMarksSet ? tr.setStoredMarks(storedMarks) : tr;
}

/** 제목, 정렬, 셀 배경처럼 종류나 속성이 바뀐 블록에 처음 값을 적어 둔다. */
function recordMarkup<T extends Transform>(tr: T, id: string): T {
  const { before } = tr;
  const type = tr.doc.type.schema.marks.modification;
  let deletedTo = 0;
  tr.doc.descendants((node, pos) => {
    if (node.isText || hasMark(node, 'insertion')) return false; // 새로 넣은 블록은 그대로 바꾸면 된다
    const old = before.nodeAt(pos)!;
    if (hasMark(node, 'deletion')) deletedTo = Math.max(deletedTo, pos + node.nodeSize);
    if (old.type === node.type && sameValue(old.attrs, node.attrs)) return true;
    if (pos < deletedTo) {
      // 지운 블록은 취소하면 그대로 돌아와야 하므로 바꾸지 않는다.
      tr.setNodeMarkup(pos, old.type, old.attrs, old.marks);
      return true;
    }
    const mods = old.marks.filter((mark) => mark.type === type);
    const first = originalMarkup(old, mods);
    const wanted =
      first.type !== node.type.name
        ? [{ type: 'nodeType', attrName: null, previousValue: first, newValue: node.type.name }]
        : Object.keys(node.attrs)
            .filter((name) => !sameValue(node.attrs[name], first.attrs[name]))
            .map((name) => ({ type: 'attr', attrName: name, previousValue: first.attrs[name] ?? null, newValue: node.attrs[name] }));
    // 이번에 바뀌지 않은 기록은 누가 언제 했는지 그대로 둔다.
    const marks = wanted.map((attrs) => mods.find((mod) => sameValue({ ...mod.attrs, id }, { id, ...attrs })) ?? type.create({ id, ...attrs }));
    for (const mark of node.marks) if (mark.type === type && !mark.isInSet(marks)) tr.removeNodeMark(pos, mark);
    for (const mark of marks) if (!mark.isInSet(node.marks)) tr.addNodeMark(pos, mark);
    return true;
  });
  return tr;
}

/** 기록된 변경이 없었다면 이 블록이 가졌을 종류와 속성 */
function originalMarkup(node: Node, mods: readonly PMMark[]): { type: string; attrs: Record<string, any> } {
  let type = node.type.name;
  let attrs: Record<string, any> = { ...node.attrs };
  const typeMod = mods.find((mod) => mod.attrs.type === 'nodeType');
  if (typeMod) {
    const { previousValue: value } = typeMod.attrs;
    if (typeof value === 'string') type = value; // 예전에 저장한 글에는 종류만 있다
    else if (typeof value?.type === 'string') ({ type, attrs } = { type: value.type, attrs: { ...value.attrs } });
  }
  for (const { attrs: mod } of mods) if (mod.type === 'attr' && mod.attrName) attrs[mod.attrName] = mod.previousValue;
  return { type, attrs };
}

const ENDINGS = ['paragraph', 'heading', 'bulletList', 'orderedList'];
const hasMark = (node: Node, name: MarkName) => node.marks.some((mark) => mark.type.name === name);

/** 지운 표시와 속성 변경 표시는 함께 둘 수 없으므로, 속성을 처음 값으로 되돌리고 지운 것으로 표시한다. */
function asDeleted(node: Node, mark: PMMark): Node {
  const mods = node.marks.filter((m) => m.type.name === 'modification');
  const first = originalMarkup(node, mods);
  const type = mods.length ? node.type.schema.nodes[first.type] : undefined;
  const marks = mark.addToSet(node.marks);
  return type?.validContent(node.content) ? type.create(first.attrs, node.content, marks) : node.mark(marks);
}

/** 셀의 일부만 지운 것으로 두면 칸이 어긋난다. 엔진이 빈 셀을 채워 넣기 전에 확인한다. */
function hasBrokenTable(doc: Node): boolean {
  let broken = false;
  doc.descendants((node) => {
    if (node.type.name === 'table' && TableMap.get(node).problems) broken = true;
    return !broken && !node.isTextblock;
  });
  return broken;
}

/** 목록이나 인용처럼 구조가 바뀐 편집은, 달라진 블록만 지운 것과 넣은 것으로 나란히 둔다. */
function recordBlocks(tr: Transaction, state: EditorState, id: string): Transaction {
  const { insertion, deletion } = state.schema.marks;
  const levels: { from: number; to: number; content: Fragment; shift: number }[] = [];
  let [old, now, start] = [state.doc, tr.doc, 0];
  for (;;) {
    let first = 0;
    while (first < old.childCount && first < now.childCount && old.child(first).eq(now.child(first))) first++;
    let last = 0;
    while (last < Math.min(old.childCount, now.childCount) - first && old.child(old.childCount - 1 - last).eq(now.child(now.childCount - 1 - last))) last++;
    const removed = old.children.slice(first, old.childCount - last);
    const added = now.children.slice(first, now.childCount - last);
    const offset = old.children.slice(0, first).reduce((sum, node) => sum + node.nodeSize, start);
    // 행과 칸을 두 벌로 두면 표가 어긋나므로, 그때는 표 전체를 바꾼 것으로 본다.
    if (!['table', 'tableRow'].includes(old.type.name)) {
      const kept = removed.filter((node) => !hasMark(node, 'insertion'));
      const content = Fragment.from([
        ...kept.map((node) => (hasMark(node, 'deletion') ? node : asDeleted(node, deletion.create({ id })))),
        ...added.filter((node) => !hasMark(node, 'deletion')).map((node) => node.mark(insertion.create({ id }).addToSet(node.marks))),
      ]);
      const whole = old.content.cut(0, offset - start).append(content).append(old.content.cut(offset - start + sizeOf(removed)));
      if (old.type.validContent(whole)) levels.push({ from: offset, to: offset + sizeOf(removed), content, shift: sizeOf(kept) });
    }
    const [a, b] = [removed[0], added[0]];
    if (removed.length !== 1 || added.length !== 1 || a.isTextblock || a.isLeaf || !a.sameMarkup(b)) break;
    if (hasMark(a, 'insertion') || hasMark(a, 'deletion')) break;
    [old, now, start] = [a, b, offset + 1];
  }
  const level = levels.at(-1);
  if (!level) return tr; // 나타낼 방법이 없으면 편집이라도 살린다
  const { from, to, content, shift } = level;
  const tracked = state.tr;
  if (from !== to || content.size) tracked.replaceWith(from, to, content);
  // 커서는 새로 넣은 쪽에 둔다.
  const move = (pos: number) => tracked.doc.resolve(Math.min(tracked.doc.content.size, pos > from ? pos + shift : pos));
  const { selection } = tr;
  tracked.setSelection(selection instanceof TextSelection ? TextSelection.between(move(selection.anchor), move(selection.head)) : Selection.near(move(selection.from)));
  if (tr.storedMarksSet) tracked.setStoredMarks(tr.storedMarks);
  if (tr.scrolledIntoView) tracked.scrollIntoView();
  for (const [key, value] of Object.entries((tr as unknown as { meta: Record<string, unknown> }).meta)) tracked.setMeta(key, value);
  return tracked;
}
const sizeOf = (nodes: readonly Node[]) => nodes.reduce((sum, node) => sum + node.nodeSize, 0);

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

/**
 * 변경 표시는 글자뿐 아니라 문단, 표의 행 등 블록에도 붙는다. 블록을 담는 노드가 이를 허용하게 한다.
 * StarterKit에 든 확장도 여기서 펼치므로, 설정으로 바꿀 수 없는 값은 overrides로 함께 바꾼다.
 */
export function allowBlockChanges(extensions: AnyExtension[], overrides: Record<string, object> = {}): AnyExtension[] {
  const containers = ['doc', 'blockquote', 'listItem', 'bulletList', 'orderedList', 'table', 'tableRow', 'tableCell', 'tableHeader'];
  return resolveExtensions(extensions).map((extension) => {
    // 확장 객체는 같은 페이지의 다른 Tiptap 편집기와 공유될 수 있으므로 복사본을 바꾼다.
    const copy = Object.assign(Object.create(Object.getPrototypeOf(extension)), extension);
    copy.config = {
      ...extension.config,
      // 이미 펼쳤으므로 비운다. 남겨 두면 편집기가 다시 펼쳐 중복된다.
      addExtensions: () => [],
      ...(containers.includes(extension.name) ? { marks: 'insertion modification deletion' } : {}),
      ...overrides[extension.name],
    };
    return copy;
  });
}

export const trackExtensions = (author: string) => [Insertion, Deletion, Modification, TrackPlugin.configure({ author })];

/** 글자가 없는 것을 변경 목록에 보여줄 이름 */
const BLOCK_NAMES: Record<string, (node: Node) => string> = {
  image: () => '[이미지]',
  video: () => '[동영상]',
  tableOfContents: () => '[목차]',
  attachment: (node) => `[${node.attrs.name}]`,
};

export function listChanges(doc: Node): TrackedChange[] {
  const changes = new Map<string, TrackedChange>();
  doc.descendants((node, pos) => {
    for (const mark of node.marks.filter(isTracked)) {
      const id = String(mark.attrs.id);
      const type = TYPES[mark.type.name as MarkName];
      const key = `${type}:${id}`;
      const text = (node.isText ? node.text! : node.textContent || (BLOCK_NAMES[node.type.name]?.(node) ?? '')).replace(/\u200b/g, '');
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
 * 변경을 적용하거나 취소한다. id를 생략하면 모두 처리하고, 바꿀 것이 없으면 false다.
 * 라이브러리의 같은 기능은 문서 끝에서 오류가 나고, id를 줘도 다른 속성 변경까지 처리해서 쓰지 않는다.
 */
export function resolveChanges(tr: Transform, mode: 'accept' | 'reject', id?: string): boolean {
  const { insertion, deletion, modification } = tr.doc.type.schema.marks;
  const [keep, drop] = mode === 'accept' ? [insertion, deletion] : [deletion, insertion];
  const find = (node: Node, type: MarkType) => node.marks.find((mark) => mark.type === type && (id === undefined || String(mark.attrs.id) === id));
  const steps = tr.steps.length;
  /** 지우면서 위치가 달라지므로, 시작할 때의 위치를 지금 위치로 바꿔 넘긴다. */
  const walk = (visit: (node: Node, at: number) => void) => {
    const done = tr.mapping.maps.length;
    tr.doc.descendants((node, pos) => {
      const { pos: at, deletedAfter } = tr.mapping.slice(done).mapResult(pos, 1);
      // 앞 문단과 합쳐지면 문단은 사라져도 그 안의 글자는 남으므로 계속 들어간다.
      if (!deletedAfter) visit(node, at);
    });
  };

  // 지운 다음에 맨 앞이 될 블록도 있으므로, 종류를 먼저 되돌려야 구조가 맞는다.
  walk((node, at) => {
    const mods = node.marks.filter((mark) => mark.type === modification && (id === undefined || String(mark.attrs.id) === id));
    if (!mods.length) return;
    const $at = tr.doc.resolve(at);
    // 곧 함께 지울 블록은 되돌릴 필요가 없다. 목록으로 바꾼 제목처럼 그 자리에서는 되돌릴 수 없는 것도 있다.
    for (let depth = $at.depth; depth > 0; depth--) if (find($at.node(depth), drop)) return;
    const first = originalMarkup(node, mods);
    const type = tr.doc.type.schema.nodes[first.type];
    const fits = !!type && $at.parent.canReplaceWith($at.index(), $at.index() + 1, type);
    const marks = node.marks.filter((mark) => !mods.includes(mark));
    if (mode === 'reject' && fits && type.isBlock && type.isLeaf === node.isLeaf && type.validContent(node.content)) tr.setNodeMarkup(at, type, first.attrs, marks);
    else for (const mod of mods) tr.removeNodeMark(at, mod);
  });

  // 블록부터 지워야, 문단을 나누고 그 사이에 넣은 이미지를 취소할 때 앞뒤 문단이 다시 맞닿는다.
  // 이어진 블록은 한 번에 지운다. 하나씩 지우면 남은 것만으로는 틀린 구조가 되어 엔진이 빈 문단을 채운다.
  const blocks: { from: number; to: number }[] = [];
  tr.doc.descendants((node, pos) => {
    if (node.isInline || !find(node, drop)) return true;
    const to = pos + node.nodeSize;
    if (blocks.at(-1)?.to === pos) blocks.at(-1)!.to = to;
    else blocks.push({ from: pos, to });
    return false;
  });
  for (const { from, to } of blocks.reverse()) tr.delete(from, to);
  walk((node, at) => {
    const mark = node.isInline && find(node, drop);
    if (mark) tr.delete(at, markEnd(tr.doc, at + node.nodeSize, mark));
  });
  walk((node, at) => {
    const mark = find(node, keep);
    if (!mark) return;
    if (!node.isInline) {
      tr.removeNodeMark(at, mark);
      return;
    }
    tr.removeMark(at, at + node.nodeSize, mark);
    // 폭 없는 글자는 문단의 경계를 표시하려고 넣은 것이다.
    for (let i = (node.text ?? '').length - 1; i >= 0; i--) if (node.text![i] === '\u200b') tr.delete(at + i, at + i + 1);
  });
  return tr.steps.length > steps;
}

/** 표시가 이어지는 끝. 문단 끝과 다음 문단의 처음에 같은 표시가 있으면 그 경계까지 바뀐 것이다. */
function markEnd(doc: Node, pos: number, mark: PMMark): number {
  const continues = (node: Node | null | undefined) => !!node?.isInline && mark.isInSet(node.marks);
  for (;;) {
    const $pos = doc.resolve(pos);
    if (continues($pos.nodeAfter)) {
      pos += $pos.nodeAfter!.nodeSize;
      continue;
    }
    if ($pos.nodeAfter || !$pos.parent.isTextblock) return pos;
    let depth = $pos.depth;
    while (depth > 0 && $pos.indexAfter(depth - 1) >= $pos.node(depth - 1).childCount) {
      if ($pos.node(--depth).type.spec.isolating) return pos; // 옆 칸과는 합치지 않는다
    }
    if (depth === 0) return pos;
    let next = $pos.after(depth);
    let node = doc.nodeAt(next);
    while (node && !node.isInline) {
      if (node.type.spec.isolating) return pos;
      node = node.firstChild;
      next++;
    }
    if (!continues(node)) return pos;
    pos = next;
  }
}

/** 모두 적용하거나 취소했을 때의 문서. 편집 중인 문서는 바뀌지 않는다. */
export function resolveDoc(doc: Node, mode: 'accept' | 'reject'): Node {
  const tr = new Transform(doc);
  resolveChanges(tr, mode);
  // 자동 합계는 기록하지 않으므로, 변경을 취소한 숫자에 맞춰 다시 계산한다.
  if (mode === 'reject') updateTotalsIn(tr, [{ from: 0, to: tr.doc.content.size }]);
  return tr.doc;
}

const WRAPPER = 'ins[data-id], del[data-id], [data-type="modification"]';
const TABLE_PARTS = 'tr, td, th';

/**
 * 행과 셀은 <ins>나 <del>로 감쌀 수 없다. 그대로 저장하면 브라우저가 표 밖으로 옮겨 기록이 사라지므로 속성으로 적는다.
 */
export function packTableChanges(root: ParentNode): void {
  for (const part of root.querySelectorAll(TABLE_PARTS)) {
    const wrappers: HTMLElement[] = [];
    for (let el = part.parentElement; el?.matches(WRAPPER); el = el.parentElement) wrappers.unshift(el);
    if (!wrappers.length) continue;
    part.setAttribute('data-changes', JSON.stringify(wrappers.map((el) => [el.tagName.toLowerCase(), { ...el.dataset }])));
    // 같은 표시가 이어지면 여러 행을 한 번에 감싸므로, 모두 꺼낸 다음 지운다.
    wrappers[0].before(part);
    if (!wrappers[0].querySelector(TABLE_PARTS)) wrappers[0].remove();
  }
}

export { isSuggestChangesEnabled, suggestChangesKey };
