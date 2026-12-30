import type { Node } from '@tiptap/pm/model';
import type { EditorState, Transaction } from '@tiptap/pm/state';
import { cellAround, CellSelection, TableMap } from '@tiptap/pm/tables';
import { MIN_ROW_HEIGHT } from './row-height';
import { MIN } from './table-width';

/** 한 번에 나눌 수 있는 칸 수 */
export const MAX_SPLIT = 20;

interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** total을 count개로 고르게 나눈다. 나머지는 앞에서부터 하나씩 더한다. */
const share = (total: number, count: number) => Array.from({ length: count }, (_, i) => Math.floor(total / count) + (i < total % count ? 1 : 0));
/** 앞에서부터 더한 값. [2, 1] -> [0, 2, 3] */
const sums = (sizes: number[]) => sizes.reduce((out, size) => [...out, out.at(-1)! + size], [0]);

/** 나눌 셀. 셀을 선택하지 않았으면 커서가 있는 셀 */
function targets(state: EditorState): { table: Node; tablePos: number; rects: Rect[] } | null {
  const { selection } = state;
  const $cell = selection instanceof CellSelection ? selection.$anchorCell : cellAround(selection.$from);
  if (!$cell) return null;
  const table = $cell.node(-1);
  const map = TableMap.get(table);
  const cells: number[] = [];
  if (selection instanceof CellSelection) selection.forEachCell((_, pos) => cells.push(pos - $cell.start(-1)));
  else cells.push($cell.pos - $cell.start(-1));
  return { table, tablePos: $cell.before(-1), rects: cells.map((pos) => map.findCell(pos)) };
}

/** 창에 처음 보여줄 칸 수. 병합된 셀이면 병합하기 전으로 되돌리는 값이다. */
export function splitSize(state: EditorState): { rows: number; columns: number } | null {
  const found = targets(state);
  if (!found) return null;
  const [{ left, top, right, bottom }] = found.rects;
  const merged = found.rects.length === 1 && (right - left > 1 || bottom - top > 1);
  return merged ? { rows: bottom - top, columns: right - left } : { rows: 1, columns: 2 };
}

/** 선택한 셀마다 rows행 columns열로 나눈다. 내용은 첫 칸에 남는다. */
export function splitCells(state: EditorState, tr: Transaction, rows: number, columns: number): boolean {
  const valid = (count: number) => Number.isInteger(count) && count >= 1 && count <= MAX_SPLIT;
  const found = targets(state);
  if (!found || !valid(rows) || !valid(columns)) return false;
  const { tablePos } = found;
  // 병합된 큰 셀부터 나눠야 칸의 경계가 덜 어긋난다.
  let rects = [...found.rects].sort((a, b) => (b.right - b.left) * (b.bottom - b.top) - (a.right - a.left) * (a.bottom - a.top));
  for (let i = 0; i < rects.length; i++) {
    const { x, y } = splitOne(tr, tablePos, rects[i], rows, columns);
    rects = rects.map((rect) => ({ left: x[rect.left], right: x[rect.right], top: y[rect.top], bottom: y[rect.bottom] }));
  }
  if (state.selection instanceof CellSelection) {
    // 나눈 칸을 모두 선택해 두어 이어서 꾸밀 수 있게 한다.
    const map = TableMap.get(tr.doc.nodeAt(tablePos)!);
    const at = (row: number, column: number) => tablePos + 1 + map.map[row * map.width + column];
    const first = at(Math.min(...rects.map((r) => r.top)), Math.min(...rects.map((r) => r.left)));
    const last = at(Math.max(...rects.map((r) => r.bottom)) - 1, Math.max(...rects.map((r) => r.right)) - 1);
    tr.setSelection(CellSelection.create(tr.doc, first, last));
  }
  return true;
}

/** 칸이 모자라면 표에 줄을 더하고, 그 줄을 지나는 다른 셀은 병합된 것으로 늘린다. 원래 줄 번호가 옮겨간 자리를 돌려준다. */
function splitOne(tr: Transaction, tablePos: number, rect: Rect, rows: number, columns: number): { x: number[]; y: number[] } {
  const table = tr.doc.nodeAt(tablePos)!;
  const map = TableMap.get(table);
  const start = tablePos + 1;
  const axis = (from: number, to: number, size: number, count: number) => {
    const span = to - from;
    const extra = share(Math.max(count, span), span);
    /** 원래 줄 하나가 몇 줄이 되는지 */
    const times = Array.from({ length: size }, (_, i) => (i >= from && i < to ? extra[i - from] : 1));
    return { times, moved: sums(times), cuts: sums(share(Math.max(count, span), count)).map((cut) => cut + from) };
  };
  const x = axis(rect.left, rect.right, map.width, columns);
  const y = axis(rect.top, rect.bottom, map.height, rows);
  const widths = (cell: Node, left: number): number[] | null =>
    (cell.attrs.colwidth as number[] | null)?.flatMap((width, i) => {
      const times = x.times[left + i];
      return times === 1 ? [width] : share(width, times).map((part) => (width ? Math.max(MIN, part) : 0));
    }) ?? null;

  const target = table.nodeAt(map.map[rect.top * map.width + rect.left])!;
  const targetWidths = widths(target, rect.left);
  const pieces = y.cuts.slice(0, -1).flatMap((top, r) =>
    x.cuts.slice(0, -1).map((left, c) => {
      const attrs = {
        ...target.attrs,
        colspan: x.cuts[c + 1] - left,
        rowspan: y.cuts[r + 1] - top,
        colwidth: targetWidths?.slice(left - rect.left, x.cuts[c + 1] - rect.left) ?? null,
      };
      return { top, attrs, node: target.type.createAndFill({ ...attrs, total: null })! };
    }),
  );
  const at = (row: number) => pieces.filter((piece) => piece.top === row);

  // 뒤에서부터 바꾸면 앞쪽 위치가 달라지지 않는다. 같은 자리에서는 뒤 셀의 속성을 먼저 바꾸고 새 셀을 넣는다.
  const markup: { pos: number; run: () => void }[] = [];
  const inserts: { pos: number; run: () => void }[] = [];
  const insert = (pos: number, nodes: Node[]) => nodes.length && inserts.push({ pos, run: () => tr.insert(pos, nodes) });
  let rowPos = start;
  table.forEach((row, _offset, r) => {
    const pos = rowPos;
    rowPos += row.nodeSize;
    const times = y.times[r];
    const top = y.moved[r];
    const height = row.attrs.height && times > 1 ? Math.max(MIN_ROW_HEIGHT, Math.round(row.attrs.height / times)) : row.attrs.height;
    if (height !== row.attrs.height) markup.push({ pos, run: () => tr.setNodeMarkup(pos, null, { ...row.attrs, height }) });
    insert(rowPos, Array.from({ length: times - 1 }, (_, i) => row.type.create({ ...row.attrs, height }, at(top + i + 1).map((piece) => piece.node))));

    let gap = pos + 1; // 이 행에서 나눌 셀의 왼쪽 셀들이 끝나는 자리
    row.forEach((cell, offset) => {
      const cellPos = pos + 1 + offset;
      const place = map.findCell(cellPos - start);
      if (place.left < rect.left) gap = cellPos + cell.nodeSize;
      const [first, ...rest] = cell === target && place.left === rect.left && place.top === rect.top ? at(top) : [];
      const attrs = first?.attrs ?? {
        ...cell.attrs,
        colspan: x.moved[place.right] - x.moved[place.left],
        rowspan: y.moved[place.bottom] - y.moved[place.top],
        colwidth: widths(cell, place.left),
      };
      if (first || attrs.colspan !== cell.attrs.colspan || attrs.rowspan !== cell.attrs.rowspan) markup.push({ pos: cellPos, run: () => tr.setNodeMarkup(cellPos, null, attrs) });
      insert(cellPos + cell.nodeSize, rest.map((piece) => piece.node));
    });
    // 여러 행을 병합한 셀이었으면 아래 행에도 칸이 생긴다.
    if (r > rect.top && r < rect.bottom) insert(gap, at(top).map((piece) => piece.node));
  });
  for (const { run } of [...markup, ...inserts].sort((a, b) => b.pos - a.pos)) run();
  return { x: x.moved, y: y.moved };
}
