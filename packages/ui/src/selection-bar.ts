import type { EditorCore } from '@neo-editor/core';
import type { Messages } from './i18n';
import { isTouch } from './touch';

const GAP = 8;
const EDGE = 4;

/** 글자나 이미지를 선택하면 그 근처에 뜨는 메뉴. 보이지 않을 때는 문서에서 뺀다. */
export function createSelectionBar(core: EditorCore, root: HTMLElement, toolbar: HTMLElement, tools: HTMLElement, t: Messages, target: 'text' | 'image' | 'comment' | 'footnote' = 'text') {
  const { engine } = core;
  const { view } = engine;
  const dom = view.dom;
  const element = document.createElement('div');
  element.className = 'oe-selection-bar oe-bar';
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', { image: t.imageSize, comment: t.comment, footnote: t.footnote, text: t.selectionToolbar }[target]);
  element.append(tools);
  element.classList.toggle('oe-comment-card', target === 'comment' || target === 'footnote');

  let dragging = false;
  /** 마지막으로 마우스를 눌러 커서를 옮겼다. 글을 쓰는 동안에는 댓글이 글을 가리지 않게 한다. */
  let clicked = false;
  /** Escape로 닫은 선택. 다른 곳을 선택할 때까지 다시 띄우지 않는다. */
  let dismissed: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const key = () => `${engine.state.selection.from}-${engine.state.selection.to}`;
  const hasTarget = () => {
    const { selection, doc } = engine.state;
    if (target === 'comment') return clicked && core.getCommentsAtCursor().some((thread) => !thread.resolved);
    if (target === 'footnote') return core.getSelectedFootnote() !== null;
    if (target === 'image') return core.getImageWidth() !== null;
    // 셀을 여러 개 선택했거나 이미지를 고른 것은 글자 선택이 아니다.
    if (selection.empty || '$anchorCell' in selection || 'node' in selection) return false;
    return !!doc.textBetween(selection.from, selection.to, ' ').trim();
  };

  const place = () => {
    const { from, to } = engine.state.selection;
    const image = target === 'image' && (view.nodeDOM(from) as HTMLElement | null)?.querySelector('img, [data-video]')?.getBoundingClientRect();
    const [start, end] = image ? [image, image] : [view.coordsAtPos(from, 1), view.coordsAtPos(to, -1)];
    const box = root.getBoundingClientRect();
    const area = dom.parentElement!.getBoundingClientRect();
    // 스크롤해서 선택한 글자가 보이지 않으면 메뉴도 숨긴다.
    element.style.visibility = end.bottom < Math.max(area.top, 0) || start.top > Math.min(area.bottom, innerHeight) ? 'hidden' : '';
    const { offsetWidth: width, offsetHeight: height } = element;
    const oneLine = end.top < start.bottom;
    const center = oneLine ? (start.left + end.right) / 2 : (area.left + area.right) / 2;
    const left = Math.max(box.left + EDGE, Math.min(center - width / 2, box.right - width - EDGE));
    const highest = Math.max(EDGE, toolbar.offsetHeight ? toolbar.getBoundingClientRect().bottom : 0);
    let top = start.top - height - GAP;
    if (top < highest) top = end.bottom + GAP;
    // 휴대폰은 선택한 글자 위에 자기 메뉴를, 아래에 손잡이를 띄운다.
    if (target === 'text' && isTouch()) top = end.bottom + 32;
    // 위아래 모두 자리가 없을 만큼 길게 선택하면 보이는 곳 맨 위에 둔다.
    if (top + height > innerHeight) top = highest + EDGE;
    element.style.left = `${left - box.left - root.clientLeft}px`;
    element.style.top = `${top - box.top - root.clientTop}px`;
  };

  /** settled: 포커스가 다 옮겨 간 뒤에 불렀다 */
  const update = (settled = false) => {
    clearTimeout(timer);
    if (engine.isDestroyed) return;
    if (dismissed !== key()) dismissed = null;
    const focused = view.hasFocus() || element.contains(document.activeElement);
    // 메뉴의 입력 칸으로 옮겨 가는 중에는 잠깐 아무 데도 포커스가 없다. 이때 메뉴를 빼면 입력할 수 없다.
    if (!focused && !settled && element.isConnected) return later();
    if (dragging || dismissed || !focused || !engine.isEditable || view.composing || !hasTarget()) return element.remove();
    if (!element.isConnected) root.prepend(element);
    try {
      place();
    } catch {
      later(); // 방금 입력한 글자를 편집기가 아직 읽지 않아 화면과 문서가 다르다
    }
  };
  // 포커스가 메뉴로 옮겨 가는 중일 수 있고, 편집기가 새 선택을 읽을 시간도 필요하다.
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(() => update(true), 20);
  };

  const onMouseDown = (event: MouseEvent) => {
    if (event.button !== 0) return;
    dragging = true;
    clicked = true;
    element.remove();
  };
  const onType = (event: Event) => {
    if ((event as KeyboardEvent).key !== 'Escape') clicked = false;
  };
  const onMouseUp = () => {
    if (!dragging) return;
    dragging = false;
    later();
  };
  const onMove = () => {
    // 이미지가 든 행을 지운 직후처럼 선택이 바뀌었지만 아직 메뉴를 빼지 않았을 수 있다.
    if (element.isConnected) update();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !element.isConnected || root.querySelector('.oe-panel:not([hidden])')) return;
    dismissed = key();
    const inside = element.contains(document.activeElement);
    element.remove();
    if (inside) core.focus();
  };
  dom.addEventListener('mousedown', onMouseDown);
  dom.addEventListener('keydown', onType, true);
  dom.addEventListener('beforeinput', onType, true); // 한글처럼 조합해서 쓰는 글자
  document.addEventListener('mouseup', onMouseUp);
  document.addEventListener('scroll', onMove, true);
  window.addEventListener('resize', onMove);
  root.addEventListener('keydown', onKeyDown);
  element.addEventListener('focusout', later);
  const offs = [core.on('selection', () => update()), core.on('focus', later), core.on('blur', later)];

  return {
    update: () => update(true),
    destroy() {
      clearTimeout(timer);
      offs.forEach((off) => off());
      dom.removeEventListener('mousedown', onMouseDown);
      dom.removeEventListener('keydown', onType, true);
      dom.removeEventListener('beforeinput', onType, true);
      document.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
      root.removeEventListener('keydown', onKeyDown);
      element.remove();
    },
  };
}
