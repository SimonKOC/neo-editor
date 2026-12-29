/** 손가락으로 쓰는 기기인지. 마우스와 터치를 함께 쓰는 노트북은 마우스로 본다. */
export const isTouch = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** 손가락은 마우스만큼 정확하지 않으므로 누른 곳의 양옆도 찾아본다. */
const PROBES = [0, -6, 6, -11, 11];
/** 선 그리기는 가로선도 찾는다. 낮은 행의 가운데가 선으로 잡히지 않게 위아래는 조금만 본다. */
const PEN_PROBES = [...PROBES.map((dx) => [dx, 0]), [0, -6], [0, 6]];

const fire = (type: string, target: EventTarget, x: number, y: number, buttons = type === 'mouseup' ? 0 : 1) =>
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, buttons }));

/**
 * 표의 세로선 끌기와 선 그리기는 마우스 이벤트로 만들어져 있어, 손가락으로 끄는 동작을 마우스로 바꿔 전한다.
 * 글을 스크롤하는 동작을 막지 않도록, 표의 선에서 시작해 옆으로 끌 때만 바꾼다.
 */
export function createTouchDrag(dom: HTMLElement): () => void {
  let start: { x: number; y: number } | null = null;
  /** 끄는 동안 손가락과 선 사이의 거리 */
  let shift: { x: number; y: number } | null = null;
  const pen = () => !!dom.closest('.oe-pen');
  const at = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y);
    return el && dom.contains(el) ? el : null;
  };

  function grab({ x, y }: { x: number; y: number }): boolean {
    // 선 그리기는 셀 안 어디서나 시작할 수 있으므로, 가까운 선을 먼저 찾고 없을 때만 누른 곳에서 시작한다.
    if (pen()) {
      const isEdge = ([dx, dy]: number[]) => {
        const target = at(x + dx, y + dy);
        return !!target?.closest('td, th') && !fire('mousemove', target, x + dx, y + dy, 0); // 누르지 않고 지나가면 가까운 선이 있을 때만 받는다
      };
      const [dx, dy] = PEN_PROBES.find(isEdge) ?? [0, 0];
      const target = at(x + dx, y + dy);
      if (!target || fire('mousedown', target, x + dx, y + dy)) return false;
      shift = { x: dx, y: dy };
      return true;
    }
    for (const dx of PROBES) {
      const target = at(x + dx, y);
      if (!target?.closest('td, th')) continue;
      // 마우스를 올리면 열 너비를 바꿀 선이 정해진다.
      fire('mousemove', target, x + dx, y);
      if (!dom.classList.contains('resize-cursor')) continue;
      if (fire('mousedown', target, x + dx, y)) continue; // 받은 곳이 없으면 취소되지 않는다
      shift = { x: dx, y: 0 };
      return true;
    }
    return false;
  }

  const onStart = (event: TouchEvent) => {
    const touch = event.touches[0];
    start = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
    if (event.touches.length > 1) finish(touch.clientX, touch.clientY);
    // 선 그리기는 누르기만 해도 그어진다.
    if (start && pen() && grab(start)) event.preventDefault();
  };
  const onMove = (event: TouchEvent) => {
    const { clientX: x, clientY: y } = event.touches[0];
    if (!shift && start) {
      const [dx, dy] = [Math.abs(x - start.x), Math.abs(y - start.y)];
      if (Math.max(dx, dy) < 4) return;
      const from = start;
      start = null; // 처음 움직인 방향으로 한 번만 정한다
      if (dx <= dy || !event.cancelable || !grab(from)) return;
    }
    if (!shift) return;
    event.preventDefault();
    fire('mousemove', at(x + shift.x, y + shift.y) ?? document, x + shift.x, y + shift.y);
  };
  function finish(x: number, y: number) {
    if (shift) fire('mouseup', dom, x + shift.x, y + shift.y);
    shift = null;
  }
  const onEnd = (event: TouchEvent) => {
    const { clientX: x, clientY: y } = event.changedTouches[0];
    start = null;
    if (shift) {
      event.preventDefault();
      finish(x, y);
      fire('mouseleave', dom, x, y);
    }
    // 이미지 크기 조절은 손가락을 떼는 것을 듣지 않아 끝나지 않는다.
    if (dom.querySelector('[data-resize-state="true"]')) fire('mouseup', document, x, y);
  };
  const active = { passive: false } as const;
  dom.addEventListener('touchstart', onStart, active);
  dom.addEventListener('touchmove', onMove, active);
  document.addEventListener('touchend', onEnd, active);
  document.addEventListener('touchcancel', onEnd, active);
  return () => {
    dom.removeEventListener('touchstart', onStart);
    dom.removeEventListener('touchmove', onMove);
    document.removeEventListener('touchend', onEnd);
    document.removeEventListener('touchcancel', onEnd);
  };
}
