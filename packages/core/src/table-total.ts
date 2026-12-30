import type { Node } from '@tiptap/pm/model';
import { TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { addRow, CellSelection, isInTable, selectedRect, TableMap } from '@tiptap/pm/tables';
import type { Transform } from '@tiptap/pm/transform';

export type TotalMode = 'sum' | 'average';

interface CellNumber {
  value: number;
  decimals: number;
  comma: boolean;
  prefix: string;
  suffix: string;
  minus: string;
}

// '3월', '1분기'처럼 더할 수 없는 말이 숫자로 읽히지 않도록 단위를 정해 둔다.
const UNITS = '%|원|천원|만원|백만원|억원|개|명|건|점|대|회|권|장|시간|kg|g|km|m|cm|mm';
const NUMBER = new RegExp(`^(\\()?([△\\-−+]?)\\s*([₩￦$€¥£]?)\\s*([\\-−]?)(\\d{1,3}(?:,\\d{3})+|\\d+)?(\\.\\d+)?\\s*(${UNITS})?(\\))?$`);

/** 셀에 적힌 수. 쉼표와 통화, 단위가 있어도 읽고, 괄호나 △는 음수로 본다. */
export function toNumber(text: string): CellNumber | null {
  const [, open = '', sign, prefix, inner, whole = '', fraction = '', suffix = '', close = ''] = NUMBER.exec(text) ?? [];
  if ((!whole && !fraction) || !!open !== !!close) return null;
  const minus = open ? '-' : sign && sign !== '+' ? sign : inner;
  const value = Number(whole.replace(/,/g, '') + fraction);
  return { value: minus ? -value : value, decimals: Math.max(0, fraction.length - 1), comma: whole.includes(','), prefix, suffix, minus };
}

/** 셀의 글. 변경 추적으로 지운 글은 뺀다. */
export function cellText(cell: Node): string {
  let text = '';
  cell.descendants((node) => {
    if (node.marks.some((mark) => mark.type.name === 'deletion')) return false;
    if (node.isText) text += node.text;
    else if (node.isInline || node.isTextblock) text += ' ';
    return true;
  });
  return text.trim();
}

export const isTotalLabel = (text: string) => /^(총?\s?합\s?계|총계|소계|누계|계|평균|(sub|grand )?total|sum|average)$/i.test(text);

function write(mode: TotalMode, numbers: CellNumber[]): string {
  if (!numbers.length) return '0';
  const sum = numbers.reduce((total, { value }) => total + value, 0);
  const decimals = Math.min(10, Math.max(...numbers.map((number) => number.decimals)));
  const exact = mode === 'sum' ? sum : sum / numbers.length;
  const same = (key: 'prefix' | 'suffix') => (numbers.every((number) => number[key] === numbers[0][key]) ? numbers[0][key] : '');
  // 쉼표 없이 적은 큰 수가 있으면 그대로 따르고, 결과에서 처음 천을 넘으면 쉼표를 넣는다.
  const comma = numbers.some((number) => number.comma) || !numbers.some(({ value }) => Math.abs(value) >= 1000);
  const text = Math.abs(exact).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: mode === 'sum' ? decimals : Math.max(2, decimals),
    useGrouping: comma,
  });
  const minus = exact < 0 && /[1-9]/.test(text) ? numbers.find((number) => number.minus === '△')?.minus ?? '-' : '';
  return `${minus}${same('prefix')}${text}${same('suffix')}`;
}

/**
 * 자동으로 계산하는 셀에 적는 값. '계산 방향 범위:마지막으로 적은 글'이다.
 * 방향은 위(up)나 왼쪽(left), 범위는 끝까지(all)나 바로 앞의 합계까지(part)다. 셀 번호 대신 방향을 적어, 줄을 넣거나 옮겨도 범위가 어긋나지 않는다.
 * 글이 마지막으로 적은 것과 다르면 사람이 고친 셀이다.
 */
const AUTO = /^(sum|average) (up|left) (all|part):(.*)$/;
type Direction = 'up' | 'left';
interface AutoTotal {
  mode: TotalMode;
  direction: Direction;
  scope: 'all' | 'part';
  text: string;
}
export const readAuto = (value: unknown): AutoTotal | null => {
  const [, mode, direction, scope, text] = (typeof value === 'string' && AUTO.exec(value)) || [];
  return mode ? ({ mode, direction, scope, text } as AutoTotal) : null;
};
const writeAuto = ({ mode, direction, scope, text }: AutoTotal) => `${mode} ${direction} ${scope}:${text}`;

const isDeleted = (node: Node) => node.marks.some((mark) => mark.type.name === 'deletion');

interface CellValue {
  text: string;
  number: CellNumber | null;
  isLabel: boolean;
}
const readText = (text: string): CellValue => ({ text, number: toNumber(text), isLabel: isTotalLabel(text) });
/** 고치지 않은 셀은 같은 객체로 남으므로, 글자를 칠 때마다 큰 표를 모두 다시 읽지 않는다. */
const values = new WeakMap<Node, CellValue>();
function valueOf(cell: Node): CellValue {
  let value = values.get(cell);
  if (!value) values.set(cell, (value = readText(cellText(cell))));
  return value;
}

/** 큰 표에서 글자를 칠 때마다 쓰므로, 부를 때마다 표를 처음부터 훑는 map.findCell()과 table.nodeAt() 대신 한 번에 모아 둔다. */
function reader(table: Node, map: TableMap) {
  const nodes = new Map<number, Node>();
  const rows = table.children;
  table.forEach((row, offset) => row.forEach((cell, inner) => void nodes.set(offset + 1 + inner, cell)));
  /** 이번에 다시 계산한 셀 */
  const updated = new Map<number, CellValue>();
  const posAt = (row: number, column: number) => map.map[row * map.width + column];
  const valueAt = (pos: number, cell = nodes.get(pos)!) => updated.get(pos) ?? valueOf(cell);
  /** 같은 방향으로 계산한 합계나 평균. 다시 더하지 않는다. */
  const isTotal = (row: number, column: number, direction: Direction) =>
    readAuto(nodes.get(posAt(row, column))!.attrs.total)?.direction === direction ||
    valueAt(direction === 'up' ? posAt(row, 0) : posAt(0, column)).isLabel;
  /** 자동 계산에 들어가는 셀. 병합된 셀은 시작하는 줄에서 한 번만 센다. */
  const sources = (row: number, column: number, { direction, scope }: Pick<AutoTotal, 'direction' | 'scope'>): number[] => {
    const found: number[] = [];
    for (let i = (direction === 'up' ? row : column) - 1; i >= 0; i--) {
      const [r, c] = direction === 'up' ? [i, column] : [row, i];
      const pos = posAt(r, c);
      if ((r > 0 && posAt(r - 1, c) === pos) || (c > 0 && posAt(r, c - 1) === pos)) continue;
      const cell = nodes.get(pos)!;
      if (cell.type.name === 'tableHeader' || isDeleted(cell) || isDeleted(rows[r])) continue;
      if (isTotal(r, c, direction)) {
        if (scope === 'part') break;
        continue;
      }
      const { text, number } = valueAt(pos, cell);
      if (!text || number) found.push(pos);
    }
    return found;
  };
  return { nodes, updated, valueAt, isTotal, sources };
}

/**
 * 표의 자동 합계를 다시 계산한다. isEdited가 참인 셀에 다른 글이 있으면 사람이 적은 것이므로 자동 계산을 끈다.
 * 모두 위나 왼쪽만 읽으므로 앞에서부터 한 번만 계산하면 된다.
 */
export function updateTotals(tr: Transform, tablePos: number, isEdited: (from: number, to: number) => boolean = () => false): void {
  const table = tr.doc.nodeAt(tablePos)!;
  if (!table.children.some((row) => row.children.some((cell) => cell.attrs.total))) return;
  const map = TableMap.get(table);
  const { nodes, updated, valueAt, sources } = reader(table, map);
  const steps = tr.steps.length;
  nodes.forEach((cell, pos) => {
    if (!cell.attrs.total) return;
    const index = map.map.indexOf(pos);
    const auto = readAuto(cell.attrs.total);
    const start = tablePos + 1 + pos;
    const at = (position: number) => tr.mapping.slice(steps).map(position);
    const stop = () => void tr.setNodeAttribute(at(start), 'total', null);
    if (!auto) return stop();
    const old = valueAt(pos, cell).text;
    if (old !== auto.text) {
      // 추적 중인 수정은 적용하거나 취소할 때까지 그대로 둔다.
      let tracked = false;
      cell.descendants((node) => void (tracked ||= node.marks.some(({ type }) => type.name === 'insertion' || type.name === 'deletion')));
      if (tracked) return;
      if (isEdited(start + 1, start + cell.nodeSize - 1)) return stop();
    }
    const cells = sources(Math.floor(index / map.width), index % map.width, auto);
    // 계산할 칸이 없는 곳에 붙여넣은 합계는 적힌 값을 남긴다.
    if (!cells.length) return stop();
    const text = write(auto.mode, cells.flatMap((source) => valueAt(source).number ?? []));
    updated.set(pos, readText(text));
    if (text !== old) replaceText(tr, start, cell, text, at);
    if (text !== auto.text) tr.setNodeAttribute(at(start), 'total', writeAuto({ ...auto, text }));
  });
}

/** 셀의 서식은 그대로 두고 글만 바꾼다. */
function replaceText(tr: Transform, start: number, cell: Node, text: string, at: (position: number) => number): void {
  const parts: { from: number; to: number; marks: Node['marks'] }[] = [];
  let empty: number | undefined;
  cell.descendants((node, offset) => {
    const from = start + 1 + offset;
    if (node.isTextblock) empty ??= from + 1;
    if (node.isText && !isDeleted(node)) parts.push({ from, to: from + node.nodeSize, marks: node.marks });
  });
  const [first, ...rest] = parts;
  for (const { from, to } of rest.reverse()) tr.delete(at(from), at(to));
  const { schema } = tr.doc.type;
  if (first) tr.replaceWith(at(first.from), at(first.to), schema.text(text, first.marks));
  else if (empty !== undefined) tr.insert(at(empty), schema.text(text));
}

/** 범위에 걸친 표를 모두 다시 계산한다. 표 안의 표부터 계산한다. */
export function updateTotalsIn(tr: Transform, ranges: { from: number; to: number }[], isEdited?: (from: number, to: number) => boolean): void {
  const tables = new Map<number, number>();
  const { size } = tr.doc.content;
  for (const { from, to } of ranges) {
    tr.doc.nodesBetween(Math.max(0, from - 1), Math.min(size, to + 1), (node, pos) => {
      if (node.type.name === 'table') tables.set(pos, tr.doc.resolve(pos).depth);
      return !node.isTextblock;
    });
  }
  const steps = tr.steps.length;
  for (const [pos] of [...tables].sort((a, b) => b[1] - a[1])) {
    const { mapping } = tr;
    const done = mapping.slice(steps);
    updateTotals(tr, done.map(pos), isEdited && ((from, to) => isEdited(done.invert().map(from), done.invert().map(to))));
  }
}

interface Total {
  row: number;
  column: number;
  text: string;
  /** 정렬과 글꼴을 따를 셀 */
  like: Node;
  /** 셀에 적을 자동 계산 방법. 고른 칸을 방향만으로 나타낼 수 없으면 null이고, 값만 넣는다. */
  auto: string | null;
}

function findTotals(state: EditorState, mode: TotalMode): { totals: Total[]; newRow: number | null } | null {
  if (!isInTable(state)) return null;
  const { map, table, top, bottom, left, right } = selectedRect(state);
  const at = (row: number, column: number) => {
    const pos = map.map[row * map.width + column];
    const node = table.nodeAt(pos)!;
    return { pos, node, text: cellText(node), rect: map.findCell(pos), header: node.type.name === 'tableHeader' };
  };
  const { isTotal, sources, valueAt } = reader(table, map);
  const total = (row: number, column: number, cells: ReturnType<typeof at>[], direction: Direction): Total[] => {
    const all = cells.filter((cell) => !cell.header && toNumber(cell.text));
    // 고른 칸에 소계가 섞여 있으면 두 번 더하지 않는다.
    const plain = all.filter(({ rect }) => !isTotal(rect.top, rect.left, direction));
    const used = plain.length ? plain : all;
    if (!used.length) return [];
    const text = write(mode, used.map((cell) => toNumber(cell.text)!));
    const chosen = used.map(({ pos }) => pos).sort().join();
    const scope = (['all', 'part'] as const).find((name) => sources(row, column, { direction, scope: name }).filter((pos) => valueAt(pos).text).sort().join() === chosen);
    return [{ row, column, text, like: used[0].node, auto: scope ? writeAuto({ mode, direction, scope, text }) : null }];
  };
  const result = (totals: Total[], newRow: number | null = null) => (totals.length ? { totals, newRow } : null);

  const only = at(top, left);
  if (only.rect.right === right && only.rect.bottom === bottom) {
    // 셀 하나면 그 위로, 숫자가 없으면 왼쪽으로 이어진 수를 더한다. 이미 있는 합계와 평균은 건너뛴다.
    if (only.text && !toNumber(only.text)) return null;
    const collect = (vertical: boolean) => {
      const cells: ReturnType<typeof at>[] = [];
      for (let i = (vertical ? top : left) - 1; i >= 0; ) {
        const cell = vertical ? at(i, left) : at(top, i);
        if (cell.header || (cell.text && !toNumber(cell.text))) break;
        if (cell.text && !isTotal(vertical ? i : top, vertical ? left : i, vertical ? 'up' : 'left')) cells.unshift(cell);
        i = (vertical ? cell.rect.top : cell.rect.left) - 1;
      }
      return total(top, left, cells, vertical ? 'up' : 'left');
    };
    const above = collect(true);
    return result(above.length ? above : collect(false));
  }

  const range = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i);
  /** 결과를 적을 수 있는 빈 칸 */
  const blank = (row: number, column: number) => {
    const cell = at(row, column);
    return !cell.text && !cell.header && cell.node.childCount === 1 && cell.rect.bottom - cell.rect.top === 1 && cell.rect.right - cell.rect.left === 1;
  };
  const blankRow = (row: number) => row < map.height && range(left, right).every((column) => blank(row, column));
  const blankColumn = (column: number) => column < map.width && range(top, bottom).every((row) => at(row, column).header || blank(row, column));
  // 병합된 셀은 시작하는 줄에서 한 번만 센다.
  const down = (target: number, end: number) =>
    range(left, right).flatMap((column) => total(target, column, range(top, end).map((row) => ({ row, ...at(row, column) })).filter(({ row, rect }) => rect.top === row && rect.left === column), 'up'));
  const across = (target: number, end: number) =>
    range(top, bottom).flatMap((row) => (at(row, target).header ? [] : total(row, target, range(left, end).map((column) => ({ column, ...at(row, column) })).filter(({ column, rect }) => rect.left === column && rect.top === row), 'left')));

  if (bottom - top > 1 && blankRow(bottom - 1)) return result(down(bottom - 1, bottom - 1));
  if (right - left > 1 && blankColumn(right - 1)) return result(across(right - 1, right - 1));
  if (bottom - top === 1) return blankColumn(right) ? result(across(right, right)) : null;
  if (blankRow(bottom)) return result(down(bottom, bottom));
  return result(down(bottom, bottom), bottom);
}

/** 넣을 값. 더할 수가 없거나 적을 자리가 없으면 null */
export const readTotals = (state: EditorState, mode: TotalMode): string[] | null => findTotals(state, mode)?.totals.map(({ text }) => text) ?? null;

/** 넣은 값이 모두 자동으로 다시 계산되는지 */
export const isAutoTotals = (state: EditorState, mode: TotalMode): boolean => !!findTotals(state, mode)?.totals.every(({ auto }) => auto);

/** 합계나 평균을 계산해 적는다. 새 행을 만들면 첫 칸에 label을 적는다. */
export function insertTotals(state: EditorState, tr: Transaction, mode: TotalMode, label = ''): boolean {
  const found = findTotals(state, mode);
  if (!found) return false;
  const { schema } = state;
  const rect = selectedRect(state);
  if (found.newRow !== null) addRow(tr, rect, found.newRow);
  const steps = tr.steps.length;
  const table = tr.doc.nodeAt(rect.tableStart - 1)!;
  const map = TableMap.get(table);
  const write = (row: number, column: number, text: string, like?: Node, auto: string | null = null) => {
    const pos = map.map[row * map.width + column];
    const cell = table.nodeAt(pos)!;
    if (map.findCell(pos).top !== row) return; // 위에서 병합되어 내려온 셀
    const source = like?.firstChild;
    const { textAlign, lineHeight } = source?.attrs ?? {};
    const style = source?.firstChild?.marks.find((mark) => mark.type.name === 'textStyle')?.attrs;
    const marks = style?.fontFamily || style?.fontSize ? [schema.marks.textStyle.create({ fontFamily: style.fontFamily, fontSize: style.fontSize })] : [];
    const paragraph = schema.nodes.paragraph.create({ textAlign, lineHeight }, schema.text(text, marks));
    const start = tr.mapping.slice(steps).map(rect.tableStart + pos);
    tr.replaceWith(start + 1, start + 1 + cell.content.size, paragraph);
    if (cell.attrs.total !== auto) tr.setNodeAttribute(start, 'total', auto);
    return start + 2 + text.length;
  };
  if (label && found.newRow !== null && found.totals.every(({ column }) => column > 0)) write(found.newRow, 0, label);
  let end: number | undefined;
  for (const { row, column, text, like, auto } of found.totals) end = write(row, column, text, like, auto);
  if (!(state.selection instanceof CellSelection) && end !== undefined) tr.setSelection(TextSelection.create(tr.doc, end));
  return true;
}
