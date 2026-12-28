import type { EditorCore } from '@neo-editor/core';
import type { Messages } from './i18n';

const MIN = 16;
const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

/** 선택한 이미지 위에 자를 영역을 보여준다. 적용하거나 취소하면 없어진다. */
export function createCropper(core: EditorCore, root: HTMLElement, t: Messages) {
  const { engine } = core;
  let close = () => {};

  function open(): void {
    close();
    const { selection } = engine.state;
    const image = (engine.view.nodeDOM(selection.from) as HTMLElement | null)?.querySelector('img');
    if (!('node' in selection) || !image?.offsetWidth) return;

    const layer = document.createElement('div');
    layer.className = 'oe-crop';
    layer.setAttribute('role', 'group');
    layer.setAttribute('aria-label', t.crop);
    const box = document.createElement('div');
    box.className = 'oe-crop-box';
    box.tabIndex = 0;
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', t.cropArea);
    for (const name of HANDLES) box.append(Object.assign(document.createElement('i'), { className: `oe-crop-${name}` }));
    const bar = document.createElement('div');
    bar.className = 'oe-crop-bar oe-bar';
    const add = (label: string, run: () => void, primary = false) => {
      const el = Object.assign(document.createElement('button'), { type: 'button', className: `oe-btn${primary ? ' oe-primary' : ''}`, textContent: label });
      el.onclick = run;
      bar.append(el);
    };
    add(t.cancel, () => finish());
    add(t.colorApply, () => apply(), true);
    // 잘려 나갈 곳을 어둡게 한다. 그림 밖으로는 나가지 않게 따로 자른다.
    const shade = document.createElement('div');
    shade.className = 'oe-crop-shade';
    const hole = document.createElement('div');
    shade.append(hole);
    layer.append(shade, box, bar);
    root.append(layer);
    root.classList.add('oe-cropping');

    // 화면의 크기가 달라져도 그대로 쓸 수 있게 0~1로 기억한다.
    let area = { x: 0.1, y: 0.1, width: 0.8, height: 0.8 };
    let size = { width: 1, height: 1 };
    const place = () => {
      const picture = image.getBoundingClientRect();
      const outer = root.getBoundingClientRect();
      size = { width: picture.width || 1, height: picture.height || 1 };
      Object.assign(layer.style, {
        left: `${picture.left - outer.left - root.clientLeft}px`, top: `${picture.top - outer.top - root.clientTop}px`,
        width: `${picture.width}px`, height: `${picture.height}px`,
      });
      for (const el of [box, hole]) {
        Object.assign(el.style, {
          left: `${area.x * 100}%`, top: `${area.y * 100}%`, width: `${area.width * 100}%`, height: `${area.height * 100}%`,
        });
      }
    };
    /** 가장자리를 옮긴다. sides에 없는 쪽은 그대로 두고, 모두 있으면 크기를 지키며 옮긴다. */
    const change = (from: typeof area, sides: string, dx: number, dy: number) => {
      const least = { x: Math.min(1, MIN / size.width), y: Math.min(1, MIN / size.height) };
      const limit = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high));
      let { x, y, width, height } = from;
      if (sides === 'move') {
        x = limit(x + dx, 0, 1 - width);
        y = limit(y + dy, 0, 1 - height);
      } else {
        const [right, bottom] = [x + width, y + height];
        if (sides.includes('w')) x = limit(x + dx, 0, right - least.x);
        if (sides.includes('n')) y = limit(y + dy, 0, bottom - least.y);
        width = (sides.includes('e') ? limit(right + dx, x + least.x, 1) : right) - x;
        height = (sides.includes('s') ? limit(bottom + dy, y + least.y, 1) : bottom) - y;
      }
      area = { x, y, width, height };
      place();
    };

    box.onpointerdown = (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      box.focus({ preventScroll: true });
      box.setPointerCapture(event.pointerId);
      const sides = /oe-crop-(\w+)/.exec((event.target as Element).className)?.[1] ?? 'move';
      const [from, startX, startY] = [area, event.clientX, event.clientY];
      box.onpointermove = (move) => change(from, sides === 'box' ? 'move' : sides, (move.clientX - startX) / size.width, (move.clientY - startY) / size.height);
      box.onpointerup = box.onpointercancel = () => (box.onpointermove = null);
    };
    layer.onkeydown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        event.preventDefault();
        return finish();
      }
      if (event.target !== box) return;
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (event.key === 'Enter') apply();
      else if (step) change(area, event.shiftKey ? 'se' : 'move', (step[0] * 4) / size.width, (step[1] * 4) / size.height);
      else return;
      event.preventDefault();
    };
    const finish = () => {
      close();
      core.focus();
    };
    const apply = () => {
      const chosen = area;
      finish();
      void core.cropImage(chosen);
    };
    // 이미지를 지우거나 다른 곳을 고르면 자를 것이 없다.
    const off = core.on('selection', () => {
      if (engine.state.selection !== selection && !engine.state.selection.eq(selection)) close();
      else if (!image.isConnected) close();
    });
    const observer = new ResizeObserver(place);
    observer.observe(image);
    observer.observe(root);
    document.addEventListener('scroll', place, true);
    close = () => {
      close = () => {};
      off();
      observer.disconnect();
      document.removeEventListener('scroll', place, true);
      layer.remove();
      root.classList.remove('oe-cropping');
    };
    place();
    box.focus({ preventScroll: true });
  }

  return { open, close: () => close(), isOpen: () => root.classList.contains('oe-cropping') };
}
