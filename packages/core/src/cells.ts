import { Extension, getStyleProperty, type CommandProps } from '@tiptap/core';
import { TableCell, TableHeader } from '@tiptap/extension-table';
import type { Node } from '@tiptap/pm/model';
import { TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { addColumn, CellSelection, isInTable, rowIsHeader, selectedRect, TableMap, tableNodeTypes, type TableRect } from '@tiptap/pm/tables';
import { safeCss } from './safe-css';
import { isSuggestChangesEnabled } from './track';

export type BorderMode = 'all' | 'outer' | 'inner' | 'none';
export interface BorderLine {
  width: 1 | 2 | 3;
  style: 'solid' | 'dashed' | 'dotted';
  color: string;
}
/** 표 전체에 입히는 모양. 글자색은 바꾸지 않는다. */
export interface TableStyle {
  /** 선 색 */
  line: string;
  /** 첫 행의 배경 */
  header?: string;
  /** 한 행씩 건너 칠하는 배경 */
  band?: string;
  /** 있으면 가로선만 긋고, 표의 위아래와 첫 행 아래에 이 색을 쓴다. */
  rule?: string;
}
export const TABLE_STYLES = {
  plain: { line: '#bfbfbf' },
  blue: { line: '#9fc5f0', header: '#dbe9f9' },
  green: { line: '#a5dfc6', header: '#dcf3ea' },
  orange: { line: '#f9cb9c', header: '#fdebd9' },
  striped: { line: '#c9ced6', header: '#e3e6ea', band: '#f5f6f8' },
  lines: { line: '#d9d9d9', rule: '#404040' },
} satisfies Record<string, TableStyle>;
type Side = 'top' | 'right' | 'bottom' | 'left';
type Borders = Record<Side, string>;

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    officeCells: {
      /** 선택한 셀(없으면 현재 셀)의 테두리를 바꾼다. */
      setCellBorders: (mode: BorderMode, line?: BorderLine) => ReturnType;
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
function addRow(tr: Transaction, { map, tableStart, table }: TableRect, row: number) {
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
  tr.insert(pos, types.row.create(null, cells));
}

/** 행이나 열을 넣고, 새 셀이 주변의 테두리를 이어받게 한다. */
function insertLine(state: EditorState, tr: Transaction, axis: 'row' | 'column', side: 'before' | 'after') {
  const rect = selectedRect(state);
  const { map, table, tableStart } = rect;
  const isRow = axis === 'row';
  const [start, end] = isRow ? [rect.top, rect.bottom] : [rect.left, rect.right];
  const at = side === 'before' ? start : end;
  const near = side === 'before' ? start : end - 1;
  (isRow ? addRow : addColumn)(tr, rect, at);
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
      addRowBefore: insertCommand('row', 'before'),
      addRowAfter: insertCommand('row', 'after'),
      addColumnBefore: insertCommand('column', 'before'),
      addColumnAfter: insertCommand('column', 'after'),
      setTableStyle:
        ({ line, header, band, rule }) =>
        ({ state, tr, dispatch }) => {
          if (!isInTable(state)) return false;
          if (!dispatch) return true;
          const { map, table, tableStart } = selectedRect(state);
          for (const pos of new Set(map.map)) {
            const cell = map.findCell(pos);
            const horizontal = (at: number) =>
              rule && (at === 0 || at === map.height) ? `2px solid ${rule}` : `1px solid ${rule && at === 1 ? rule : line}`;
            const vertical = rule ? 'none' : `1px solid ${line}`;
            const borders = normalize({ top: horizontal(cell.top), right: vertical, bottom: horizontal(cell.bottom), left: vertical });
            const backgroundColor = (cell.top === 0 ? header : cell.top % 2 === 0 ? band : null) ?? null;
            tr.setNodeMarkup(tableStart + pos, null, { ...table.nodeAt(pos)!.attrs, borders, backgroundColor });
          }
          return true;
        },
      setCellBorders:
        (mode, line = { width: 1, style: 'solid', color: '#bfbfbf' }) =>
        ({ state, tr, dispatch }) => {
          if (!isInTable(state)) return false;
          if (!dispatch) return true;
          const rect = selectedRect(state);
          const { map, table, tableStart } = rect;
          const value = mode === 'none' ? 'none' : `${line.width}px ${line.style} ${line.color}`;
          const changes = new Map<number, Partial<Borders>>();
          const set = (pos: number, side: Side) => changes.set(pos, { ...changes.get(pos), [side]: value });

          for (const pos of map.cellsInRect(rect)) {
            const cell = map.findCell(pos);
            const outer = {
              top: cell.top === rect.top,
              right: cell.right === rect.right,
              bottom: cell.bottom === rect.bottom,
              left: cell.left === rect.left,
            };
            for (const side of SIDES) {
              if (mode === 'outer' && !outer[side]) continue;
              if (mode === 'inner' && outer[side]) continue;
              set(pos, side);
              if (outer[side]) setNeighbours(cell, side);
            }
          }

          // 맞닿은 두 셀의 테두리는 하나로 그려지므로, 선택 밖의 이웃 셀도 같은 변을 바꿔야 한다.
          function setNeighbours(cell: ReturnType<typeof map.findCell>, side: Side) {
            const vertical = side === 'top' || side === 'bottom';
            const line = { top: cell.top - 1, bottom: cell.bottom, left: cell.left - 1, right: cell.right }[side];
            if (line < 0 || line >= (vertical ? map.height : map.width)) return;
            const [from, to] = vertical ? [cell.left, cell.right] : [cell.top, cell.bottom];
            for (let i = from; i < to; i++) {
              const pos = map.map[vertical ? line * map.width + i : i * map.width + line];
              const other = map.findCell(pos);
              // 선택 범위보다 긴 이웃은 바꾸면 선택하지 않은 부분까지 변하므로 그대로 둔다.
              const inside = vertical
                ? other.left >= rect.left && other.right <= rect.right
                : other.top >= rect.top && other.bottom <= rect.bottom;
              if (inside) set(pos, ({ top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const)[side]);
            }
          }

          for (const [pos, sides] of changes) {
            const current = table.nodeAt(pos)!.attrs.borders ?? defaults();
            tr.setNodeAttribute(tableStart + pos, 'borders', normalize({ ...current, ...sides }));
          }
          return true;
        },
    };
  },
});
