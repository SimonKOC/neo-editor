import type { Node } from '@tiptap/pm/model';
import { NodeSelection, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { CellSelection, isInTable, selectedRect, TableMap } from '@tiptap/pm/tables';
import { cellText, isTotalLabel, readAuto, toNumber } from './table-total';

export type MoveDirection = 'up' | 'down' | 'left' | 'right';
export type SortDirection = 'asc' | 'desc';
type Axis = 'row' | 'column';

/**
 * 셀마다 차지한 자리. map.findCell()은 셀 하나를 찾을 때마다 표를 처음부터 훑으므로, 큰 표에서는 한 번에 모두 구한다.
 * 툴바가 글자를 칠 때마다 부른다.
 */
function cellRects({ map, width, height }: TableMap): Map<number, { left: number; top: number; right: number; bottom: number }> {
  const rects = new Map<number, { left: number; top: number; right: number; bottom: number }>();
  for (let index = 0; index < map.length; index++) {
    const pos = map[index];
    if (rects.has(pos)) continue;
    const left = index % width;
    const top = Math.floor(index / width);
    let right = left + 1;
    let bottom = top + 1;
    while (right < width && map[index + right - left] === pos) right++;
    while (bottom < height && map[index + (bottom - top) * width] === pos) bottom++;
    rects.set(pos, { left, top, right, bottom });
  }
  return rects;
}

/** 병합된 셀까지 포함해 셀이 차지한 줄 */
const spans = (map: TableMap, axis: Axis) =>
  [...cellRects(map).values()].map(({ left, top, right, bottom }) => (axis === 'row' ? [top, bottom] : [left, right]));

/** 줄을 옮긴 뒤의 순서(새 자리마다 원래 줄 번호). 옮길 수 없으면 null */
function movedOrder(state: EditorState, direction: MoveDirection): { axis: Axis; order: number[] } | null {
  if (!isInTable(state)) return null;
  const rect = selectedRect(state);
  const axis = direction === 'up' || direction === 'down' ? 'row' : 'column';
  const back = direction === 'up' || direction === 'left';
  const size = axis === 'row' ? rect.map.height : rect.map.width;
  let [from, to] = axis === 'row' ? [rect.top, rect.bottom] : [rect.left, rect.right];
  let edge = back ? from - 1 : to + 1; // 자리를 바꿀 옆 줄의 바깥쪽 끝
  const cells = spans(rect.map, axis);
  // 병합된 셀이 잘리지 않을 때까지 옮길 줄이나 옆 줄을 넓힌다. 양쪽을 모두 덮는 셀은 그대로 두면 된다.
  for (let changed = true; changed; ) {
    if (edge < 0 || edge > size) return null;
    changed = false;
    for (const [start, end] of cells) {
      const [low, high] = [Math.min(from, edge), Math.max(to, edge)];
      const inside = (a: number, b: number) => start >= a && end <= b;
      if (end <= low || start >= high || (start <= low && end >= high)) continue;
      if (inside(from, to) || (back ? inside(edge, from) : inside(to, edge))) continue;
      if (start < to && end > from) {
        [from, to] = [Math.min(from, start), Math.max(to, end)];
        edge = back ? from - 1 : to + 1;
      } else edge = back ? Math.min(edge, start) : Math.max(edge, end);
      changed = true;
      break;
    }
  }
  const lines = Array.from({ length: size }, (_, i) => i);
  const [low, middle, high] = back ? [edge, from, to] : [from, to, edge];
  return { axis, order: [...lines.slice(0, low), ...lines.slice(middle, high), ...lines.slice(low, middle), ...lines.slice(high)] };
}

/** 표의 줄 순서를 바꾼다. 글과 배경, 크기는 함께 옮기고, 병합이 없으면 테두리는 제자리에 둔다. */
function reorder(state: EditorState, tr: Transaction, axis: Axis, order: number[], follow: boolean): void {
  const rect = selectedRect(state);
  const { table, tableStart, map } = rect;
  const moved = new Array<number>(order.length);
  order.forEach((from, to) => (moved[from] = to));
  const cells = [...cellRects(map)].map(([pos, old]) => {
    const node = table.nodeAt(pos)!;
    const [start, end] = axis === 'row' ? [old.top, old.bottom] : [old.left, old.right];
    const lines = moved.slice(start, end);
    const first = Math.min(...lines);
    const attrs = { ...node.attrs };
    if (axis === 'column' && attrs.colwidth) {
      attrs.colwidth = lines.map((line, i) => ({ line, width: attrs.colwidth[i] })).sort((a, b) => a.line - b.line).map(({ width }) => width);
    }
    return { pos, node, attrs, old, top: axis === 'row' ? first : old.top, left: axis === 'column' ? first : old.left };
  });
  const changed = cells.filter((cell) => cell.top !== cell.old.top || cell.left !== cell.old.left);
  if (changed.every(({ node }) => node.attrs.colspan === 1 && node.attrs.rowspan === 1)) {
    // 바깥선이 굵은 표에서 굵은 선이 가운데로 따라가지 않게 한다.
    for (const cell of changed) cell.attrs.borders = table.nodeAt(map.map[cell.top * map.width + cell.left])!.attrs.borders;
  }
  const rows = Array.from({ length: map.height }, (_, i) => {
    const row = table.child(axis === 'row' ? order[i] : i);
    const content = cells.filter((cell) => cell.top === i).sort((a, b) => a.left - b.left);
    return row.type.create(row.attrs, content.map(({ node, attrs }) => node.type.create(attrs, node.content, node.marks)), row.marks);
  });
  // 바뀐 행만 바꾼다.
  let first = 0;
  while (first < rows.length && rows[first].eq(table.child(first))) first++;
  if (first === rows.length) return;
  let last = rows.length;
  while (rows[last - 1].eq(table.child(last - 1))) last--;
  const at = (index: number) => tableStart + table.children.slice(0, index).reduce((sum, row) => sum + row.nodeSize, 0);
  tr.replaceWith(at(first), at(last), rows.slice(first, last));

  const { selection } = state;
  const next = TableMap.get(tr.doc.nodeAt(tableStart - 1)!);
  /** 원래 셀이 옮겨간 위치. follow가 아니면 셀을 따라가지 않고 원래 자리의 위치 */
  const place = (pos: number) => {
    const cell = cells.find((item) => item.pos === pos)!;
    return tableStart + (follow ? next.map[cell.top * next.width + cell.left] : next.map[cell.old.top * next.width + cell.old.left]);
  };
  if (selection instanceof CellSelection) {
    tr.setSelection(CellSelection.create(tr.doc, place(selection.$anchorCell.pos - tableStart), place(selection.$headCell.pos - tableStart)));
    return;
  }
  follow = true; // 커서는 언제나 글을 따라간다
  const pos = map.map[rect.top * map.width + rect.left];
  const shift = place(pos) - (tableStart + pos);
  tr.setSelection(
    selection instanceof NodeSelection
      ? NodeSelection.create(tr.doc, selection.from + shift)
      : TextSelection.between(tr.doc.resolve(selection.anchor + shift), tr.doc.resolve(selection.head + shift)),
  );
}

/** 선택한 행이나 열을 옆 줄과 바꾼다. tr이 없으면 옮길 수 있는지만 확인한다. */
export function moveLines(state: EditorState, direction: MoveDirection, tr?: Transaction): boolean {
  const found = movedOrder(state, direction);
  if (found && tr) reorder(state, tr, found.axis, found.order, true);
  return !!found;
}

/** 제목으로 보이는 첫 행. 제목 셀을 쓰지 않아도, 글자 아래로 숫자만 이어지는 열이 있으면 제목이다. */
function looksLikeHeading(table: Node, map: TableMap, bottom: number): boolean {
  const text = (row: number, column: number) => cellText(table.nodeAt(map.map[row * map.width + column])!);
  return Array.from({ length: map.width }, (_, column) => column).some((column) => {
    const heading = text(0, column);
    if (!heading || toNumber(heading)) return false;
    for (let row = 1; row < bottom; row++) if (!toNumber(text(row, column))) return false;
    return bottom > 1;
  });
}

/** 커서가 있는 열을 기준으로 정렬할 행. 여러 행을 선택했으면 그 행만, 아니면 제목과 합계를 뺀 모든 행 */
function sortRange(state: EditorState): { top: number; bottom: number; column: number } | null {
  if (!isInTable(state)) return null;
  const { map, table, top, bottom, left } = selectedRect(state);
  const { selection } = state;
  const partial = selection instanceof CellSelection && selection.$anchorCell.pos !== selection.$headCell.pos && bottom - top > 1;
  const range = partial ? { top, bottom, column: left } : { top: 0, bottom: map.height, column: left };
  if (!partial) {
    const isTotalRow = (row: number) =>
      isTotalLabel(cellText(table.nodeAt(map.map[row * map.width])!)) || table.child(row).children.some((cell) => readAuto(cell.attrs.total)?.direction === 'up');
    while (range.bottom > 1 && isTotalRow(range.bottom - 1)) range.bottom--;
  }
  const isHeader = (row: number) => table.child(row).children.every((cell) => cell.type.name === 'tableHeader');
  while (range.top < range.bottom && isHeader(range.top)) range.top++;
  if (!partial && range.top === 0 && looksLikeHeading(table, map, range.bottom)) range.top = 1;
  if (range.bottom - range.top < 2) return null;
  // 여러 행을 병합한 셀이 있으면 행을 따로 옮길 수 없다. 정렬할 행을 모두 덮는 셀은 괜찮다.
  const cut = spans(map, 'row').some(
    ([start, end]) => end - start > 1 && end > range.top && start < range.bottom && !(start <= range.top && end >= range.bottom),
  );
  return cut ? null : range;
}

/** 숫자, 글자, 빈 칸 순서. 빈 칸은 내림차순에서도 끝에 둔다. */
export function sortRows(state: EditorState, direction: SortDirection, tr?: Transaction): boolean {
  const range = sortRange(state);
  if (!range || !tr) return !!range;
  const { map, table } = selectedRect(state);
  const collator = new Intl.Collator('ko', { numeric: true });
  const sign = direction === 'asc' ? 1 : -1;
  const lines = Array.from({ length: range.bottom - range.top }, (_, i) => {
    const text = cellText(table.nodeAt(map.map[(range.top + i) * map.width + range.column])!);
    return { row: range.top + i, text, number: toNumber(text)?.value };
  });
  lines.sort((a, b) => {
    if (!a.text || !b.text) return Number(!a.text) - Number(!b.text);
    if (a.number !== undefined && b.number !== undefined) return sign * (a.number - b.number);
    if (a.number !== undefined || b.number !== undefined) return sign * (a.number !== undefined ? -1 : 1);
    return sign * collator.compare(a.text, b.text);
  });
  const order = Array.from({ length: map.height }, (_, i) => i);
  order.splice(range.top, lines.length, ...lines.map(({ row }) => row));
  reorder(state, tr, 'row', order, false);
  return true;
}
