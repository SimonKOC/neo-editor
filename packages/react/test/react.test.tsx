import { act, createElement, createRef, StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { createCollaboration } from '../../collab/src';
import { NeoEditor, type EditorInstance, type NeoEditorProps } from '../src';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let unmount = () => {};
afterEach(() => act(() => unmount()));

async function mount(props: NeoEditorProps) {
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  unmount = () => root.unmount();
  const ref = createRef<EditorInstance>();
  const changes: string[] = [];
  let update!: (p: NeoEditorProps) => void;
  function App() {
    const [state, setState] = useState(props);
    update = (next) => setState((old) => ({ ...old, ...next }));
    return createElement(NeoEditor, { ref, ...state, onChange: (value) => (changes.push(value), setState((old) => ({ ...old, value }))) });
  }
  await act(async () => root.render(createElement(StrictMode, null, createElement(App))));
  return { host, ref, changes, update: (p: NeoEditorProps) => act(async () => update(p)) };
}

it('StrictMode에서도 편집기가 하나만 있고 값이 양방향으로 오간다', async () => {
  const { host, ref, changes, update } = await mount({ value: '<p>처음</p>' });
  expect(host.querySelectorAll('.oe-root')).toHaveLength(1);
  const editor = ref.current!;
  const setHTML = vi.spyOn(editor, 'setHTML');
  editor.core.engine.commands.insertContent('추가');
  await act(async () => new Promise((r) => setTimeout(r, 200)));
  expect(changes).toEqual([editor.getHTML()]);
  expect(setHTML).not.toHaveBeenCalled(); // 자기 값이 돌아와도 다시 열지 않는다
  await update({ value: '<p>밖에서 바꿈</p>' });
  expect(editor.getHTML()).toBe('<p>밖에서 바꿈</p>');
  expect(changes).toHaveLength(1);
});

it('읽기 전용을 바꾸고, 사라질 때 마지막 입력을 알린다', async () => {
  const { host, ref, changes, update } = await mount({ value: '', readOnly: true });
  expect(ref.current!.core.isReadOnly()).toBe(true);
  await update({ readOnly: false });
  expect(ref.current!.core.isReadOnly()).toBe(false);
  ref.current!.core.engine.commands.insertContent('끝');
  await act(async () => unmount());
  unmount = () => {};
  expect(changes).toEqual(['<p>끝</p>']);
  expect(host.innerHTML).toBe('');
});

it('내용이 있는 공유 문서에 다시 띄워도 문서를 지우지 않는다', async () => {
  const document = new Y.Doc();
  const first = await mount({ collaboration: createCollaboration({ document }) });
  first.ref.current!.core.engine.commands.insertContent('함께 쓴 글');
  const html = first.ref.current!.getHTML();
  await act(async () => unmount());
  const second = await mount({ collaboration: createCollaboration({ document }) });
  expect(second.ref.current!.getHTML()).toBe(html);
});
