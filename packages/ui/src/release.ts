/**
 * 본문에서 누른 마우스를 비활성 버튼 위에서 놓으면 브라우저가 mouseup을 보내지 않는다. 글을 끌어서 옮길 때도 마찬가지다.
 * 그러면 셀 선택, 선 그리기, 크기 조절이 끝나지 않으므로 대신 알린다.
 */
export function watchRelease(dom: HTMLElement): () => void {
  let pressed = false;
  const onDown = (event: MouseEvent) => {
    if (event.button === 0) pressed = true;
  };
  const onUp = () => {
    pressed = false;
  };
  const release = (event: MouseEvent) => {
    // 활성 버튼 위에서 놓은 것이면 mouseup이 따로 온다.
    if (!pressed || (event.type === 'pointerup' && !(event.target as Element).matches?.(':disabled, :disabled *'))) return;
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, view: window, clientX: event.clientX, clientY: event.clientY }));
  };
  dom.addEventListener('mousedown', onDown, true);
  window.addEventListener('mouseup', onUp, true);
  window.addEventListener('pointerup', release, true);
  window.addEventListener('dragend', release, true);
  return () => {
    dom.removeEventListener('mousedown', onDown, true);
    window.removeEventListener('mouseup', onUp, true);
    window.removeEventListener('pointerup', release, true);
    window.removeEventListener('dragend', release, true);
  };
}
