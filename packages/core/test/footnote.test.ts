import { afterEach, describe, expect, it } from 'vitest';
import { NodeSelection } from '@tiptap/pm/state';
import { compareHTML } from '../src/diff';
import { EditorCore } from '../src';

const editors: EditorCore[] = [];
function open(content: string, enabled = false) {
  const editor = new EditorCore(document.body.appendChild(document.createElement('div')), { content, trackChanges: { author: '가', enabled } });
  editors.push(editor);
  return editor;
}
Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();
afterEach(() => editors.splice(0).forEach((e) => e.destroy()));
const dom = (html: string) => Object.assign(document.createElement('div'), { innerHTML: html });
const refs = (html: string) => [...dom(html).querySelectorAll('sup[data-footnote]')].map((el) => el.textContent);
const list = (html: string) => [...dom(html).querySelectorAll('section[data-footnotes] p')].map((el) => el.textContent);
const pick = (editor: EditorCore, index: number) => {
  const { state, view } = editor.engine;
  view.dispatch(state.tr.setSelection(NodeSelection.create(state.doc, editor.getFootnotes()[index].pos)));
};

describe('각주', () => {
  it('넣으면 번호를 붙이고 내용을 아래에 모은다. 앞에 넣으면 뒤의 번호가 밀린다', () => {
    const editor = open('<p>가나다</p><table><tbody><tr><td><p>라</p></td></tr></tbody></table><p>끝</p>');
    editor.engine.commands.setTextSelection(9);
    expect(editor.insertFootnote('  둘째\n두 줄 ')).toBe(true);
    editor.engine.commands.setTextSelection({ from: 1, to: 3 });
    expect(editor.insertFootnote('첫째')).toBe(true);
    const html = editor.getHTML();
    expect(refs(html)).toEqual(['1)', '2)']);
    expect(list(html)).toEqual(['1) 첫째', '2) 둘째두 줄']);
    expect(html).toContain('둘째<br>두 줄');
    expect(html).toMatch(/^<p>가나<sup/); // 선택한 글자는 지우지 않는다
    for (const link of dom(html).querySelectorAll('a')) expect(dom(html).querySelector(link.getAttribute('href')!)).not.toBe(null);
    const again = open(html);
    expect(again.getHTML()).toBe(html);
    expect(again.setHTML(html).removed).toEqual([]);
    expect(editor.engine.view.dom.querySelectorAll('.oe-footnotes p')).toHaveLength(2);
  });

  it('고치고 지우고, 실행 취소한다', () => {
    const editor = open('<p>가<sup data-footnote="하나"></sup>나<sup data-footnote="둘"></sup></p>');
    pick(editor, 1);
    expect(editor.getSelectedFootnote()).toMatchObject({ number: 2, text: '둘' });
    expect(editor.updateFootnote('셋')).toBe(true);
    expect(list(editor.getHTML())).toEqual(['1) 하나', '2) 셋']);
    pick(editor, 0);
    editor.updateFootnote('');
    expect(list(editor.getHTML())).toEqual(['1) 셋']);
    editor.engine.commands.undo();
    editor.engine.commands.undo();
    expect(list(editor.getHTML())).toEqual(['1) 하나', '2) 둘']);
    editor.engine.commands.setTextSelection(1);
    expect(editor.updateFootnote('넷')).toBe(false);
  });

  it('넣을 수 없는 곳과 빈 내용은 거절한다', () => {
    const editor = open('<pre><code>코드</code></pre>');
    editor.engine.commands.setTextSelection(2);
    expect(editor.insertFootnote('가')).toBe(false);
    const other = open('<p>가</p>');
    expect(other.insertFootnote('  ')).toBe(false);
    other.setReadOnly(true);
    expect(other.insertFootnote('가')).toBe(false);
  });

  it('특수한 글자가 있어도 다시 열 수 있고, 태그로 읽지 않는다', () => {
    const editor = open('<p>가</p>');
    const text = '<img src=x onerror=alert(1)> --> "따옴표" & </style> C:\\temp';
    editor.engine.commands.setTextSelection(2);
    editor.insertFootnote(text);
    const html = editor.getHTML();
    expect(dom(html).querySelector('img')).toBe(null);
    expect(open(html).getFootnotes()[0].text).toBe(text);
  });

  it('링크 속의 각주는 링크를 나누고, 목차에는 번호가 들어가지 않는다', () => {
    const html = open('<nav data-toc></nav><h1>제목<sup data-footnote="하나"></sup></h1><p><a href="https://a.com">가<sup data-footnote="둘"></sup>나</a></p>').getHTML();
    expect(dom(html).querySelector('nav')!.textContent).toBe('제목');
    expect(refs(html)).toEqual(['1)', '2)']);
    expect(dom(html).querySelectorAll('a a')).toHaveLength(0);
    expect(dom(html).querySelectorAll('a[href="https://a.com"]')).toHaveLength(2);
    expect(open(html).getHTML()).toBe(html);
  });

  it('추적 중에 넣고 고치고 지워도, 취소하면 원래대로 적용하면 고친 대로 된다', () => {
    const start = '<p>가<sup data-footnote="하나"></sup>나<sup data-footnote="둘"></sup>다</p>';
    const changes: ((editor: EditorCore) => void)[] = [
      (e) => (e.engine.commands.setTextSelection(2), e.insertFootnote('새것')),
      (e) => (pick(e, 0), e.updateFootnote('고침')),
      (e) => (pick(e, 0), e.updateFootnote('')),
    ];
    for (const change of changes) {
      const plain = open(start);
      const before = plain.getHTML();
      change(plain);
      const tracked = open(start, true);
      change(tracked);
      expect(tracked.getHTML({ changes: 'reject' })).toBe(before);
      expect(tracked.getHTML({ changes: 'accept' })).toBe(plain.getHTML());
      expect(list(tracked.getHTML())).toHaveLength(tracked.getFootnotes().length);
    }
  });

  it('버전을 비교할 때 번호만 밀린 각주는 바뀐 것으로 세지 않는다', () => {
    const before = open('<p>가</p><p>나<sup data-footnote="둘"></sup></p>').getHTML();
    const after = open('<p>가<sup data-footnote="하나"></sup></p><p>나<sup data-footnote="둘"></sup></p>').getHTML();
    const result = dom(compareHTML(before, after).html);
    expect([...result.querySelectorAll('[data-diff]')].map((el) => el.textContent).join('|')).not.toContain('둘');
    expect(result.querySelector('[data-diff]')).not.toBe(null);
  });
});
