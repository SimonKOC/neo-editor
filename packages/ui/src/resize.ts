/** 끌어서 줄일 수 있는 본문의 최소 높이 */
const SMALLEST = 100;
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
  const el = document.createElement('div');
  el.className = 'oe-resize';
  el.tabIndex = 0;
  el.title = label;
  el.setAttribute('role', 'separator');
  el.setAttribute('aria-orientation', 'horizontal');
  el.setAttribute('aria-label', label);
  el.setAttribute('aria-valuemin', String(SMALLEST));

  const measure = () => (whole ? root : body()).offsetHeight;
  // 내용이 늘거나 화면을 바꿔서 달라진 높이도 화면 낭독기에 알린다.
  el.setAttribute('aria-valuenow', String(SMALLEST));
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => el.setAttribute('aria-valuenow', String(measure()))).observe(root);
  /** total은 툴바까지 포함한 높이 */
  const resize = (total: number) => {
    const around = root.offsetHeight - body().offsetHeight;
    const inner = Math.max(SMALLEST, Math.round(total - around));
    setHeight(whole ? inner + around : inner);
  };
  // 최소/최대 높이는 CSS가 적용하므로, 끝나면 실제 높이로 맞춘다.
  const settle = () => setHeight(measure());

  let grab: number | null = null;
  let moved = false;
  el.onpointerdown = (event) => {
    if (event.button !== 0) return;
    el.setPointerCapture(event.pointerId);
    // 글이 길면 아래쪽 막대가 화면에 붙어 있으므로, 실제 끝이 아니라 보이는 끝을 기준으로 한다.
    grab = event.clientY - el.parentElement!.getBoundingClientRect().bottom - root.clientTop; // 테두리 두께만큼 더한다
    moved = false;
  };
  el.onpointermove = (event) => {
    if (grab === null || (!moved && !event.movementY)) return;
    moved = true;
    root.classList.add('oe-resizing');
    resize(event.clientY - grab - root.getBoundingClientRect().top);
  };
  el.onlostpointercapture = () => {
    grab = null;
    root.classList.remove('oe-resizing');
    if (moved) settle();
  };
  el.ondblclick = reset;
  el.onkeydown = (event) => {
    const step = { ArrowDown: STEP, ArrowUp: -STEP }[event.key];
    if (!step || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    resize(root.offsetHeight + step);
    settle();
  };
  return el;
}
