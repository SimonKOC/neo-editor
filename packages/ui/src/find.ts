import type { EditorCore } from '@neo-editor/core';
import { format, type Messages } from './i18n';

/** 본문 위에 붙는 찾기/바꾸기 막대 */
export function createFindBar(core: EditorCore, t: Messages) {
  const { engine } = core;
  const element = document.createElement('div');
  element.className = 'oe-find';
  element.hidden = true;
  element.setAttribute('role', 'search');

  const input = (label: string) => {
    const el = document.createElement('input');
    el.type = 'text';
    el.placeholder = label;
    el.setAttribute('aria-label', label);
    return el;
  };
  const buttons: HTMLButtonElement[] = [];
  const button = (label: string, run: () => void, needsMatch = true) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'oe-btn';
    el.textContent = label;
    el.onclick = run;
    if (needsMatch) buttons.push(el);
    return el;
  };

  const query = input(t.findText);
  const replacement = input(t.replaceText);
  const matchCase = document.createElement('input');
  matchCase.type = 'checkbox';
  const caseLabel = document.createElement('label');
  caseLabel.append(matchCase, t.matchCase);
  const count = document.createElement('span');
  count.className = 'oe-find-count';
  count.setAttribute('role', 'status');

  const show = () => {
    const status = core.searchStatus();
    count.textContent = !query.value ? '' : status.count ? `${status.current} / ${status.count}` : t.noMatch;
    for (const el of buttons) el.disabled = !status.count;
  };
  const search = () => {
    engine.commands.search(query.value, { matchCase: matchCase.checked });
    show();
  };
  const close = () => {
    if (element.hidden) return;
    element.hidden = true;
    engine.commands.search('');
  };

  query.oninput = search;
  matchCase.onchange = search;
  element.append(
    query,
    count,
    button(t.findPrev, () => engine.commands.searchMove(-1)),
    button(t.findNext, () => engine.commands.searchMove(1)),
    caseLabel,
    replacement,
    button(t.replace, () => engine.commands.searchReplace(replacement.value)),
    button(t.replaceAll, () => {
      const total = core.searchStatus().count;
      engine.commands.searchReplaceAll(replacement.value);
      count.textContent = format(t.replaced, total);
    }),
    button(t.close, () => {
      close();
      core.focus();
    }, false),
  );
  element.onkeydown = (event) => {
    if (event.isComposing) return; // 한글 조합을 끝내는 Enter는 찾기로 처리하지 않는다
    if (event.key === 'Escape') {
      close();
      core.focus();
    } else if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
      event.preventDefault(); // 바깥 폼이 전송되지 않게 한다
      if (event.target === replacement) engine.commands.searchReplace(replacement.value);
      else engine.commands.searchMove(event.shiftKey ? -1 : 1);
    }
  };
  const off = core.on('selection', () => {
    if (!element.hidden) show();
  });

  return {
    element,
    open() {
      const { from, to } = engine.state.selection;
      const selected = engine.state.doc.textBetween(from, to, '\n');
      if (selected && selected.length <= 100 && !selected.includes('\n')) query.value = selected;
      element.hidden = false;
      search();
      query.focus();
      query.select();
    },
    /** 문서를 새로 불러오면 찾기 상태가 사라지므로 다시 찾는다. */
    refresh() {
      if (!element.hidden) search();
    },
    close,
    destroy: off,
  };
}
