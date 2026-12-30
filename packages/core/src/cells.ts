import { Extension, getStyleProperty, type CommandProps } from '@tiptap/core';
import { TableCell, TableHeader } from '@tiptap/extension-table';
import { closeHistory } from '@tiptap/pm/history';
import type { Node } from '@tiptap/pm/model';
import { TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { addColumn, cellAround, CellSelection, isInTable, rowIsHeader, selectedRect, splitCell, TableMap, tableNodeTypes, type TableRect } from '@tiptap/pm/tables';
import { readAuto } from './table-total';
import { safeCss } from './safe-css';
import { isSuggestChangesEnabled } from './track';

/** 선택한 셀에서 바꿀 선. horizontal과 vertical은 안쪽 가로선과 세로선이다. */
export type BorderMode = 'all' | 'outer' | 'inner' | 'none' | 'top' | 'bottom' | 'left' | 'right' | 'horizontal' | 'vertical';
export interface BorderLine {
  width: 1 | 2 | 3;
  /** double은 선 두 개와 사이를 합쳐 3px이 필요하므로 두께와 관계없이 3px로 긋는다. */
  style: 'solid' | 'dashed' | 'dotted' | 'double';
  color: string;
}
/** 표 전체에 입히는 모양. 직접 고른 글자색은 바꾸지 않는다. */
export interface TableStyle {
  /** 선 색. 'none'이면 선을 긋지 않는다. */
  line: string;
  /** 첫 행의 배경. 어두운 색이면 글자를 흰색으로 보여준다. */
  header?: string;
  /** 한 행씩 건너 칠하는 배경 */
  band?: string;
  /** 있으면 가로선만 긋고, 표의 위아래와 첫 행 아래에 이 색을 쓴다. */
  rule?: string;
  /** 표의 바깥쪽을 두르는 굵은 선의 색 */
  frame?: string;
  /** 첫 열의 배경 */
  column?: string;
  /** 마지막 행의 배경과 그 위에 긋는 굵은 선의 색 */
  total?: { background: string; line: string };
}
export const TABLE_STYLES = {
  plain: { line: '#bfbfbf' },
  black: { line: '#404040' },
  frame: { line: '#bfbfbf', frame: '#404040' },
  lines: { line: '#d9d9d9', rule: '#404040' },
  linesBlue: { line: '#cfe0f5', rule: '#1e4f9c', header: '#eef4fc' },

  blue: { line: '#9fc5f0', header: '#dbe9f9' },
  green: { line: '#a5dfc6', header: '#dcf3ea' },
  orange: { line: '#f9cb9c', header: '#fdebd9' },
  purple: { line: '#d3b3ea', header: '#efe2f7' },
  gray: { line: '#bfbfbf', header: '#eceff3' },

  darkBlue: { line: '#9fb6d9', header: '#1e4f9c' },
  darkGreen: { line: '#9ccbc5', header: '#0f766e' },
  darkOrange: { line: '#e3bf9b', header: '#b45309' },
  darkPurple: { line: '#c3a5d9', header: '#6b21a8' },
  dark: { line: '#a6a6a6', header: '#262626' },

  bandBlue: { line: 'none', header: '#1e4f9c', band: '#e8f0fb' },
  bandGreen: { line: 'none', header: '#0f766e', band: '#e4f4f1' },
  bandOrange: { line: 'none', header: '#b45309', band: '#fdf0e2' },
  bandPurple: { line: 'none', header: '#6b21a8', band: '#f4ebfa' },
  striped: { line: '#c9ced6', header: '#e3e6ea', band: '#f5f6f8' },

  column: { line: '#bfbfbf', column: '#eceff3' },
  columnBlue: { line: '#9fc5f0', header: '#1e4f9c', column: '#dbe9f9' },
  total: { line: '#d9d9d9', header: '#eceff3', total: { background: '#eceff3', line: '#404040' } },
  totalBlue: { line: '#cfe0f5', header: '#1e4f9c', total: { background: '#dbe9f9', line: '#1e4f9c' } },
  columnTotal: { line: '#a5dfc6', header: '#0f766e', column: '#dcf3ea', total: { background: '#dcf3ea', line: '#0f766e' } },
} satisfies Record<string, TableStyle>;
type Side = 'top' | 'right' | 'bottom' | 'left';
type Borders = Record<Side, string>;
/** 셀의 한쪽 선. pos는 문서에서 셀이 시작하는 위치 */
export interface CellEdge {
  pos: number;
  side: Side;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    officeCells: {
      /** 선택한 셀(없으면 현재 셀)의 테두리를 바꾼다. line이 null이면 지운다. */
      setCellBorders: (mode: BorderMode, line?: BorderLine | null) => ReturnType;
      /** 선택과 관계없이 지정한 선만 바꾼다. line이 null이면 지운다. */
      setCellEdges: (edges: CellEdge[], line: BorderLine | null) => ReturnType;
      /** 선택한 셀(없으면 현재 셀)의 배경을 바꾼다. null이면 지운다. */
      setCellBackground: (color: string | null) => ReturnType;
      /** 표 전체의 배경과 테두리를 바꾼다. */
      setTableStyle: (style: TableStyle) => ReturnType;
    };
  }
}

const SIDES: Side[] = ['top', 'right', 'bottom', 'left'];
const DEFAULT_LINE = '1px solid #bfbfbf';
const isDefault = (value: string) => /^1px solid (#bfbfbf|rgb\(191, 191, 191\))$/i.test(value);
const defaults = (): Borders => ({ top: DEFAULT_LINE, right: DEFAULT_LINE, bottom: DEFAULT_LINE, left: DEFAULT_LINE });
/** 기본 테두리는 null로 두어 같은 모양이 항상 같은 값이 되게 한다. */
const normalize = (borders: Borders) => (SIDES.every((side) => isDefault(borders[side])) ? null : borders);

/** 흰 글자가 잘 보이는 어두운 색인지 (#rrggbb) */
function isDark(color: string | null | undefined): boolean {
  if (!/^#[\da-f]{6}$/i.test(color ?? '')) return false;
  const [r, g, b] = [1, 3, 5].map((i) => (parseInt(color!.slice(i, i + 2), 16) / 255) ** 2.2);
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) >= 4.5;
}

type Span = { left: number; top: number; right: number; bottom: number };
/** 표 스타일을 입힌 셀의 모양. 스타일 목록의 견본도 이 값으로 그린다. */
export function tableStyleCell({ line, header, band, rule, frame, column, total }: TableStyle, cell: Span, width: number, height: number) {
  const css = (color: string, px = 1) => (color === 'none' ? 'none' : `${px}px solid ${color}`);
  const horizontal = (at: number) => {
    if (at === 0 || at === height) return frame || rule ? css((frame ?? rule)!, 2) : css(line);
    if (total && at === height - 1) return css(total.line, 2);
    return css(rule && at === 1 ? rule : line);
  };
  const vertical = (at: number) => (frame && (at === 0 || at === width) ? css(frame, 2) : rule ? 'none' : css(line));
  const isTotal = !!total && cell.top > 0 && cell.bottom === height;
  const background =
    (cell.top === 0 && header) || (isTotal && total.background) || (cell.left === 0 && column) || (cell.top > 0 && cell.top % 2 === 0 && band) || null;
  return {
    borders: { top: horizontal(cell.top), right: vertical(cell.right), bottom: horizontal(cell.bottom), left: vertical(cell.left) },
    backgroundColor: background,
    whiteText: isDark(background),
  };
}

const cellAttributes = {
  backgroundColor: {
    default: null,
    parseHTML: (el: HTMLElement) => {
      const value = getStyleProperty(el, 'background-color') || el.getAttribute('bgcolor') || '';
      return /^(#[\da-f]{3,8}|[a-z]+|(rgb|hsl)a?\([\d.,%\s/]+\))$/i.test(value) ? value : null;
    },
    renderHTML: (attrs: Record<string, any>) =>
      safeCss(attrs.backgroundColor) ? { style: `background-color: ${attrs.backgroundColor}` } : {},
  },
  // 어두운 배경의 글자색. 글자에 직접 준 색이 우선한다.
  whiteText: {
    default: false,
    parseHTML: (el: HTMLElement) => !!el.style.backgroundColor && /^(#fff(fff)?|white|rgb\(255, 255, 255\))$/i.test(el.style.color),
    renderHTML: (attrs: Record<string, any>) => (attrs.whiteText === true ? { style: 'color: #ffffff' } : {}),
  },
  borders: {
    default: null,
    parseHTML: (el: HTMLElement) => {
      const css = el.style;
      if (!SIDES.some((side) => css.getPropertyValue(`border-${side}-style`))) return null;
      const borders = defaults();
      for (const side of SIDES) {
        const style = css.getPropertyValue(`border-${side}-style`);
        const width = css.getPropertyValue(`border-${side}-width`);
        const color = css.getPropertyValue(`border-${side}-color`);
        borders[side] =
          !style || style === 'none' || style === 'hidden' || width === '0px' ? 'none' : [width || '1px', style, color || '#000000'].join(' ');
      }
      return normalize(borders);
    },
    // 저장된 HTML만으로도 표가 보이도록 테두리를 인라인으로 넣는다.
    renderHTML: (attrs: Record<string, any>) => ({
      style: attrs.borders && SIDES.every((side) => safeCss(attrs.borders[side]))
        ? SIDES.map((side) => `border-${side}: ${attrs.borders[side]}`).join('; ')
        : `border: ${DEFAULT_LINE}`,
    }),
  },
  /** 합계나 평균을 자동으로 계산하는 방법. table-total.ts의 AUTO */
  total: {
    default: null,
    parseHTML: (el: HTMLElement) => (readAuto(el.dataset.total) ? el.dataset.total : null),
    renderHTML: (attrs: Record<string, any>) => (readAuto(attrs.total) ? { 'data-total': attrs.total } : {}),
  },
  verticalAlign: {
    default: 'top',
    parseHTML: (el: HTMLElement) => {
      const value = el.style.verticalAlign || el.getAttribute('valign') || '';
      return ['middle', 'bottom'].includes(value) ? value : 'top';
    },
    renderHTML: (attrs: Record<string, any>) => ({
      style: `vertical-align: ${['middle', 'bottom'].includes(attrs.verticalAlign) ? attrs.verticalAlign : 'top'}`,
    }),
  },
};

export const Cell = TableCell.extend({
  addAttributes() {
    return { ...this.parent?.(), ...cellAttributes };
  },
}).configure({ HTMLAttributes: { style: 'padding: 6px 8px' } });

export const HeaderCell = TableHeader.extend({
  addAttributes() {
    return { ...this.parent?.(), ...cellAttributes };
  },
}).configure({ HTMLAttributes: { style: 'padding: 6px 8px; text-align: left' } });

/** 맞닿은 두 선은 하나로 그려지며, 굵은 쪽이 보인다. */
const thicker = (a: string, b: string) => ((parseFloat(b) || 0) > (parseFloat(a) || 0) ? b : a);

/** prosemirror-tables 1.8.5의 addRow는 가로로 병합된 셀을 지날 때 다음 칸을 빠뜨려 직접 구현한다. */
function addRow(tr: Transaction, { map, tableStart, table }: TableRect, row: number, height: number | null) {
  const types = tableNodeTypes(table.type.schema);
  // 제목 행 옆에는 보통 행을 넣는다.
  let ref: number | null = row > 0 ? row - 1 : 0;
  if (rowIsHeader(map, table, ref)) ref = row === 0 || row === map.height ? null : row;
  const cells: Node[] = [];
  for (let col = 0; col < map.width; col++) {
    const pos = map.map[row * map.width + col];
    if (row > 0 && row < map.height && pos === map.map[(row - 1) * map.width + col]) {
      const { attrs } = table.nodeAt(pos)!;
      tr.setNodeMarkup(tableStart + pos, null, { ...attrs, rowspan: attrs.rowspan + 1 });
      col += attrs.colspan - 1;
    } else {
      const type = ref === null ? types.cell : table.nodeAt(map.map[ref * map.width + col])!.type;
      cells.push(type.createAndFill()!);
    }
  }
  let pos = tableStart;
  for (let i = 0; i < row; i++) pos += table.child(i).nodeSize;
  tr.insert(pos, types.row.create({ height }, cells));
}

/** 행이나 열을 넣고, 새 셀이 주변의 테두리를 이어받게 한다. */
function insertLine(state: EditorState, tr: Transaction, axis: 'row' | 'column', side: 'before' | 'after') {
  const rect = selectedRect(state);
  const { map, table, tableStart } = rect;
  const isRow = axis === 'row';
  const [start, end] = isRow ? [rect.top, rect.bottom] : [rect.left, rect.right];
  const at = side === 'before' ? start : end;
  const near = side === 'before' ? start : end - 1;
  if (isRow) addRow(tr, rect, at, table.child(near).attrs.height); // 옆 행과 같은 높이로 넣는다
  else addColumn(tr, rect, at);
  // 추적 중에는 테두리 변경까지 기록에 남아 번거로우므로 행과 열만 추가한다.
  if (isSuggestChangesEnabled(state)) return;

  // 아래는 행 기준으로 적었다. 열이면 가로와 세로를 바꿔 읽는다.
  const [top, right, bottom, left]: Side[] = isRow ? ['top', 'right', 'bottom', 'left'] : ['left', 'bottom', 'right', 'top'];
  const [height, width] = isRow ? [map.height, map.width] : [map.width, map.height];
  const cellAt = (m: TableMap, line: number, i: number) => m.map[isRow ? line * m.width + i : i * m.width + line];
  const border = (pos: number, s: Side): string => (table.nodeAt(pos)!.attrs.borders ?? defaults())[s];
  /** 두 칸 사이의 선. 병합되어 선이 없으면 null */
  const between = (a: number | null, b: number | null, sideA: Side, sideB: Side) => {
    if (a === b) return null;
    if (a === null) return border(b!, sideB);
    return b === null ? border(a, sideA) : thicker(border(a, sideA), border(b, sideB));
  };
  const horizontal = (line: number, i: number) =>
    between(line > 0 ? cellAt(map, line - 1, i) : null, line < height ? cellAt(map, line, i) : null, bottom, top);
  const vertical = (line: number, i: number) =>
    between(i > 0 ? cellAt(map, line, i - 1) : null, i < width ? cellAt(map, line, i) : null, right, left);
  /** from에서 가까운 줄부터 찾는다. */
  const nearest = (from: number, first: number, last: number, find: (line: number) => string | null) => {
    for (let d = 0; d <= height; d++) {
      for (const line of [from - d, from + d]) {
        const value = line >= first && line <= last ? find(line) : null;
        if (value) return value;
      }
    }
    return null;
  };

  const next: Node = tr.doc.nodeAt(tableStart - 1)!;
  const nextMap = TableMap.get(next);
  const changes = new Map<number, Partial<Borders>>();
  const set = (pos: number, value: Partial<Borders>) => changes.set(pos, { ...changes.get(pos), ...value });
  const edge = at === 0 || at === height;
  for (let i = 0; i < width; i++) {
    const outer = horizontal(at, i);
    if (!outer) continue; // 병합된 셀이 늘어난 자리
    // 표 끝에 넣으면 바깥 선은 새 셀로 옮기고, 원래 끝이던 자리에는 안쪽 선을 긋는다.
    const inner = edge ? (nearest(at, 1, height - 1, (line) => horizontal(line, i)) ?? outer) : outer;
    set(cellAt(nextMap, at, i), {
      [top]: at === 0 ? outer : inner,
      [bottom]: at === 0 ? inner : outer,
      [left]: nearest(near, 0, height - 1, (line) => vertical(line, i)) ?? DEFAULT_LINE,
      [right]: nearest(near, 0, height - 1, (line) => vertical(line, i + 1)) ?? DEFAULT_LINE,
    });
    if (edge) set(cellAt(nextMap, at === 0 ? 1 : at - 1, i), { [at === 0 ? top : bottom]: inner });
  }
  for (const [pos, sides] of changes) {
    const current: Borders | null = next.nodeAt(pos)!.attrs.borders;
    const value = normalize({ ...(current ?? defaults()), ...sides });
    if (value || current) tr.setNodeAttribute(tableStart + pos, 'borders', value);
  }
}

export const lineCss = (line: BorderLine | null) => (line ? `${line.style === 'double' ? 3 : line.width}px ${line.style} ${line.color}` : 'none');

/** 선택한 셀에서 mode에 해당하는 선 */
function edgesOf({ map, left, right, top, bottom }: TableRect, mode: BorderMode): CellEdge[] {
  const edges: CellEdge[] = [];
  for (const pos of map.cellsInRect({ left, right, top, bottom })) {
    const cell = map.findCell(pos);
    const outer = { top: cell.top === top, right: cell.right === right, bottom: cell.bottom === bottom, left: cell.left === left };
    for (const side of SIDES) {
      const isRow = side === 'top' || side === 'bottom';
      const wanted = {
        all: true, none: true, outer: outer[side], inner: !outer[side], horizontal: isRow && !outer[side], vertical: !isRow && !outer[side],
        top: false, bottom: false, left: false, right: false, [side]: outer[side],
      }[mode];
      if (wanted) edges.push({ pos, side });
    }
  }
  return edges;
}

/** edges의 pos는 표 안에서의 위치다. area를 주면 그 범위 안의 이웃 셀까지, 없으면 셀의 변보다 길지 않은 이웃 셀만 함께 바꾼다. */
export function setEdges(tr: Transaction, tableStart: number, table: Node, edges: CellEdge[], value: string, area?: TableRect) {
  const map = TableMap.get(table);
  const changes = new Map<number, Partial<Borders>>();
  const set = (pos: number, side: Side) => changes.set(pos, { ...changes.get(pos), [side]: value });
  for (const { pos, side } of edges) {
    set(pos, side);
    // 맞닿은 두 셀의 테두리는 하나로 그려지므로, 이웃 셀도 같은 변을 바꿔야 한다.
    const cell = map.findCell(pos);
    const rect = area ?? cell;
    const isRow = side === 'top' || side === 'bottom';
    const line = { top: cell.top - 1, bottom: cell.bottom, left: cell.left - 1, right: cell.right }[side];
    if (line < 0 || line >= (isRow ? map.height : map.width)) continue;
    const [from, to] = isRow ? [cell.left, cell.right] : [cell.top, cell.bottom];
    for (let i = from; i < to; i++) {
      const next = map.map[isRow ? line * map.width + i : i * map.width + line];
      const other = map.findCell(next);
      // 더 긴 이웃은 바꾸면 고르지 않은 부분까지 변하므로 그대로 둔다.
      const inside = isRow ? other.left >= rect.left && other.right <= rect.right : other.top >= rect.top && other.bottom <= rect.bottom;
      if (inside) set(next, ({ top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const)[side]);
    }
  }
  for (const [pos, sides] of changes) {
    const current: Borders | null = table.nodeAt(pos)!.attrs.borders;
    const next = normalize({ ...(current ?? defaults()), ...sides });
    if (next || current) tr.setNodeAttribute(tableStart + pos, 'borders', next);
  }
}

/** 저장했다가 불러오면 #rrggbb가 rgb()로 바뀌므로 비교할 때 맞춘다. */
const comparable = (value: string) =>
  value.toLowerCase().replace(/rgb\((\d+), ?(\d+), ?(\d+)\)/, (_, ...rgb) => `#${rgb.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`);

/** 선택한 셀의 해당 선이 모두 line과 같은지. 해당하는 선이 없으면 null */
export function hasCellBorders(state: EditorState, mode: BorderMode, line: BorderLine | null): boolean | null {
  if (!isInTable(state)) return null;
  const rect = selectedRect(state);
  const edges = edgesOf(rect, mode);
  if (!edges.length) return null;
  const value = comparable(lineCss(line));
  return edges.every(({ pos, side }) => comparable((rect.table.nodeAt(pos)!.attrs.borders ?? defaults())[side]) === value);
}

const insertCommand = (axis: 'row' | 'column', side: 'before' | 'after') => () =>
  ({ state, tr, dispatch }: { state: EditorState; tr: Transaction; dispatch?: unknown }) => {
    if (!isInTable(state)) return false;
    if (dispatch) insertLine(state, tr, axis, side);
    return true;
  };

/** 엔진은 여러 셀을 선택해도 마지막 셀만 목록으로 바꾸므로, 셀마다 따로 바꾼다. */
const listCommand = (name: 'bulletList' | 'orderedList') => () =>
  ({ state, tr, dispatch, commands }: CommandProps) => {
    const { selection } = tr;
    const toggle = () => commands.toggleList(name, 'listItem');
    if (!(selection instanceof CellSelection)) return toggle();
    const cells: { node: Node; pos: number }[] = [];
    selection.forEachCell((node, pos) => cells.push({ node, pos }));
    const isList = ({ node }: { node: Node }) => node.children.every((child) => child.type.name === name);
    // 모두 목록이면 풀고, 섞여 있으면 모두 목록으로 맞춘다.
    const targets = cells.every(isList) ? cells : cells.filter((cell) => !isList(cell));
    if (!dispatch) return true;
    const start = tr.mapping.maps.length;
    for (const { node, pos } of targets.reverse()) {
      tr.setSelection(TextSelection.between(tr.doc.resolve(pos + 1), tr.doc.resolve(pos + node.nodeSize - 1)));
      void state.tr; // 이때 엔진이 명령에 넘기는 상태의 선택과 문서가 새로 고쳐진다
      toggle();
    }
    const now = (pos: number) => tr.mapping.slice(start).map(pos, -1);
    tr.setSelection(CellSelection.create(tr.doc, now(selection.$anchorCell.pos), now(selection.$headCell.pos)));
    return true;
  };

export const CellCommands = Extension.create({
  name: 'officeCells',
  // 표 확장보다 나중에 등록되어 행과 열 추가 명령을 대신한다.
  priority: 50,
  addCommands() {
    return {
      toggleBulletList: listCommand('bulletList'),
      toggleOrderedList: listCommand('orderedList'),
      // 셀에서 시작해 셀 밖까지 선택하면 엔진이 서로 다른 두 셀을 섞어 나누므로, 시작한 셀만 나눈다.
      splitCell:
        () =>
        ({ state, tr, dispatch }) => {
          const { $from, $to } = tr.selection;
          if (!(tr.selection instanceof CellSelection) && cellAround($from)?.pos !== cellAround($to)?.pos) {
            tr.setSelection(TextSelection.near($from));
            void state.tr; // 엔진에 넘기는 상태의 선택이 새로 고쳐진다
          }
          return splitCell(state, dispatch);
        },
      addRowBefore: insertCommand('row', 'before'),
      addRowAfter: insertCommand('row', 'after'),
      addColumnBefore: insertCommand('column', 'before'),
      addColumnAfter: insertCommand('column', 'after'),
      setCellBackground:
        (color) =>
        ({ state, tr, dispatch }) => {
          if (!isInTable(state)) return false;
          if (!dispatch) return true;
          const { map, table, tableStart, ...rect } = selectedRect(state);
          for (const pos of map.cellsInRect(rect)) {
            const { attrs } = table.nodeAt(pos)!;
            // 표 스타일이 흰색으로 바꾼 글자가 밝은 배경에서 사라지지 않게 한다.
            tr.setNodeMarkup(tableStart + pos, null, { ...attrs, backgroundColor: color, whiteText: attrs.whiteText && isDark(color) });
          }
          return true;
        },
      setTableStyle:
        (style) =>
        ({ state, tr, dispatch }) => {
          if (!isInTable(state)) return false;
          if (!dispatch) return true;
          const { map, table, tableStart } = selectedRect(state);
          for (const pos of new Set(map.map)) {
            const { borders, ...look } = tableStyleCell(style, map.findCell(pos), map.width, map.height);
            tr.setNodeMarkup(tableStart + pos, null, { ...table.nodeAt(pos)!.attrs, ...look, borders: normalize(borders) });
          }
          return true;
        },
      setCellBorders:
        (mode, line = { width: 1, style: 'solid', color: '#bfbfbf' }) =>
        ({ state, tr, dispatch }) => {
          if (!isInTable(state)) return false;
          if (!dispatch) return true;
          const rect = selectedRect(state);
          setEdges(tr, rect.tableStart, rect.table, edgesOf(rect, mode), lineCss(mode === 'none' ? null : line), rect);
          return true;
        },
      setCellEdges:
        (edges, line) =>
        ({ tr, dispatch }) => {
          const tables = new Map<number, { table: Node; edges: CellEdge[] }>();
          for (const { pos, side } of edges) {
            const $cell = tr.doc.resolve(pos);
            if (!/^table(Cell|Header)$/.test($cell.nodeAfter?.type.name ?? '')) return false;
            const start = $cell.start(-1);
            if (!tables.has(start)) tables.set(start, { table: $cell.node(-1), edges: [] });
            tables.get(start)!.edges.push({ pos: pos - start, side });
          }
          if (!tables.size) return false;
          if (!dispatch) return true;
          for (const [start, { table, edges }] of tables) setEdges(tr, start, table, edges, lineCss(line));
          closeHistory(tr); // 한 번 그은 선마다 따로 실행 취소한다
          return true;
        },
    };
  },
});
