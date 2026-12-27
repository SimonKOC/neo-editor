import type { Attrs, Mark, MarkType, NodeType } from '@tiptap/pm/model';
import { TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';

export interface CopiedFormat {
  marks: readonly Mark[];
  block: { type: NodeType; attrs: Attrs } | null;
}

/** 링크, 댓글, 변경 기록은 서식이 아니므로 옮기지 않는다. */
const isFormat = (type: MarkType) => !['link', 'comment', 'insertion', 'deletion', 'modification'].includes(type.name);
const isPlainBlock = (type: NodeType) => type.name === 'paragraph' || type.name === 'heading';

/** 선택한 곳의 첫 글자와 그 문단의 서식을 읽는다. */
export function copyFormat(state: EditorState): CopiedFormat {
  const { $from, $to, empty } = state.selection;
  let marks: readonly Mark[] | null = null;
  if (empty) marks = state.storedMarks ?? $from.marks();
  else {
    state.doc.nodesBetween($from.pos, $to.pos, (node) => {
      if (node.isText) marks ??= node.marks;
      return marks === null;
    });
  }
  let block: CopiedFormat['block'] = null;
  state.doc.nodesBetween($from.pos, Math.max($from.pos, $to.pos), (node) => {
    if (!block && isPlainBlock(node.type)) block = { type: node.type, attrs: node.attrs };
    return !block;
  });
  return { marks: (marks ?? []).filter((mark) => isFormat(mark.type)), block };
}

/** 글자 서식을 입힌다. 문단 전체를 선택했으면 제목, 정렬, 줄간격 같은 문단 서식도 입힌다. */
export function applyFormat(state: EditorState, format: CopiedFormat): Transaction | null {
  const { tr, doc, selection } = state;
  let ranges = selection.ranges.map(({ $from, $to }) => [$from.pos, $to.pos]);
  if (selection.empty) {
    const word = selection instanceof TextSelection ? wordAt(state) : null;
    if (!word) return null;
    ranges = [word];
  }
  for (const [from, to] of ranges) {
    for (const type of Object.values(state.schema.marks)) if (isFormat(type)) tr.removeMark(from, to, type);
    for (const mark of format.marks) tr.addMark(from, to, mark);
    if (!format.block || selection.empty) continue;
    const { type, attrs } = format.block;
    doc.nodesBetween(from, to, (node, pos) => {
      if (!isPlainBlock(node.type)) return;
      const whole = node.content.size > 0 && from <= pos + 1 && to >= pos + 1 + node.content.size;
      const $pos = doc.resolve(pos);
      if (!whole || !$pos.parent.canReplaceWith($pos.index(), $pos.index() + 1, type)) return;
      const next = type.name === 'paragraph' ? { ...attrs, caption: node.attrs.caption ?? null } : attrs;
      if (!node.hasMarkup(type, next, node.marks)) tr.setNodeMarkup(pos, type, next, node.marks);
    });
  }
  return tr;
}

function wordAt(state: EditorState): [number, number] | null {
  const { $from } = state.selection;
  const text = $from.parent.textBetween(0, $from.parent.content.size, undefined, ' ');
  const at = $from.parentOffset;
  const start = at - /\S*$/.exec(text.slice(0, at))![0].length;
  const end = at + /^\S*/.exec(text.slice(at))![0].length;
  return start < end ? [$from.start() + start, $from.start() + end] : null;
}
