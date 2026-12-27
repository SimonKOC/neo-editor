import type { CommentThread, EditorCore } from '@neo-editor/core';
import type { Messages } from './i18n';

const button = (label: string, run: () => void) => {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'oe-btn';
  el.textContent = label;
  el.onclick = run;
  return el;
};

/** 여러 줄을 적는 칸. Enter로 등록하고 Shift+Enter로 줄을 바꾼다. */
export function commentField(label: string, submit: (text: string) => void) {
  const input = document.createElement('textarea');
  input.rows = 1;
  input.maxLength = 5000;
  input.placeholder = label;
  input.setAttribute('aria-label', label);
  const fit = () => {
    input.style.height = 'auto';
    input.style.height = `${Math.min(140, input.scrollHeight + 2)}px`;
  };
  input.addEventListener('input', fit);
  const run = () => {
    const text = input.value.trim();
    if (!text) return input.focus();
    input.value = '';
    fit();
    submit(text);
  };
  input.onkeydown = (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    run();
  };
  return { input, run };
}

/** 댓글 목록. 내용이 달라졌을 때만 다시 그리고, 적던 답글은 지우지 않는다. */
export function createThreads(core: EditorCore, t: Messages, onGo: (thread: CommentThread) => void) {
  const element = document.createElement('ul');
  element.className = 'oe-threads';
  const typed = new Map<string, string>();
  let shown = '';

  function threadView(thread: CommentThread) {
    const { id, resolved } = thread;
    const li = document.createElement('li');
    li.classList.toggle('oe-resolved', resolved);
    const quote = button(thread.quote.slice(0, 80), () => onGo(thread));
    quote.className = 'oe-comment-quote';
    quote.title = t.commentGo;
    li.append(quote);
    for (const { author, at, text } of thread.items) {
      const who = document.createElement('small');
      const name = document.createElement('b');
      name.textContent = author || t.commentNoName;
      who.append(name, ` ${at.getTime() ? at.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' }) : ''}`);
      const body = document.createElement('p');
      body.textContent = text;
      li.append(who, body);
    }
    const row = document.createElement('div');
    row.className = 'oe-comment-actions';
    if (!resolved) {
      const { input, run } = commentField(t.commentReply, (text) => {
        typed.delete(id);
        core.replyComment(id, text);
      });
      input.dataset.thread = id;
      input.value = typed.get(id) ?? '';
      input.addEventListener('input', () => typed.set(id, input.value));
      li.append(input);
      row.append(button(t.commentReplyAdd, run));
    }
    row.append(
      button(resolved ? t.commentReopen : t.commentResolve, () => core.resolveComment(id, !resolved)),
      button(t.commentDelete, () => core.deleteComment(id)),
    );
    li.append(row);
    return li;
  }

  return {
    element,
    render(threads: CommentThread[]) {
      const next = JSON.stringify(threads.map(({ pos: _pos, ...thread }) => thread));
      if (next === shown) return;
      shown = next;
      const active = document.activeElement as HTMLElement | null;
      const focused = active && element.contains(active);
      const typing = focused ? active.dataset.thread : undefined;
      // 해결한 댓글은 아래에 모은다.
      element.replaceChildren(...[...threads].sort((a, b) => Number(a.resolved) - Number(b.resolved)).map(threadView));
      // 누른 버튼이 사라져도 패널 밖으로 나간 것이 되지 않게 한다.
      if (focused) (element.querySelector<HTMLElement>(`[data-thread="${typing}"]`) ?? element.querySelector<HTMLElement>('textarea, button') ?? core).focus();
    },
  };
}
