import type { Node, ResolvedPos } from '@tiptap/pm/model';
import type { Transaction } from '@tiptap/pm/state';
import { TableMap } from '@tiptap/pm/tables';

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

/** 너비가 없는 열에는 평균을 주고, 넘치면 비율대로 줄인다. */
export function fitWidths(widths: number[], available: number): number[] {
  const known = widths.filter(Boolean);
  if (!known.length) return widths;
  const average = known.reduce((a, b) => a + b, 0) / known.length;
  const all = widths.map((w) => w || average);
  const scale = Math.min(1, (available - BORDER) / all.reduce((a, b) => a + b, 0));
  return all.map((w) => Math.max(MIN, Math.floor(w * scale)));
}

export function setColumnWidths(tr: Transaction, table: { node: Node; pos: number }, widths: number[]): void {
  const map = TableMap.get(table.node);
  for (const pos of new Set(map.map)) {
    const cell = table.node.nodeAt(pos)!;
    const col = map.colCount(pos);
    const colwidth = widths.slice(col, col + cell.attrs.colspan);
    if (String(colwidth) !== String(cell.attrs.colwidth)) tr.setNodeMarkup(table.pos + 1 + pos, null, { ...cell.attrs, colwidth });
  }
}
