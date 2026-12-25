import { expect, it } from 'vitest';
import { createApp, h, nextTick, reactive } from 'vue';
import { OfficeEditor, type EditorInstance } from '../src';

it('v-model, 읽기 전용, 해제가 동작한다', async () => {
  const host = document.body.appendChild(document.createElement('div'));
  const state = reactive({ html: '<p>처음</p>', readOnly: false });
  let editor!: EditorInstance;
  const app = createApp({
    render: () =>
      h(OfficeEditor, {
        modelValue: state.html,
        'onUpdate:modelValue': (v: string) => (state.html = v),
        readOnly: state.readOnly,
        options: { language: 'en' },
        onReady: (e: EditorInstance) => (editor = e),
      }),
  });
  app.mount(host);
  expect(host.querySelector('[role=toolbar]')!.getAttribute('aria-label')).toBe('Editing tools');
  editor.core.engine.commands.insertContent('추가');
  await new Promise((r) => setTimeout(r, 200));
  expect(state.html).toBe(editor.getHTML());
  expect(state.html).toContain('추가');
  state.html = '<p>밖</p>';
  state.readOnly = true;
  await nextTick();
  expect(editor.getHTML()).toBe('<p>밖</p>');
  expect(editor.core.isReadOnly()).toBe(true);
  app.unmount();
  expect(host.innerHTML).toBe('');
});
