/** 끌어서 줄일 수 있는 본문의 최소 높이 */
const SMALLEST = 100;
/** 끌어서 줄일 수 있는 최소 너비 */
const NARROWEST = 280;
const STEP = 20;

interface Options {
  root: HTMLElement;
  label: string;
  /** 지금 보이는 본문, 소스, 미리보기 중 하나 */
  body: () => HTMLElement;
  /** 높이에 툴바와 아래쪽 막대까지 들어가는지 */
  whole: boolean;
  setHeight: (height: number) => void;
  reset: () => void;
}

/** 끌거나 위/아래 화살표로 높이를 바꾸는 손잡이. 두 번 누르면 처음 높이로 돌아간다. */
export function createResizeHandle({ root, label, body, whole, setHeight, reset }: Options): HTMLElement {
  const measure = () => (whole ? root : body()).offsetHeight;
  /** total은 툴바까지 포함한 높이 */
  const resize = (total: number) => {
    const around = root.offsetHeight - body().offsetHeight;
    const inner = Math.max(SMALLEST, Math.round(total - around));
    setHeight(whole ? inner + around : inner);
  };
  return createHandle({ root, label, reset, axis: 'y', smallest: SMALLEST, measure, resize, set: setHeight });
}

interface WidthOptions {
  root: HTMLElement;
  label: string;
  side: 'left' | 'right';
  setWidth: (width: number) => void;
  /** 놓인 자리의 왼쪽 끝에서 떨어진 거리 */
  setLeft: (left: number) => void;
  reset: () => void;
}

/**
 * 끌거나 왼쪽/오른쪽 화살표로 너비를 바꾸는 손잡이. 놓인 자리보다 넓어지지는 않는다.
 * 어느 쪽을 끌든 반대쪽 끝은 움직이지 않는다.
 */
export function createWidthHandle({ root, label, side, setWidth, setLeft, reset }: WidthOptions): HTMLElement {
  const place = () => {
    const { paddingLeft, paddingRight } = getComputedStyle(root.parentElement!);
    const left = parseFloat(getComputedStyle(root).marginLeft) || 0;
    return { left, right: left + root.offsetWidth, room: root.parentElement!.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight) };
  };
  const resize = (total: number) => {
    const { left, right, room } = place();
    const most = side === 'left' ? right : Math.max(NARROWEST, room - left);
    setWidth(Math.min(most, Math.max(NARROWEST, Math.round(total))));
    // 최소/최대 너비에 걸리면 실제 너비만큼만 옮긴다.
    setLeft(side === 'left' ? right - root.offsetWidth : left);
  };
  return createHandle({
    left: side === 'left',
    root,
    label,
    reset,
    axis: 'x',
    smallest: NARROWEST,
    measure: () => root.offsetWidth,
    resize,
    set: setWidth,
  });
}

interface HandleOptions {
  root: HTMLElement;
  label: string;
  axis: 'x' | 'y';
  /** 왼쪽 끝을 끄는 손잡이 */
  left?: boolean;
  smallest: number;
  /** 저장하고 알릴 지금 크기 */
  measure: () => number;
  /** 편집기 전체를 이 크기로 바꾼다. */
  resize: (total: number) => void;
  set: (size: number) => void;
  reset: () => void;
}

function createHandle({ root, label, axis, left: onLeft = false, smallest, measure, resize, set, reset }: HandleOptions): HTMLElement {
  const wide = axis === 'x';
  const el = document.createElement('div');
  const name = onLeft ? 'left' : axis;
  el.className = `oe-resize oe-resize-${axis}${onLeft ? ' oe-resize-left' : ''}`;
  el.tabIndex = 0;
  el.title = label;
  el.setAttribute('role', 'separator');
  el.setAttribute('aria-orientation', wide ? 'vertical' : 'horizontal');
  el.setAttribute('aria-label', label);
  el.setAttribute('aria-valuemin', String(smallest));
  // 내용이 늘거나 화면을 바꿔서 달라진 크기도 화면 낭독기에 알린다.
  el.setAttribute('aria-valuenow', String(smallest));
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => el.setAttribute('aria-valuenow', String(measure()))).observe(root);
  // 최소/최대 크기는 CSS가 적용하므로, 끝나면 실제 크기로 맞춘다.
  const settle = () => set(measure());

  let grab: number | null = null;
  let moved = false;
  el.onpointerdown = (event) => {
    if (event.button !== 0) return;
    el.setPointerCapture(event.pointerId);
    // 글이 길면 아래쪽 막대가 화면에 붙어 있으므로, 실제 끝이 아니라 보이는 끝을 기준으로 한다.
    const footer = el.parentElement!.getBoundingClientRect();
    if (onLeft) grab = event.clientX - root.getBoundingClientRect().left;
    else grab = wide ? event.clientX - footer.right - root.clientLeft : event.clientY - footer.bottom - root.clientTop; // 테두리 두께만큼 더한다
    moved = false;
  };
  el.onpointermove = (event) => {
    if (grab === null || (!moved && !(wide ? event.movementX : event.movementY))) return;
    moved = true;
    root.classList.add('oe-resizing', `oe-resizing-${name}`);
    const { left, right, top } = root.getBoundingClientRect();
    if (onLeft) resize(right - (event.clientX - grab));
    else resize(wide ? event.clientX - grab - left : event.clientY - grab - top);
  };
  el.onlostpointercapture = () => {
    grab = null;
    root.classList.remove('oe-resizing', `oe-resizing-${name}`);
    if (moved) settle();
  };
  el.ondblclick = reset;
  el.onkeydown = (event) => {
    const [more, less] = onLeft ? ['ArrowLeft', 'ArrowRight'] : wide ? ['ArrowRight', 'ArrowLeft'] : ['ArrowDown', 'ArrowUp'];
    const step = { [more]: STEP, [less]: -STEP }[event.key];
    if (!step || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    resize((wide ? root.offsetWidth : root.offsetHeight) + step);
    settle();
  };
  return el;
}
