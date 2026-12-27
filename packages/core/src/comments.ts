import { Mark } from '@tiptap/core';
import type { Mark as PMMark, Node } from '@tiptap/pm/model';
import { Plugin, type EditorState, type Transaction } from '@tiptap/pm/state';

export interface CommentItem {
  author: string;
  at: Date;
  text: string;
}
export interface CommentThread {
  id: string;
  resolved: boolean;
  /** 첫 댓글과 답글. 오래된 것부터 */
  items: CommentItem[];
  /** 댓글을 단 글자 */
  quote: string;
  /** 문서 안의 시작 위치 */
  pos: number;
}
/** 문서에 저장되는 모양 */
interface Stored {
  id: string;
  resolved: boolean;
  items: { author: string; at: number; text: string }[];
}

const MAX_TEXT = 5000;
const clip = (value: unknown, length: number) => String(value ?? '').slice(0, length);

/** 저장된 글이나 공동 편집에서 온 값을 확인한다. 쓸 수 없으면 null */
function read(value: unknown): Stored | null {
  const { id, resolved, items } = (value ?? {}) as Partial<Stored>;
  if (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id) || !Array.isArray(items) || !items.length) return null;
  return {
    id,
    resolved: resolved === true,
    items: items.slice(0, 500).map((item) => ({ author: clip(item?.author, 80), at: Number(item?.at) || 0, text: clip(item?.text, MAX_TEXT) })),
  };
}

function parse(json: string | null): Stored | null {
  try {
    return read(JSON.parse(json ?? ''));
  } catch {
    return null;
  }
}

const threadOf = (mark: PMMark) => (mark.type.name === 'comment' ? read(mark.attrs.thread) : null);

/**
 * 댓글은 글자에 붙는 표시이고, 내용도 그 안에 저장한다. 따로 저장소를 두지 않아도 HTML만으로 다시 열 수 있다.
 * 여러 댓글이 같은 글자에 겹칠 수 있다.
 */
export const Comment = Mark.create({
  name: 'comment',
  inclusive: false,
  excludes: '',
  addAttributes: () => ({ thread: { default: null, rendered: false, parseHTML: (el) => parse(el.getAttribute('data-comment')) } }),
  parseHTML: () => [{ tag: 'span[data-comment]', priority: 60, consuming: false, getAttrs: (el) => (parse(el.getAttribute('data-comment')) ? null : false) }],
  renderHTML({ mark }) {
    const thread = threadOf(mark);
    if (!thread) return ['span', 0];
    // XSS 필터는 속성에 '-->' 같은 글자가 있으면 속성을 지우므로 꺾쇠를 바꿔 적는다.
    const json = JSON.stringify(thread).replace(/[<>]/g, (ch) => (ch === '<' ? '\\u003c' : '\\u003e'));
    return ['span', { 'data-comment': json, ...(thread.resolved ? { 'data-resolved': '' } : {}) }, 0];
  },
  addProseMirrorPlugins() {
    const own = new Set<string>();
    const remember = (view: { state: EditorState }) => {
      const { selection } = view.state;
      selection.content().content.descendants((node) => void node.marks.forEach((mark) => own.add(threadOf(mark)?.id ?? '')));
      return false;
    };
    return [
      new Plugin({
        props: {
          handleDOMEvents: { copy: remember, cut: remember, dragstart: remember },
          // 글을 잘라 옮길 때는 댓글도 따라간다. 복사한 글에 같은 댓글이 또 달리거나, 다른 문서의 댓글이 섞여 들어오지는 않게 한다.
          transformPastedHTML: (html, view) => {
            if (!html.includes('data-comment')) return html;
            const kept = new Set<string>();
            each(view.state.doc, ({ id }, _mark, node) => {
              if (!node.marks.some((mark) => mark.type.name === 'deletion')) kept.add(id); // 추적 중에는 잘라낸 글이 지운 표시로 남아 있다
            });
            const { body } = new DOMParser().parseFromString(html, 'text/html');
            for (const el of body.querySelectorAll('[data-comment]')) {
              const id = parse(el.getAttribute('data-comment'))?.id ?? '-';
              if (!own.has(id) || kept.has(id)) el.removeAttribute('data-comment');
            }
            return body.innerHTML;
          },
        },
      }),
    ];
  },
});

function each(doc: Node, visit: (thread: Stored, mark: PMMark, node: Node, pos: number) => void): void {
  doc.descendants((node, pos) => {
    for (const mark of node.marks) {
      const thread = threadOf(mark);
      if (thread) visit(thread, mark, node, pos);
    }
  });
}

export function listComments(doc: Node): CommentThread[] {
  const threads = new Map<string, CommentThread>();
  each(doc, ({ id, resolved, items }, _mark, node, pos) => {
    const quote = (node.text ?? String(node.attrs.name ?? '')).replace(/​/g, '');
    const found = threads.get(id);
    if (found) found.quote += quote;
    else threads.set(id, { id, resolved, quote, pos, items: items.map(({ at, ...item }) => ({ ...item, at: new Date(at) })) });
  });
  return [...threads.values()];
}

/** 커서가 놓인 글자의 댓글 */
export function commentsAt(state: EditorState): string[] {
  const { $from, empty } = state.selection;
  if (!empty || !$from.parent.inlineContent) return [];
  const marks = [...($from.nodeBefore?.marks ?? []), ...($from.nodeAfter?.marks ?? [])];
  return [...new Set(marks.flatMap((mark) => threadOf(mark)?.id ?? []))];
}

/** 선택한 글자에 댓글을 단다. 달 수 없는 곳이면 null */
export function addComment(state: EditorState, author: string, text: string): { tr: Transaction; id: string } | null {
  const content = text.trim();
  if (state.selection.empty || !content) return null;
  const id = Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => byte.toString(16).padStart(2, '0')).join('');
  const mark = state.schema.marks.comment.create({ thread: read({ id, items: [{ author, at: Date.now(), text: content }] }) });
  const { tr } = state;
  for (const { $from, $to } of state.selection.ranges) tr.addMark($from.pos, $to.pos, mark);
  return tr.docChanged ? { tr, id } : null;
}

/** 댓글의 내용을 바꾼다. change가 null을 돌려주면 댓글을 지운다. */
export function changeComment(state: EditorState, id: string, change: (thread: Stored) => Stored | null): Transaction | null {
  const { tr } = state;
  each(state.doc, (thread, mark, node, pos) => {
    if (thread.id !== id) return;
    const next = change(thread);
    tr.removeMark(pos, pos + node.nodeSize, mark);
    if (next) tr.addMark(pos, pos + node.nodeSize, mark.type.create({ thread: read(next) }));
  });
  return tr.docChanged ? tr : null;
}
