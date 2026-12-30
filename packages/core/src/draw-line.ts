import type { Node } from '@tiptap/pm/model';
import type { Transaction } from '@tiptap/pm/state';
import { TableMap } from '@tiptap/pm/tables';
import type { EditorView } from '@tiptap/pm/view';
import { lineCss, setEdges, type BorderLine, type CellEdge } from './cells';
import { MIN_ROW_HEIGHT } from './row-height';
import { columnWidths, MIN } from './table-width';

/** 이만큼(px) 안에 이미 선이 있으면 새로 나누지 않고 그 선에 맞춘다. */
const SNAP = 8;

interface Point {
  x: number;
  y: number;
}
/** 표에 그을 곧은 선 하나 */
export interface TableLine {
  tablePos: number;
  axis: 'row' | 'column';
  /** 나눈 뒤의 표에서 선이 놓이는 줄 번호. 이 번호의 행이나 열 바로 앞에 긋는다. */
  index: number;
  /** 새로 나눌 행이나 열과, 나눈 뒤의 크기(px). 이미 있는 선에 맞췄으면 null */
  split: { line: number; sizes: [number, number] } | null;
  /** 선이 지나는 셀. 표 안에서의 위치 */
  cells: number[];
  /** 지금 화면에서 잰 열 너비. 너비를 정하지 않은 표를 나눌 때 쓴다. */
  columns: number[];
  /** 화면에서 선이 놓일 곳 */
  marks: { x: number; y: number; length: number }[];
}

/** 표에서 from부터 to까지 끌었을 때 그을 선을 찾는다. 많이 움직인 방향의 곧은 선으로 보고, 셀 길이의 3분의 1 넘게 지난 셀에만 긋는다. */
export function planTableLine(view: EditorView, cellPos: number, from: Point, to: Point): TableLine | null {
  const $cell = view.state.doc.resolve(cellPos);
  if (!/^table(Cell|Header)$/.test($cell.nodeAfter?.type.name ?? '')) return null;
  const table = $cell.node(-1);
  const start = $cell.start(-1);
  const map = TableMap.get(table);
  const isColumn = Math.abs(to.y - from.y) > Math.abs(to.x - from.x);
  const cells = [...new Set(map.map)].map((pos) => {
    const box = (view.nodeDOM(start + pos) as HTMLElement).getBoundingClientRect();
    const { left, right, top, bottom } = map.findCell(pos);
    // 선에 수직인 방향의 자리와, 선을 따라가는 방향의 화면 위치
    return isColumn
      ? { pos, box, first: left, last: right, begin: box.top, end: box.bottom }
      : { pos, box, first: top, last: bottom, begin: box.left, end: box.right };
  });

  const measure = (column: boolean) => {
    const edges: number[] = [];
    for (const { pos, box } of cells) {
      const { left, right, top, bottom } = map.findCell(pos);
      edges[column ? left : top] = column ? box.left : box.top;
      edges[column ? right : bottom] = column ? box.right : box.bottom;
    }
    // 병합된 셀에 가려 화면에 없는 선은 앞뒤 선의 사이로 본다.
    for (let i = 1; i < edges.length; i++) {
      if (edges[i] !== undefined) continue;
      const next = edges.findIndex((value, n) => n > i && value !== undefined);
      edges[i] = edges[i - 1] + (edges[next] - edges[i - 1]) / (next - i + 1);
    }
    return edges;
  };
  const edges = measure(isColumn);
  const at = isColumn ? from.x : from.y;
  const nearest = edges.reduce((best, edge, i) => (Math.abs(edge - at) < Math.abs(edges[best] - at) ? i : best), 0);
  let index = nearest;
  let place = edges[nearest];
  let split: TableLine['split'] = null;
  if (Math.abs(place - at) > SNAP) {
    const line = edges.findIndex((edge, i) => edge < at && at < edges[i + 1]);
    if (line < 0) return null;
    const size = Math.round(edges[line + 1] - edges[line]);
    const least = Math.min(isColumn ? MIN : MIN_ROW_HEIGHT, Math.floor(size / 2));
    const before = Math.min(Math.max(Math.round(at - edges[line]), least), size - least);
    split = { line, sizes: [before, size - before] };
    index = line + 1;
    place = edges[line] + before;
  }

  const [low, high] = isColumn ? [Math.min(from.y, to.y), Math.max(from.y, to.y)] : [Math.min(from.x, to.x), Math.max(from.x, to.x)];
  const crossed = cells.filter(
    ({ first, last, begin, end }) =>
      (split ? first <= split.line && last > split.line : first <= index && last >= index) && Math.min(high, end) - Math.max(low, begin) >= (end - begin) / 3,
  );
  if (!crossed.length) return null;
  const widths = measure(true);
  return {
    tablePos: start - 1,
    axis: isColumn ? 'column' : 'row',
    index,
    split,
    cells: crossed.map(({ pos }) => pos),
    columns: widths.slice(1).map((edge, i) => Math.max(MIN, Math.round(edge - widths[i]))),
    marks: crossed.map(({ begin, end }) => (isColumn ? { x: place, y: begin, length: end - begin } : { x: begin, y: place, length: end - begin })),
  };
}

/** 선이 지나는 셀을 그 자리에서 나누고 선을 긋는다. 내용은 왼쪽이나 위쪽 칸에 남는다. */
export function drawTableLine(tr: Transaction, { tablePos, axis, index, split, cells, columns }: TableLine, line: BorderLine): void {
  const table = tr.doc.nodeAt(tablePos)!;
  const map = TableMap.get(table);
  const start = tablePos + 1;
  const isColumn = axis === 'column';
  const crossed = new Set(cells);
  /** 줄 하나를 둘로 나누면 그 뒤의 번호가 하나씩 밀린다. */
  const moved = (i: number) => (split && i > split.line ? i + 1 : i);

  const known = columnWidths(table);
  const isMeasured = isColumn && !!split && known.includes(0);
  const base = isMeasured ? columns : known;
  const widths = base.flatMap((width, i) => {
    if (!isColumn || i !== split?.line) return [width];
    const before = Math.max(MIN, Math.round((width * split.sizes[0]) / (split.sizes[0] + split.sizes[1])));
    return [before, Math.max(MIN, width - before)];
  });

  const markup: { pos: number; attrs: object }[] = [];
  const inserts = new Map<number, Node[]>();
  const insert = (pos: number, node: Node) => inserts.set(pos, [...(inserts.get(pos) ?? []), node]);
  /** 새 행에 들어갈 칸 */
  const below: Node[] = [];
  // 새 칸은 왼쪽부터 넣어야 한다. 위에서 시작한 병합된 셀이 오른쪽에 있으면 문서 순서와 다르다.
  const ordered = [...new Set(map.map)].sort((a, b) => map.findCell(a).left - map.findCell(b).left);
  for (const pos of ordered) {
    const cell = table.nodeAt(pos)!;
    const { left, right, top, bottom } = map.findCell(pos);
    const [first, last] = isColumn ? [moved(left), moved(right)] : [moved(top), moved(bottom)];
    const part = (from: number, to: number) =>
      isColumn
        ? { ...cell.attrs, colspan: to - from, colwidth: cell.attrs.colwidth || isMeasured ? widths.slice(from, to) : null }
        : { ...cell.attrs, rowspan: to - from };
    const isCut = crossed.has(pos) && first < index && index < last;
    if (isCut) {
      const piece = cell.type.createAndFill({ ...part(index, last), total: null })!;
      if (isColumn) insert(pos + cell.nodeSize, piece);
      else if (split) below.push(piece);
      else insert(map.positionAt(index, left, table), piece);
    }
    const attrs = part(first, isCut ? index : last);
    if (isCut || isMeasured || last - first !== (isColumn ? right - left : bottom - top)) markup.push({ pos, attrs });
  }
  if (!isColumn && split) {
    let pos = 0;
    for (let i = 0; i < split.line; i++) pos += table.child(i).nodeSize;
    const row = table.child(split.line);
    // 높이를 정하지 않은 낮은 행은 내용에 맞춰 두고, 높은 행은 그은 자리에 선이 오게 한다.
    const isLow = !row.attrs.height && split.sizes[0] + split.sizes[1] < 60;
    const [before, after] = isLow ? [null, null] : split.sizes.map((size) => Math.max(MIN_ROW_HEIGHT, size));
    markup.push({ pos, attrs: { ...row.attrs, height: before } });
    insert(pos + row.nodeSize, row.type.create({ ...row.attrs, height: after }, below));
  }

  // 뒤에서부터 바꾸면 앞쪽 위치가 달라지지 않는다. 같은 자리에서는 원래 있던 것의 속성을 먼저 바꾸고 새것을 넣는다.
  const steps = [
    ...markup.map(({ pos, attrs }) => ({ pos, run: () => void tr.setNodeMarkup(start + pos, null, attrs) })),
    ...[...inserts].map(([pos, nodes]) => ({ pos, run: () => void tr.insert(start + pos, nodes) })),
  ].sort((a, b) => b.pos - a.pos);
  for (const { run } of steps) run();

  const next = tr.doc.nodeAt(tablePos)!;
  const nextMap = TableMap.get(next);
  const edges: CellEdge[] = [];
  for (const pos of crossed) {
    const { left, top } = map.findCell(pos);
    const cellAt = (i: number) => (isColumn ? nextMap.map[top * nextMap.width + i] : nextMap.map[i * nextMap.width + left]);
    const length = (cell: number) => next.nodeAt(cell)!.attrs[isColumn ? 'rowspan' : 'colspan'] as number;
    const before = index > 0 ? cellAt(index - 1) : null;
    const after = index < (isColumn ? nextMap.width : nextMap.height) ? cellAt(index) : null;
    // 병합된 셀의 선은 일부만 바꿀 수 없으므로 긴 쪽을 고른다.
    if (after === null || (before !== null && length(before) >= length(after))) edges.push({ pos: before!, side: isColumn ? 'right' : 'bottom' });
    else edges.push({ pos: after, side: isColumn ? 'left' : 'top' });
  }
  setEdges(tr, start, next, edges, lineCss(line));
}
