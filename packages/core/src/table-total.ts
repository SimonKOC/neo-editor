import type { Node } from '@tiptap/pm/model';
import { TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { addRow, CellSelection, isInTable, selectedRect, TableMap } from '@tiptap/pm/tables';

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

interface Total {
  row: number;
  column: number;
  text: string;
  /** 정렬과 글꼴을 따를 셀 */
  like: Node;
}

function findTotals(state: EditorState, mode: TotalMode): { totals: Total[]; newRow: number | null } | null {
  if (!isInTable(state)) return null;
  const { map, table, top, bottom, left, right } = selectedRect(state);
  const at = (row: number, column: number) => {
    const pos = map.map[row * map.width + column];
    const node = table.nodeAt(pos)!;
    return { node, text: cellText(node), rect: map.findCell(pos), header: node.type.name === 'tableHeader' };
  };
  const total = (row: number, column: number, cells: ReturnType<typeof at>[]): Total[] => {
    const numbers = cells.flatMap((cell) => (cell.header ? [] : toNumber(cell.text) ?? []));
    const like = cells.find((cell) => !cell.header && toNumber(cell.text));
    return like ? [{ row, column, text: write(mode, numbers), like: like.node }] : [];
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
        const label = vertical ? at(i, 0) : at(0, i);
        if (cell.header || (cell.text && !toNumber(cell.text))) break;
        if (cell.text && !isTotalLabel(label.text)) cells.unshift(cell);
        i = (vertical ? cell.rect.top : cell.rect.left) - 1;
      }
      return total(top, left, cells);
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
    range(left, right).flatMap((column) => total(target, column, range(top, end).map((row) => ({ row, ...at(row, column) })).filter(({ row, rect }) => rect.top === row && rect.left === column)));
  const across = (target: number, end: number) =>
    range(top, bottom).flatMap((row) => (at(row, target).header ? [] : total(row, target, range(left, end).map((column) => ({ column, ...at(row, column) })).filter(({ column, rect }) => rect.left === column && rect.top === row))));

  if (bottom - top > 1 && blankRow(bottom - 1)) return result(down(bottom - 1, bottom - 1));
  if (right - left > 1 && blankColumn(right - 1)) return result(across(right - 1, right - 1));
  if (bottom - top === 1) return blankColumn(right) ? result(across(right, right)) : null;
  if (blankRow(bottom)) return result(down(bottom, bottom));
  return result(down(bottom, bottom), bottom);
}

/** 넣을 값. 더할 수가 없거나 적을 자리가 없으면 null */
export const readTotals = (state: EditorState, mode: TotalMode): string[] | null => findTotals(state, mode)?.totals.map(({ text }) => text) ?? null;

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
  const write = (row: number, column: number, text: string, like?: Node) => {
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
    return start + 2 + text.length;
  };
  if (label && found.newRow !== null && found.totals.every(({ column }) => column > 0)) write(found.newRow, 0, label);
  let end: number | undefined;
  for (const { row, column, text, like } of found.totals) end = write(row, column, text, like);
  if (!(state.selection instanceof CellSelection) && end !== undefined) tr.setSelection(TextSelection.create(tr.doc, end));
  return true;
}
