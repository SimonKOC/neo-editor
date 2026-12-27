import type { BorderLine, CellEdge, EditorCore } from '@neo-editor/core';

export type PenMode = 'draw' | 'erase';
interface Edge {
  cell: HTMLElement;
  side: CellEdge['side'];
}

/** 셀 경계에서 이만큼(px) 안쪽까지 선을 고른 것으로 본다. 열 너비를 끄는 범위(5px)보다 넓어야 한다. */
const REACH = 8;
const OPPOSITE = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const;
const isRow = (side: Edge['side']) => side === 'top' || side === 'bottom';

function cellAt(dom: HTMLElement, x: number, y: number): HTMLElement | null {
  const cell = document.elementFromPoint(x, y)?.closest<HTMLElement>('td, th');
  return cell && dom.contains(cell) ? cell : null;
}

/** 두 셀이 맞닿은 선이면 긴 쪽 셀의 선을 고른다. 병합된 셀의 선은 일부만 바꿀 수 없다. */
function longer({ cell, side }: Edge, dom: HTMLElement, x: number, y: number): Edge {
  const box = cell.getBoundingClientRect();
  const row = isRow(side);
  const outside = side === 'top' || side === 'left' ? -4 : 4;
  const other = row
    ? cellAt(dom, Math.min(Math.max(x, box.left + 2), box.right - 2), box[side] + outside)
    : cellAt(dom, box[side] + outside, Math.min(Math.max(y, box.top + 2), box.bottom - 2));
  if (!other || other === cell || other.closest('table') !== cell.closest('table')) return { cell, side };
  const size = row ? 'width' : 'height';
  return other.getBoundingClientRect()[size] > box[size] + 2 ? { cell: other, side: OPPOSITE[side] } : { cell, side };
}

/** 마우스에서 가장 가까운 셀 경계. row를 주면 그 방향의 선을 먼저 찾아, 선을 따라 끌 때 엇갈린 선이 섞이지 않는다. */
function edgeAt(dom: HTMLElement, x: number, y: number, row?: boolean): Edge | null {
  // 표의 바깥 선은 표 밖에서도 고를 수 있다.
  let cell: HTMLElement | null = null;
  for (const [dx, dy] of [[0, 0], [-6, 0], [6, 0], [0, -6], [0, 6]]) cell ??= cellAt(dom, x + dx, y + dy);
  if (!cell) return null;
  const box = cell.getBoundingClientRect();
  const near = (['top', 'bottom', 'left', 'right'] as const)
    .map((side) => ({ side, distance: Math.abs((isRow(side) ? y : x) - box[side]) }))
    .filter(({ distance }) => distance <= REACH)
    .sort((a, b) => Number(isRow(b.side) === row) - Number(isRow(a.side) === row) || a.distance - b.distance)[0];
  return near ? longer({ cell, side: near.side }, dom, x, y) : null;
}

/** 표의 선을 누르거나 끌어서 긋고 지우는 도구 */
export function createBorderPen(core: EditorCore, line: BorderLine, onChange: () => void) {
  const { view } = core.engine;
  const dom = view.dom as HTMLElement;
  const overlay = document.createElement('div');
  overlay.className = 'oe-pen-overlay';
  let mode: PenMode | null = null;
  /** 끄는 동안 지나간 선. 끌고 있지 않으면 null */
  let stroke: Edge[] | null = null;
  let last = { x: 0, y: 0 };
  let row: boolean | undefined;
  let handled = false;

  const root = () => dom.closest<HTMLElement>('.oe-root');
  const isOn = () => mode !== null && core.engine.isEditable;

  function show(edges: Edge[]) {
    const base = overlay.getBoundingClientRect();
    overlay.replaceChildren(
      ...edges.map(({ cell, side }) => {
        const box = cell.getBoundingClientRect();
        const mark = document.createElement('i');
        const size = mode === 'erase' ? 3 : Math.max(line.width, 2);
        mark.style.cssText = isRow(side)
          ? `left:${box.left - base.left}px;top:${box[side] - base.top - size / 2}px;width:${box.width}px;height:${size}px`
          : `left:${box[side] - base.left - size / 2}px;top:${box.top - base.top}px;width:${size}px;height:${box.height}px`;
        if (mode === 'draw') mark.style.backgroundColor = line.color;
        return mark;
      }),
    );
  }

  function add(edge: Edge | null) {
    if (!edge || !stroke) return;
    row = isRow(edge.side);
    if (!stroke.some(({ cell, side }) => cell === edge.cell && side === edge.side)) stroke.push(edge);
  }

  const swallow = (event: Event) => {
    event.preventDefault();
    event.stopImmediatePropagation(); // 셀 선택과 열 너비 조절이 같이 시작되지 않게 한다
  };
  const onDown = (event: MouseEvent) => {
    handled = false;
    if (!isOn() || event.button !== 0) return;
    const edge = edgeAt(dom, event.clientX, event.clientY);
    if (!edge) return; // 선에서 먼 곳은 평소처럼 커서를 옮긴다
    swallow(event);
    handled = true;
    stroke = [];
    last = { x: event.clientX, y: event.clientY };
    add(edge);
    show(stroke);
  };
  const onHover = (event: MouseEvent) => {
    if (!isOn() || stroke || event.buttons) return;
    const edge = edgeAt(dom, event.clientX, event.clientY);
    show(edge ? [edge] : []);
    if (edge) swallow(event);
  };
  const onDrag = (event: MouseEvent) => {
    if (!stroke) return;
    event.preventDefault();
    // 빨리 끌면 이벤트가 드문드문 오므로 사이를 채운다.
    const [dx, dy] = [event.clientX - last.x, event.clientY - last.y];
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 6));
    for (let i = 1; i <= steps; i++) add(edgeAt(dom, last.x + (dx * i) / steps, last.y + (dy * i) / steps, row));
    last = { x: event.clientX, y: event.clientY };
    show(stroke);
  };
  const onUp = () => {
    if (!stroke) return;
    const edges = stroke
      .filter(({ cell }) => dom.contains(cell))
      .map(({ cell, side }): CellEdge => ({ pos: view.posAtDOM(cell, 0) - 1, side }));
    stroke = null;
    row = undefined;
    show([]);
    if (isOn() && edges.length) core.engine.commands.setCellEdges(edges, mode === 'draw' ? line : null);
  };
  const onLeave = () => {
    if (!stroke) show([]);
  };
  const onClick = (event: MouseEvent) => {
    if (handled) swallow(event);
    handled = false;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    // 열린 패널이 있으면 패널부터 닫는다.
    if (event.key !== 'Escape' || !mode || root()?.querySelector('.oe-panel:not([hidden])')) return;
    event.preventDefault();
    event.stopPropagation();
    set(null);
  };

  dom.addEventListener('mousedown', onDown, true);
  dom.addEventListener('mousemove', onHover, true);
  dom.addEventListener('mouseleave', onLeave);
  dom.addEventListener('click', onClick, true);
  document.addEventListener('mousemove', onDrag);
  document.addEventListener('mouseup', onUp);
  document.addEventListener('keydown', onKeyDown, true);

  function set(next: PenMode | null) {
    if (next === mode) return;
    mode = next;
    stroke = null;
    row = undefined;
    show([]);
    if (mode) root()?.append(overlay);
    else overlay.remove();
    root()?.classList.toggle('oe-pen', !!mode);
    onChange();
  }

  return {
    mode: () => mode,
    set,
    destroy() {
      overlay.remove();
      dom.removeEventListener('mousedown', onDown, true);
      dom.removeEventListener('mousemove', onHover, true);
      dom.removeEventListener('mouseleave', onLeave);
      dom.removeEventListener('click', onClick, true);
      document.removeEventListener('mousemove', onDrag);
      document.removeEventListener('mouseup', onUp);
      document.removeEventListener('keydown', onKeyDown, true);
    },
  };
}
