import { afterEach, expect, it } from 'vitest';
import { EditorCore } from '../src';

const editors: EditorCore[] = [];
afterEach(() => editors.splice(0).forEach((e) => e.destroy()));
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

function open(content: string, html: string, options = {}) {
  let finish = (_html: string) => {};
  const asked: string[] = [];
  const editor = new EditorCore(document.body.appendChild(document.createElement('div')), {
    content,
    convertPastedText: (text, language) => {
      asked.push(`${language}:${text}`);
      return new Promise((resolve) => (finish = resolve));
    },
    ...options,
  });
  editors.push(editor);
  const paste = (data: Record<string, string>) => {
    const event = Object.assign(new Event('paste', { bubbles: true, cancelable: true }), { clipboardData: { files: [], types: Object.keys(data), getData: (type: string) => data[type] ?? '' } });
    editor.engine.view.dom.dispatchEvent(event);
  };
  return { editor, paste, asked, convert: async () => (finish(html), settle()) };
}
const clean = (html: string) => html.replace(/\u200b/g, '');

it('글자를 먼저 넣고 바꾼 내용으로 대신하며, 실행 취소하면 글자로 돌아간다', async () => {
  const { editor, paste, convert } = open('', '<h2>가</h2><ul><li>나</li></ul><p><strong>다</strong></p>');
  paste({ 'text/plain': '## 가\n- 나\n**다**' });
  expect(editor.getHTML()).toBe('<p>## 가</p><p>- 나</p><p>**다**</p>');
  await convert();
  const done = '<h2>가</h2><ul><li><p>나</p></li></ul><p><strong>다</strong></p>';
  expect(editor.getHTML()).toBe(done);
  editor.engine.commands.insertContent('라');
  expect(editor.getHTML()).toContain('다라</strong>');
  editor.engine.commands.undo();
  expect(editor.getHTML()).toBe(done);
  editor.engine.commands.undo();
  expect(editor.getHTML()).toBe('<p>## 가</p><p>- 나</p><p>**다**</p>');
  editor.engine.commands.undo();
  expect(editor.getHTML()).toBe('');
});

it('문장 가운데에는 글자만 이어 넣는다', async () => {
  const { editor, paste, convert } = open('<p>앞뒤</p>', '<p><strong>굵게</strong></p>');
  editor.engine.commands.setTextSelection(2);
  paste({ 'text/plain': '**굵게**' });
  await convert();
  expect(editor.getHTML()).toBe('<p>앞<strong>굵게</strong>뒤</p>');
});

it('문장 가운데에 여러 블록을 넣으면 앞뒤 글이 남는다', async () => {
  const { editor, paste, convert } = open('<p>앞뒤</p>', '<h2>가</h2><table><tbody><tr><td>나</td></tr></tbody></table>');
  editor.engine.commands.setTextSelection(2);
  paste({ 'text/plain': '## 가\n|나|' });
  await convert();
  const box = document.createElement('div');
  box.innerHTML = editor.getHTML();
  expect(box.textContent).toBe('앞가나뒤');
  expect(box.querySelectorAll('table')).toHaveLength(1);
});

it('목록 안에 목록을 넣으면 같은 단계로 이어진다', async () => {
  const { editor, paste, convert } = open('<ul><li><p>하나</p></li><li><p></p></li></ul>', '<ul><li>둘</li><li>셋</li></ul>');
  editor.engine.commands.setTextSelection(9);
  paste({ 'text/plain': '- 둘\n- 셋' });
  await convert();
  expect(editor.getHTML()).toBe('<ul><li><p>하나</p></li><li><p>둘</p></li><li><p>셋</p></li></ul>');
});

it('바꾸는 동안 다른 곳에 쓴 글과 커서는 지키고, 넣은 글자를 고쳤으면 바꾸지 않는다', async () => {
  const one = open('<p>처음</p><p></p>', '<h2>가</h2>');
  one.editor.engine.commands.setTextSelection(5);
  one.paste({ 'text/plain': '## 가' });
  one.editor.engine.chain().setTextSelection(3).insertContent('글').run();
  await one.convert();
  expect(one.editor.getHTML()).toBe('<p>처음글</p><h2>가</h2>');
  expect(one.editor.engine.state.selection.from).toBe(4);

  const two = open('', '<h2>가</h2>');
  two.paste({ 'text/plain': '## 가' });
  two.editor.engine.commands.insertContentAt(3, '나');
  await two.convert();
  expect(two.editor.getHTML()).toContain('<p>##');
});

it('표 안에는 표를 넣지 않는다', async () => {
  const { editor, paste, convert } = open('<table><tbody><tr><td><p></p></td></tr></tbody></table>', '<table><tbody><tr><td>가</td></tr></tbody></table>');
  editor.engine.commands.setTextSelection(4);
  paste({ 'text/plain': '|가|' });
  await convert();
  expect(editor.getHTML().match(/<table/g)).toHaveLength(1);
  expect(editor.getHTML()).toContain('|가|');
});

it('추적 중에는 모두 적용하면 바꾼 결과가, 모두 취소하면 원래 글이 나온다', async () => {
  const { editor, paste, convert } = open('<p>앞</p><p></p>', '<h2>가</h2><ul><li>나</li></ul>', { trackChanges: { author: '가', enabled: true } });
  editor.engine.commands.setTextSelection(4);
  paste({ 'text/plain': '## 가\n- 나' });
  await convert();
  expect(clean(editor.getHTML({ changes: 'accept' }))).toBe('<p>앞</p><h2>가</h2><ul><li><p>나</p></li></ul>');
  expect(clean(editor.getHTML({ changes: 'reject' }))).toBe('<p>앞</p><p><br></p>');
});

it('위험한 HTML은 거른다', async () => {
  const { editor, paste, convert } = open('', '<p>가<img src="https://a.example/x.png" onerror="alert(1)"><a href="javascript:alert(1)">나</a></p><script>1</script>');
  paste({ 'text/plain': '가' });
  await convert();
  expect(editor.getHTML()).not.toMatch(/onerror|javascript|script/);
});

it('서식이 있는 글, 코드 블록, Shift를 누른 붙여넣기는 바꾸지 않고, VS Code의 언어를 알려 준다', () => {
  const { editor, paste, asked } = open('<p></p>', '');
  paste({ 'text/plain': '## 가', 'text/html': '<b>가</b>' });
  const key = (type: string, init: KeyboardEventInit) => editor.engine.view.dom.dispatchEvent(new KeyboardEvent(type, init));
  key('keydown', { key: 'V', shiftKey: true, ctrlKey: true });
  paste({ 'text/plain': '## 가' });
  key('keyup', { key: 'Shift' });
  editor.setHTML('<pre><code>a</code></pre>');
  editor.engine.commands.setTextSelection(1);
  paste({ 'text/plain': '## 가' });
  expect(asked).toEqual([]);
  editor.setHTML('<p>a</p>');
  paste({ 'text/plain': '## 가', 'text/html': '<div>## 가</div>', 'vscode-editor-data': '{"mode":"markdown"}' });
  expect(asked).toEqual(['markdown:## 가']);
});

it.each([
  ['그림', '<p>가</p><img src="https://a.example/x.png">'],
  ['표', '<table><tbody><tr><td>가</td></tr></tbody></table>'],
  ['코드', '<pre><code>가</code></pre>'],
])('%s으로 끝나면 그 뒤에 이어 쓴다', async (_name, html) => {
  const { editor, paste, convert } = open('', html);
  paste({ 'text/plain': '글자' });
  await convert();
  const { view } = editor.engine;
  view.dispatch(view.state.tr.insertText('이어서'));
  expect(editor.getHTML()).toMatch(/<p>이어서<\/p>$/);
  expect(editor.getHTML()).toMatch(/<(img|table|pre)/);
});
