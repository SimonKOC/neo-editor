import { expect, it } from 'vitest';
import { bindValue, NeoEditor } from '../src';

function start() {
  const editor = NeoEditor.create(document.body.appendChild(document.createElement('div')), { content: '<p>가</p>' });
  const values: string[] = [];
  const binding = bindValue(editor, (html) => values.push(html));
  editor.setView('source');
  const source = document.activeElement as HTMLTextAreaElement;
  expect(source.className).toBe('oe-source');
  return { editor, values, binding, source };
}

it('HTML 소스를 고치고 벗어나면 바로 알린다', () => {
  const { editor, values, binding, source } = start();
  source.value = '<p>나</p>';
  source.dispatchEvent(new FocusEvent('blur')); // 다른 창에 다녀오면 포커스는 그대로다
  expect(values).toEqual([]);
  expect(source.value).toBe('<p>나</p>');
  source.blur();
  expect(values).toEqual(['<p>나</p>']);
  binding.dispose();
  editor.destroy();
  expect(values).toHaveLength(1);
});

it('소스를 고치던 중에 화면이 사라져도 알린다', () => {
  const { editor, values, binding, source } = start();
  source.value = '<p>다</p>';
  binding.dispose();
  editor.destroy();
  expect(values).toEqual(['<p>다</p>']);
});

it('에디터를 먼저 없애도 오류가 나지 않는다', () => {
  const { editor, values, binding } = start();
  editor.destroy();
  binding.dispose();
  expect(values).toEqual([]);
});
