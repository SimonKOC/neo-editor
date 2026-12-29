import type { Fragment, Node, ResolvedPos, Schema } from '@tiptap/pm/model';
import { TableMap } from '@tiptap/pm/tables';
import { Transform } from '@tiptap/pm/transform';

export const MIN = 32;
/** 겹쳐진 테두리는 양쪽으로 반씩 나가므로 표는 열 너비의 합보다 1px 넓다. */
export const BORDER = 1;

export function tableAt($pos: ResolvedPos): { node: Node; pos: number } | null {
  for (let depth = $pos.depth; depth > 0; depth--) {
    if ($pos.node(depth).type.name === 'table') return { node: $pos.node(depth), pos: $pos.before(depth) };
  }
  return null;
}

/** 열마다 정해진 너비. 정하지 않은 열은 0 */
export function columnWidths(table: Node): number[] {
  const map = TableMap.get(table);
  const widths = new Array<number>(map.width).fill(0);
  map.map.forEach((pos, i) => {
    const col = i % map.width;
    const cell = table.nodeAt(pos)!;
    widths[col] ||= cell.attrs.colwidth?.[col - map.colCount(pos)] ?? 0;
  });
  return widths;
}

export const equalWidths = (available: number, cols: number) =>
  new Array<number>(cols).fill(Math.max(MIN, Math.floor((available - BORDER) / cols)));

/** 너비가 없는 열에는 평균을 주고, 넘치면 비율대로 줄인다. 더 줄일 수 없는 열이 있으면 나머지 열이 그만큼 더 줄어든다. */
export function fitWidths(widths: number[], available: number): number[] {
  const known = widths.filter(Boolean);
  if (!known.length) return widths;
  const average = known.reduce((a, b) => a + b, 0) / known.length;
  const all = widths.map((w) => w || average);
  const narrow = new Set<number>();
  for (;;) {
    const total = all.reduce((sum, w, i) => sum + (narrow.has(i) ? 0 : w), 0);
    const scale = Math.min(1, (available - BORDER - narrow.size * MIN) / total);
    const more = all.flatMap((w, i) => (!narrow.has(i) && w * scale < MIN ? [i] : []));
    if (!more.length) return all.map((w, i) => (narrow.has(i) ? MIN : Math.floor(w * scale)));
    more.forEach((i) => narrow.add(i));
  }
}

/** from부터 to 앞까지의 열을 같은 너비로 바꾼다. 합은 그대로 둔다. */
export function shareWidths(widths: number[], from: number, to: number): number[] {
  const count = to - from;
  const total = Math.max(MIN * count, Math.round(widths.slice(from, to).reduce((a, b) => a + b, 0)));
  return widths.map((w, i) => (i < from || i >= to ? w : Math.floor(total / count) + (i - from < total % count ? 1 : 0)));
}

/** 바깥쪽 표의 열을 비율대로 늘리거나 줄여 available에 꽉 차게 한다. */
export function stretchTables(content: Fragment, available: number, schema: Schema): Fragment {
  const tr = new Transform(schema.topNodeType.create(null, content));
  tr.doc.forEach((node, pos) => {
    const widths = node.type.name === 'table' ? columnWidths(node) : [];
    const total = widths.reduce((a, b) => a + b, 0);
    if (!total || widths.includes(0)) return;
    setColumnWidths(tr, { node, pos }, fitWidths(widths.map((w) => (w * (available - BORDER)) / total), available));
  });
  return tr.doc.content;
}

export function setColumnWidths(tr: Transform, table: { node: Node; pos: number }, widths: number[]): void {
  const map = TableMap.get(table.node);
  for (const pos of new Set(map.map)) {
    const cell = table.node.nodeAt(pos)!;
    const col = map.colCount(pos);
    const colwidth = widths.slice(col, col + cell.attrs.colspan);
    if (String(colwidth) !== String(cell.attrs.colwidth)) tr.setNodeMarkup(table.pos + 1 + pos, null, { ...cell.attrs, colwidth });
  }
}
