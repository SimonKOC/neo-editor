import { MIN_ROW_HEIGHT, type EditorCore } from '@neo-editor/core';

/** 행의 아래 선에서 이만큼(px)까지 선을 잡은 것으로 본다. */
const REACH = 4;
/** 열 너비를 끄는 범위 */
const COLUMN_REACH = 5;

/** 표의 가로선을 끌어 행 높이를 바꾸고, 두 번 누르면 내용에 맞춘다. 놓기 전까지는 놓일 자리만 선으로 보여준다. */
export function createRowResize(core: EditorCore) {
  const { view } = core.engine;
  const dom = view.dom as HTMLElement;
  const guide = document.createElement('div');
  guide.className = 'oe-row-guide';
  let drag: { row: HTMLElement; top: number; from: number; y: number } | null = null;
  const root = () => dom.closest<HTMLElement>('.oe-root');

  /** 가리킨 선의 위쪽 행 */
  function rowAt(x: number, y: number): HTMLTableRowElement | null {
    if (!core.engine.isEditable || root()?.classList.contains('oe-pen')) return null;
    // 표의 맨 아래 선은 표 밖에서도 잡을 수 있다.
    for (const [at, below] of [[y, true], [y - REACH, false]] as const) {
      const cell = document.elementFromPoint(x, at)?.closest<HTMLTableCellElement>('td, th');
      const table = cell?.closest('table');
      if (!cell || !table || !dom.contains(cell)) continue;
      const box = cell.getBoundingClientRect();
      if (x - box.left < COLUMN_REACH || box.right - x < COLUMN_REACH) return null;
      const row = cell.parentElement as HTMLTableRowElement;
      if (Math.abs(y - box.bottom) <= REACH) return table.rows[row.rowIndex + cell.rowSpan - 1] ?? null;
      if (below && y - box.top <= REACH && row.rowIndex > 0) return table.rows[row.rowIndex - 1];
    }
    return null;
  }

  const hover = (on: boolean) => root()?.classList.toggle('oe-row-resizing', on);
  const set = (row: HTMLElement, height: number | null) => {
    if (dom.contains(row)) core.engine.commands.setRowHeight(height, view.posAtDOM(row, 0) - 1);
  };
  const place = (y: number) => {
    const base = root()!;
    const box = base.getBoundingClientRect();
    const table = drag!.row.closest('table')!.getBoundingClientRect();
    const area = dom.parentElement!.getBoundingClientRect();
    const [left, right] = [Math.max(table.left, area.left), Math.min(table.right, area.right)];
    guide.style.cssText = `left:${left - box.left - base.clientLeft}px;top:${y - box.top - base.clientTop - 1}px;width:${right - left}px`;
  };

  const onDown = (event: MouseEvent) => {
    const row = event.button === 0 ? rowAt(event.clientX, event.clientY) : null;
    if (!row) return;
    event.preventDefault();
    event.stopImmediatePropagation(); // 셀 선택이 같이 시작되지 않게 한다
    if (event.detail === 2) {
      set(row, null);
      return;
    }
    const box = row.getBoundingClientRect();
    drag = { row, top: box.top, from: box.bottom, y: box.bottom };
  };
  const onHover = (event: MouseEvent) => {
    if (!drag && !event.buttons) hover(!!rowAt(event.clientX, event.clientY));
  };
  const onMove = (event: MouseEvent) => {
    if (!drag) return;
    event.preventDefault();
    drag.y = Math.max(drag.top + MIN_ROW_HEIGHT, event.clientY);
    if (!guide.isConnected && Math.abs(drag.y - drag.from) > 2) root()?.append(guide);
    if (guide.isConnected) place(drag.y);
  };
  const stop = () => {
    drag = null;
    guide.remove();
    hover(false);
  };
  const onUp = () => {
    if (!drag) return;
    const { row, top, y } = drag;
    const moved = guide.isConnected;
    stop();
    if (moved) set(row, Math.round(y - top));
  };
  const onLeave = () => {
    if (!drag) hover(false);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !drag) return;
    event.preventDefault();
    event.stopPropagation();
    stop();
  };
  dom.addEventListener('mousedown', onDown, true);
  dom.addEventListener('mousemove', onHover);
  dom.addEventListener('mouseleave', onLeave);
  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onUp);
  document.addEventListener('keydown', onKeyDown, true);

  return () => {
    stop();
    dom.removeEventListener('mousedown', onDown, true);
    dom.removeEventListener('mousemove', onHover);
    dom.removeEventListener('mouseleave', onLeave);
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
    document.removeEventListener('keydown', onKeyDown, true);
  };
}
