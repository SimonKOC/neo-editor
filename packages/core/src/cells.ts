import { Extension, getStyleProperty } from '@tiptap/core';
import { TableCell, TableHeader } from '@tiptap/extension-table';
import { isInTable, selectedRect } from '@tiptap/pm/tables';
import { safeCss } from './safe-css';

export type BorderMode = 'all' | 'outer' | 'inner' | 'none';
export interface BorderLine {
  width: 1 | 2 | 3;
  style: 'solid' | 'dashed' | 'dotted';
  color: string;
}
type Side = 'top' | 'right' | 'bottom' | 'left';
type Borders = Record<Side, string>;

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    officeCells: {
      /** 선택한 셀(없으면 현재 셀)의 테두리를 바꾼다. */
      setCellBorders: (mode: BorderMode, line?: BorderLine) => ReturnType;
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

export const CellCommands = Extension.create({
  name: 'officeCells',
  addCommands() {
    return {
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
