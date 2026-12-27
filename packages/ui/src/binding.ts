import type { NeoEditor } from './index';

/**
 * 값과 편집기를 양방향으로 묶는다. React/Vue 래퍼가 함께 쓴다.
 * 입력할 때마다 문서 전체를 HTML로 바꾸면 느리므로 잠깐 모았다가 알리고, 편집기를 벗어나면 바로 알린다.
 */
export function bindValue(editor: NeoEditor, onChange: (html: string) => void, delay = 150) {
  let last = editor.getHTML();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const flush = () => {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    if (editor.core.engine.isDestroyed) return;
    const html = editor.getHTML();
    if (html === last) return;
    last = html;
    onChange(html);
  };
  const offs = [
    editor.on('change', () => {
      clearTimeout(timer);
      timer = setTimeout(flush, delay);
    }),
    editor.on('blur', flush),
  ];
  return {
    /** 방금 알린 값이 그대로 돌아온 경우에는 문서를 다시 열지 않아 커서가 유지된다. */
    setValue(html: string) {
      if (html === last) return;
      clearTimeout(timer);
      timer = undefined;
      editor.setHTML(html);
      last = html;
    },
    flush,
    dispose() {
      if (!editor.core.engine.isDestroyed) editor.getHTML(); // 고치던 소스가 있으면 반영되어 change가 발생한다
      flush();
      offs.forEach((off) => off());
    },
  };
}
