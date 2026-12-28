import { Table, TableView } from '@tiptap/extension-table';
import type { DOMOutputSpec } from '@tiptap/pm/model';
import { isInTable, selectedRect } from '@tiptap/pm/tables';
import { moveLines, type MoveDirection } from './table-order';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    officeTable: {
      /** 표를 본문의 왼쪽, 가운데, 오른쪽에 둔다. */
      setTableAlign: (align: TableAlign) => ReturnType;
      /** 선택한 행이나 열을 옆 줄과 바꾼다. */
      moveTableLine: (direction: MoveDirection) => ReturnType;
    };
  }
}

export type TableAlign = 'left' | 'center' | 'right';

/** 공동 편집이나 저장된 글에서 온 값일 수 있으므로 그릴 때마다 확인한다. */
const MARGIN: Record<string, string> = { center: 'margin-left: auto; margin-right: auto', right: 'margin-left: auto; margin-right: 0' };
const marginOf = (align: unknown) => (typeof align === 'string' && Object.hasOwn(MARGIN, align) ? MARGIN[align] : '');

function readAlign(table: HTMLElement): string | null {
  const { marginLeft, marginRight } = table.style;
  if (marginLeft === 'auto') return marginRight === 'auto' ? 'center' : 'right';
  const align = (table.getAttribute('align') ?? table.parentElement?.closest('div[align]:not(td *, th *)')?.getAttribute('align') ?? '').toLowerCase();
  return marginOf(align) ? align : null;
}

class AlignedTableView extends TableView {
  constructor(...args: ConstructorParameters<typeof TableView>) {
    super(...args);
    this.table.style.cssText += `;${marginOf(args[0].attrs.align)}`;
  }
}

export const OfficeTable = Table.extend({
  addOptions() {
    return { ...this.parent!(), View: AlignedTableView as any };
  },
  addAttributes() {
    return { ...this.parent?.(), align: { default: null, parseHTML: readAlign, rendered: false } };
  },
  renderHTML(props) {
    const [tag, attrs, ...rest] = this.parent!(props) as unknown as any[];
    const style = [String(attrs.style ?? '').replace(/;\s*$/, ''), marginOf(props.node.attrs.align)].filter(Boolean).join('; ');
    return [tag, { ...attrs, style }, ...rest] as unknown as DOMOutputSpec;
  },
  addCommands() {
    return {
      ...this.parent?.(),
      setTableAlign:
        (align) =>
        ({ state, tr, dispatch }) => {
          if (!isInTable(state)) return false;
          if (dispatch) tr.setNodeAttribute(selectedRect(state).tableStart - 1, 'align', marginOf(align) ? align : null);
          return true;
        },
      moveTableLine:
        (direction) =>
        ({ state, tr, dispatch }) =>
          moveLines(state, direction, dispatch ? tr.scrollIntoView() : undefined),
    };
  },
  addKeyboardShortcuts() {
    // 옮길 수 없는 끝에서도 글자가 선택되지 않게 표 안에서는 늘 키를 가져간다.
    const move = (direction: MoveDirection) => () => isInTable(this.editor.state) && (this.editor.commands.moveTableLine(direction), true);
    return {
      ...this.parent?.(),
      'Alt-Shift-ArrowUp': move('up'),
      'Alt-Shift-ArrowDown': move('down'),
      'Alt-Shift-ArrowLeft': move('left'),
      'Alt-Shift-ArrowRight': move('right'),
    };
  },
});
