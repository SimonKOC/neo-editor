import { TableRow } from '@tiptap/extension-table';
import type { EditorState } from '@tiptap/pm/state';
import { isInTable, selectedRect } from '@tiptap/pm/tables';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    officeRow: {
      /** 행 높이(px). null이면 내용에 맞춘다. pos를 주면 그 행만, 없으면 선택한 행을 모두 바꾼다. */
      setRowHeight: (height: number | null, pos?: number) => ReturnType;
    };
  }
}

export const MIN_ROW_HEIGHT = 20;
const MAX_ROW_HEIGHT = 2000;

/** 공동 편집이나 저장된 글에서 온 값일 수 있으므로 읽을 때마다 확인한다. */
function toHeight(value: unknown): number | null {
  const height = Math.round(Number(value));
  return height > 0 ? Math.min(MAX_ROW_HEIGHT, Math.max(MIN_ROW_HEIGHT, height)) : null;
}

function readHeight(el: HTMLElement): number | null {
  const [, size, unit] = /^\s*(\d*\.?\d+)(px|pt)?\s*$/i.exec(el.style.height || el.getAttribute('height') || '') ?? [];
  return toHeight(Number(size ?? 0) * (unit?.toLowerCase() === 'pt' ? 4 / 3 : 1));
}

function selectedRows(state: EditorState): number[] {
  if (!isInTable(state)) return [];
  const { table, tableStart, top, bottom } = selectedRect(state);
  const rows: number[] = [];
  table.forEach((_row, offset, index) => {
    if (index >= top && index < bottom) rows.push(tableStart + offset);
  });
  return rows;
}

/** 선택한 행의 높이. 정하지 않았거나 서로 다르면 null */
export function rowHeight(state: EditorState): number | null {
  const heights = new Set(selectedRows(state).map((pos) => state.doc.nodeAt(pos)!.attrs.height));
  return heights.size === 1 ? toHeight([...heights][0]) : null;
}

export const Row = TableRow.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      // 표의 행은 높이를 정해도 내용이 더 크면 늘어난다. 그래서 최소 높이로 동작한다.
      height: {
        default: null,
        parseHTML: readHeight,
        renderHTML: (attrs) => (toHeight(attrs.height) ? { style: `height: ${toHeight(attrs.height)}px` } : {}),
      },
    };
  },
  addCommands() {
    return {
      setRowHeight:
        (height, pos) =>
        ({ state, tr, dispatch }) => {
          const rows = pos === undefined ? selectedRows(state) : [pos];
          if (!rows.length || rows.some((at) => tr.doc.nodeAt(at)?.type.name !== 'tableRow')) return false;
          if (dispatch) for (const at of rows) tr.setNodeAttribute(at, 'height', toHeight(height));
          return true;
        },
    };
  },
});
