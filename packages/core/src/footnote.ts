import { Node as TiptapNode } from '@tiptap/core';
import type { Node } from '@tiptap/pm/model';
import { NodeSelection, Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export interface Footnote {
  /** 글에 나오는 순서대로 1부터 */
  number: number;
  text: string;
  /** 문서 안의 위치 */
  pos: number;
}

const MAX_TEXT = 5000;
const REF = 'sup[data-footnote]';
const LIST = 'section[data-footnotes]';
const label = (number: number) => `${number})`;
const clean = (text: unknown) => String(text ?? '').replace(/\r\n?/g, '\n').trim().slice(0, MAX_TEXT);
// XSS 필터는 속성에 '-->' 같은 글자가 있으면 속성을 지우므로 꺾쇠를 바꿔 적는다.
const encode = (text: string) => text.replace(/[<>]/g, (ch) => (ch === '<' ? '\\u003c' : '\\u003e'));
const decode = (text: string) => text.replace(/\\u003([ce])/g, (_all, ch) => (ch === 'c' ? '<' : '>'));

const isDeleted = (node: Node) => node.marks.some((mark) => mark.type.name === 'deletion');

/** 추적 중에 지운 각주는 뺀다. */
export function listFootnotes(doc: Node): Footnote[] {
  const found: Footnote[] = [];
  doc.descendants((node, pos) => {
    if (isDeleted(node)) return false;
    if (node.type.name === 'footnote') found.push({ number: found.length + 1, text: clean(node.attrs.text), pos });
    return true;
  });
  return found;
}

export const selectedFootnote = ({ selection }: EditorState): Footnote | null =>
  selection instanceof NodeSelection && selection.node.type.name === 'footnote'
    ? listFootnotes(selection.$from.doc).find(({ pos }) => pos === selection.from) ?? null
    : null;

/** 선택한 글자 뒤에 각주를 넣는다. 넣을 수 없는 곳이면 null */
export function addFootnote(state: EditorState, text: string): Transaction | null {
  const { $to } = state.selection;
  const type = state.schema.nodes.footnote;
  if (!clean(text) || !$to.parent.inlineContent || !$to.parent.canReplaceWith($to.index(), $to.index(), type)) return null;
  const tr = state.tr.insert($to.pos, type.create({ text: clean(text) }));
  return tr.setSelection(TextSelection.create(tr.doc, $to.pos + 1));
}

/** 선택한 각주의 내용을 바꾼다. 내용이 없으면 각주를 지운다. */
export function changeFootnote(state: EditorState, text: string): Transaction | null {
  const note = selectedFootnote(state);
  if (!note) return null;
  const next = clean(text);
  if (!next) return state.tr.delete(note.pos, note.pos + 1);
  const node = state.selection.$from.nodeAfter!;
  const tr = next === note.text ? state.tr : state.tr.replaceWith(note.pos, note.pos + 1, node.type.create({ text: next }, null, node.marks));
  return tr.setSelection(TextSelection.create(tr.doc, tr.mapping.map(note.pos + 1)));
}

/** 줄바꿈이 있는 글 */
function drawLines(document: Document, text: string): (HTMLElement | Text)[] {
  return text.split('\n').flatMap((line, i) => [...(i ? [document.createElement('br')] : []), document.createTextNode(line)]);
}

/** 한 페이지에 글이 여럿 있어도 겹치지 않도록 각주의 글자로 이름을 만든다. */
function noteId(text: string, used: Set<string>): string {
  let hash = 5381;
  for (const char of text) hash = ((hash * 33) ^ char.codePointAt(0)!) >>> 0;
  let id = hash.toString(36);
  for (let n = 2; used.has(id); n++) id = `${hash.toString(36)}-${n}`;
  used.add(id);
  return id;
}

/** 저장하거나 복사할 HTML의 각주에 번호를 적고, 내용을 맨 아래에 모은다. */
export function fillFootnotes(root: Element | DocumentFragment): void {
  const refs = [...root.querySelectorAll(REF)].filter((el) => !el.closest('del[data-id], [data-changes*=\'["del"\']'));
  if (!refs.length) return;
  const document = root.ownerDocument!;
  const used = new Set<string>();
  const link = (from: string, to: string, number: number) => {
    const a = document.createElement('a');
    a.id = from;
    a.setAttribute('href', `#${to}`);
    a.textContent = label(number);
    return a;
  };
  const section = document.createElement('section');
  section.setAttribute('data-footnotes', '');
  section.setAttribute('style', 'margin-top: 24px; padding-top: 8px; border-top: 1px solid #bfbfbf');
  refs.forEach((ref, i) => {
    const text = decode(ref.getAttribute('data-footnote')!);
    const id = noteId(text, used);
    ref.replaceChildren(link(`oe-fnref-${id}`, `oe-fn-${id}`, i + 1));
    const p = document.createElement('p');
    p.setAttribute('style', 'font-size: 13px');
    p.append(link(`oe-fn-${id}`, `oe-fnref-${id}`, i + 1), ' ', ...drawLines(document, text));
    section.append(p);
  });
  root.append(section);
}

/** 아래에 모은 내용은 저장할 때마다 다시 만들므로 읽을 때는 뺀다. */
export function dropFootnoteList(root: ParentNode): void {
  root.querySelectorAll(LIST).forEach((el) => el.remove());
}

const key = new PluginKey<DecorationSet>('footnotes');

/** 글자 사이에 놓이는 각주. 내용은 속성에 있고, 번호와 아래쪽 목록은 그릴 때와 저장할 때 만든다. */
export const FootnoteNode = TiptapNode.create({
  name: 'footnote',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => ({ text: { default: '', rendered: false, parseHTML: (el) => clean(decode(el.getAttribute('data-footnote') ?? '')) } }),
  // 위 첨자 서식보다 먼저 확인한다.
  parseHTML: () => [{ tag: REF, priority: 1100, getAttrs: (el) => (clean(el.getAttribute('data-footnote')) ? null : false) }],
  renderHTML: ({ node }) => ['sup', { 'data-footnote': encode(clean(node.attrs.text)) }],
  renderText: () => '',
  addProseMirrorPlugins() {
    const draw = (doc: Node) => {
      const notes = listFootnotes(doc);
      if (!notes.length) return DecorationSet.empty;
      const list = Decoration.widget(
        doc.content.size,
        (view) => {
          const section = document.createElement('section');
          section.className = 'oe-footnotes';
          section.contentEditable = 'false';
          notes.forEach(({ number, text }, i) => {
            const p = document.createElement('p');
            const mark = document.createElement('b');
            mark.textContent = label(number);
            p.append(mark, ' ', ...drawLines(document, text));
            // 누르면 본문의 각주를 선택한다. 그동안 글이 바뀌었을 수 있으므로 위치는 다시 찾는다.
            p.onclick = () => {
              const note = listFootnotes(view.state.doc)[i];
              if (!note || !view.editable) return;
              view.focus();
              view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, note.pos)).scrollIntoView());
            };
            section.append(p);
          });
          section.onmousedown = (event) => event.preventDefault();
          return section;
        },
        { side: 1, key: JSON.stringify(notes.map(({ text }) => text)), ignoreSelection: true, stopEvent: () => true },
      );
      return DecorationSet.create(doc, [...notes.map(({ number, text, pos }) => Decoration.node(pos, pos + 1, { 'data-number': label(number), title: text })), list]);
    };
    return [
      new Plugin({
        key,
        state: { init: (_, { doc }) => draw(doc), apply: (tr, old) => (tr.docChanged ? draw(tr.doc) : old) },
        props: { decorations: (state) => key.getState(state) },
      }),
    ];
  },
});
