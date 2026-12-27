import { afterEach, expect, it } from 'vitest';
import { EditorCore } from '../src';

const editors: EditorCore[] = [];
function open(content: string, options = {}) {
  const editor = new EditorCore(document.body.appendChild(document.createElement('div')), { content, author: '가', ...options });
  editors.push(editor);
  return editor;
}
afterEach(() => editors.splice(0).forEach((e) => e.destroy()));
const select = (editor: EditorCore, from: number, to: number) => editor.engine.commands.setTextSelection({ from, to });
const summary = (editor: EditorCore) => editor.getComments().map(({ quote, resolved, items }) => [quote, resolved, items.map((item) => `${item.author}:${item.text}`)]);

it('댓글과 답글을 달고, 저장한 뒤에도 이어서 단다', () => {
  const editor = open('<p>가나 <strong>다라</strong> 마바</p>');
  select(editor, 2, 6);
  const id = editor.addComment(' 첫 댓글 --> <b>"꺾쇠"</b> ]> ')!;
  editor.replyComment(id, '답글');
  editor.replyComment(id, '  ');
  const saved = editor.getHTML();
  const again = open(saved, { author: '나' });
  expect(again.getHTML()).toBe(saved);
  again.replyComment(id, '다음');
  expect(summary(again)).toEqual([['나 다라', false, ['가:첫 댓글 --> <b>"꺾쇠"</b> ]>', '가:답글', '나:다음']]]);
  expect(Math.abs(again.getComments()[0].items[0].at.getTime() - Date.now())).toBeLessThan(5000);
  again.resolveComment(id);
  expect(again.getHTML()).toContain('data-resolved');
  again.resolveComment(id, false);
  again.deleteComment(id);
  expect(again.getHTML()).toBe('<p>가나 <strong>다라</strong> 마바</p>');
  expect(editor.getHTML({ comments: 'remove' })).toBe('<p>가나 <strong>다라</strong> 마바</p>');
  expect(editor.getHTML()).toBe(saved);
});

it('겹치게 달아도 서로 지우지 않고, 커서가 놓인 댓글을 찾는다', () => {
  const editor = open('<p>가나다라마바</p>');
  select(editor, 1, 5);
  const first = editor.addComment('하나')!;
  select(editor, 3, 7);
  const second = editor.addComment('둘')!;
  const saved = editor.getHTML();
  expect(open(saved).getHTML()).toBe(saved);
  expect(summary(editor).map(([quote]) => quote)).toEqual(['가나다라', '다라마바']);
  editor.engine.commands.setTextSelection(4);
  expect(editor.getCommentsAtCursor().map(({ id }) => id).sort()).toEqual([first, second].sort());
  editor.deleteComment(first);
  expect(summary(editor)).toEqual([['다라마바', false, ['가:둘']]]);
});

it('추적 중에도 변경 기록으로 남지 않고, 선택이 없으면 달지 않는다', () => {
  const editor = open('<p>가나다</p>', { trackChanges: { enabled: true } });
  expect(editor.addComment('글')).toBeNull();
  select(editor, 1, 3);
  const id = editor.addComment('글')!;
  editor.replyComment(id, '답');
  expect(editor.getChanges()).toEqual([]);
  editor.engine.commands.insertContentAt(2, '새');
  expect(editor.getChanges().map(({ author }) => author)).toEqual(['가']);
  editor.rejectChange();
  expect(summary(editor)).toEqual([['가나', false, ['가:글', '가:답']]]);
  editor.engine.commands.undo();
});

it('잘못된 값은 댓글로 읽지 않는다', () => {
  for (const bad of ['{', '{"id":"a"}', '{"id":"<x>","items":[{}]}', '[]', 'null']) {
    const editor = open(`<p><span data-comment='${bad}'>글</span></p>`);
    expect(editor.getComments()).toEqual([]);
    expect(editor.getHTML()).toBe('<p>글</p>');
  }
  const editor = open('');
  // 공동 편집으로 들어온 값은 HTML 필터를 거치지 않는다.
  editor.engine.commands.setContent({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '글', marks: [{ type: 'comment', attrs: { thread: { id: 'a', items: [null, { author: {}, at: 'x', text: 5 }] } } }] }] }] });
  expect(summary(editor)).toEqual([['글', false, [':', '[object Object]:5']]]);
});

it('복사해 붙인 글에는 같은 댓글이 또 달리지 않고, 잘라내 옮기면 따라간다', () => {
  for (const enabled of [false, true]) {
    const editor = open('<p>가나다</p><p>끝</p>', { trackChanges: { enabled } });
    const { view } = editor.engine;
    const paste = (html: string) => view.someProp('transformPastedHTML', (f: any) => void (html = f(html, view))) ?? html;
    select(editor, 1, 3);
    editor.addComment('메모');
    const copied = editor.getHTML().split('</p>')[0];
    view.dom.dispatchEvent(new Event('copy'));
    expect(paste(copied)).not.toContain('data-comment');
    view.dom.dispatchEvent(new Event('cut'));
    editor.engine.commands.deleteSelection();
    expect(paste(copied)).toContain('data-comment');
  }
});
