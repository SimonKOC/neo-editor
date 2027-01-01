import type { EditorCore } from '@neo-editor/core';

/** Word, 한글과 같은 pt */
export const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 54, 60, 72, 96];

/** 저장된 글자 크기를 pt로 바꾼다. 정수로 반올림해 저장한 px(10pt -> 13px)는 원래 pt로 본다. */
export function toPt(value: unknown): number | null {
  const match = /^([\d.]+)(px|pt)$/.exec(typeof value === 'string' ? value : '');
  if (!match || !Number(match[1])) return null;
  const size = Number(match[1]);
  if (match[2] === 'pt') return size;
  return SIZES.find((pt) => Math.round((pt * 4) / 3) === size) ?? Math.round(size * 7.5) / 10;
}

/** 목록에서 한 단계 큰, 또는 작은 크기. 더 없으면 null */
const nextSize = (size: number, step: 1 | -1) => (step > 0 ? SIZES.find((pt) => pt > size) : SIZES.filter((pt) => pt < size).pop()) ?? null;

/** pos 바로 앞의 글자가 화면에 보이는 크기(pt) */
function shownSize({ view }: EditorCore['engine'], pos: number): number | null {
  const { node, offset } = view.domAtPos(pos, -1);
  const at = node.nodeType === 1 ? (node.childNodes[offset - 1] ?? node) : node;
  const el = at.nodeType === 1 ? (at as Element) : at.parentElement;
  if (!el) return null;
  // 첨자는 정한 크기보다 작게 보인다. 보이는 크기로 정하면 한 번 더 작아지므로 바깥 글자의 크기를 쓴다.
  return toPt(getComputedStyle(el.closest('sup, sub')?.parentElement ?? el).fontSize);
}

/** 선택한 글자를 저마다 지금 크기에서 한 단계 키우거나 줄인다. 선택한 것이 없으면 이어서 쓸 글자의 크기를 바꾼다. */
export function stepFontSize({ engine }: EditorCore, step: 1 | -1): void {
  const { selection, doc, schema } = engine.state;
  if (!engine.isEditable) return;
  if (selection.empty) {
    const now = toPt(engine.getAttributes('textStyle').fontSize) ?? shownSize(engine, selection.from);
    const size = now && nextSize(now, step);
    const chain = engine.chain().focus();
    (size ? chain.setFontSize(`${size}pt`) : chain).run();
    return;
  }
  const { textStyle } = schema.marks;
  const changes: { from: number; to: number; attrs: Record<string, unknown> }[] = [];
  for (const { $from, $to } of selection.ranges) {
    doc.nodesBetween($from.pos, $to.pos, (node, pos, parent) => {
      if (!node.isText || !parent?.type.allowsMarkType(textStyle)) return;
      const attrs = node.marks.find((mark) => mark.type === textStyle)?.attrs;
      const now = toPt(attrs?.fontSize) ?? shownSize(engine, pos + 1);
      const size = now && nextSize(now, step);
      if (size) changes.push({ from: Math.max(pos, $from.pos), to: Math.min(pos + node.nodeSize, $to.pos), attrs: { ...attrs, fontSize: `${size}pt` } });
    });
  }
  engine
    .chain()
    .focus()
    .command(({ tr }) => {
      for (const { from, to, attrs } of changes) tr.addMark(from, to, textStyle.create(attrs));
      return true;
    })
    .run();
}

/** Word와 같은 Ctrl+Shift+>, Ctrl+Shift+< */
export function createFontSizeKeys(core: EditorCore): () => void {
  const { dom } = core.engine.view;
  const onKeyDown = (event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || !event.shiftKey || event.altKey || event.isComposing) return;
    const step = ['>', '.'].includes(event.key) ? 1 : ['<', ','].includes(event.key) ? -1 : null;
    if (!step || !core.engine.isEditable) return;
    event.preventDefault();
    stepFontSize(core, step);
  };
  dom.addEventListener('keydown', onKeyDown);
  return () => dom.removeEventListener('keydown', onKeyDown);
}
