import { afterEach, expect, it, vi } from 'vitest';
import { EditorCore, type EditorCoreOptions } from '../src';

const editors: EditorCore[] = [];
function open(content: string, options: EditorCoreOptions = {}) {
  const editor = new EditorCore(document.body.appendChild(document.createElement('div')), { content, ...options });
  editors.push(editor);
  return editor;
}
afterEach(() => editors.splice(0).forEach((e) => e.destroy()));
const file = (name: string, size = 3) => new File(['a'.repeat(size)], name);
const FILE = '<a href="/files/a" download="보고서 &quot;1&quot;.pdf" data-attachment="1536">보고서 "1".pdf (1.5KB)</a>';

it('저장하고 다시 열며, 이름과 크기를 보여준다', () => {
  const editor = open(`<p>앞 ${FILE} 뒤</p>`);
  expect(editor.getHTML()).toBe(`<p>앞 ${FILE} 뒤</p>`);
  expect(editor.getText()).toBe('앞 보고서 "1".pdf 뒤');
  expect(open('<p><a href="/files/b" data-attachment="">이름만.txt</a></p>').getHTML()).toBe('<p><a href="/files/b" download="이름만.txt" data-attachment="">이름만.txt</a></p>');
});

it('위험한 주소는 첨부 파일로 만들지 않는다', () => {
  expect(open('<p><a href="javascript:alert(1)" data-attachment="1">가</a></p>').getHTML()).not.toContain('javascript');
  const editor = open('<p>가</p>');
  // 공동 편집으로 들어온 값은 HTML 필터를 거치지 않는다.
  for (const href of ['javascript:alert(1)', 'java\nscript:alert(1)', 'data:text/html,1', { a: 1 }]) {
    editor.engine.commands.setContent({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'attachment', attrs: { href, name: 'x', size: '<b>' } }] }] });
    expect(editor.engine.view.dom.querySelector('a')!.getAttribute('href')).toBe('');
  }
});

it('올린 순서대로 넣고, 실패한 파일은 알리고 뺀다', async () => {
  const onError = vi.fn();
  const editor = open('<p>앞뒤</p>', {
    onError,
    uploadFile: async ({ name }) => {
      await new Promise((resolve) => setTimeout(resolve, name === '1.zip' ? 20 : 0));
      if (name === '2.zip') throw new Error('용량 초과');
      return { url: `/files/${name}` };
    },
  });
  editor.engine.commands.setTextSelection(2);
  const done = editor.insertFiles([file('1.zip'), file('2.zip'), file('3.zip')]);
  expect(editor.isUploading()).toBe(true);
  await done;
  expect(editor.isUploading()).toBe(false);
  expect(editor.getText()).toBe('앞1.zip 3.zip 뒤');
  expect(onError).toHaveBeenCalledOnce();
});

it('추적 중에 첨부한 것을 적용하거나 취소한다', async () => {
  for (const [content, at] of [['<p>글</p>', 2], ['<pre><code>코드</code></pre><p>끝</p>', 3]] as const) {
    const editor = open(content, { trackChanges: { author: '가', enabled: true }, uploadFile: async () => ({ url: '/files/a' }) });
    editor.engine.commands.setTextSelection(at);
    await editor.insertFiles([file('a.zip')]);
    expect(editor.getChanges().map((change) => change.text.trim())).toEqual(['[a.zip]']);
    expect(editor.getHTML({ changes: 'reject' })).toBe(content);
    expect(editor.getHTML({ changes: 'accept' })).toContain('data-attachment="3"');
  }
});

it('첨부 파일이 든 글자에 링크를 걸어도 링크가 겹치지 않는다', () => {
  const editor = open(`<p>앞${FILE}뒤</p>`);
  editor.engine.chain().selectAll().setLink({ href: 'https://example.com' }).run();
  const html = editor.getHTML();
  expect(open(html).getHTML()).toBe(html);
  expect(html.match(/<a /g)).toHaveLength(3);
  expect(html).toContain('data-attachment="1536"');
});
