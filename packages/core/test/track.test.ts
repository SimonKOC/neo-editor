import { afterEach, describe, expect, it } from 'vitest';
import { EditorCore } from '../src';

const editors: EditorCore[] = [];
function open(content: string, author = '가', enabled = true) {
  const editor = new EditorCore(document.body.appendChild(document.createElement('div')), { content, trackChanges: { author, enabled } });
  editors.push(editor);
  return editor;
}
afterEach(() => editors.splice(0).forEach((e) => e.destroy()));
const summary = (editor: EditorCore) => editor.getChanges().map((c) => `${c.author} ${c.type} ${c.text}`);
const clean = (html: string) => html.replace(/\u200b/g, '');

describe('변경 추적', () => {
  it('추가와 삭제를 기록하고, 저장 후에도 작성자와 시각을 유지한다', () => {
    const editor = open('<p>안녕 세상</p>');
    editor.engine.commands.insertContentAt(3, '하세요');
    editor.engine.commands.deleteRange({ from: 7, to: 9 });
    expect(summary(editor)).toEqual(['가 insert 하세요', '가 delete 세상']);
    const saved = editor.getHTML();
    const again = open(saved, '나', false);
    expect(again.getHTML()).toBe(saved);
    expect(summary(again)).toEqual(summary(editor));
    expect(Math.abs(again.getChanges()[0].at!.getTime() - Date.now())).toBeLessThan(5000);
    expect(clean(again.getHTML({ changes: 'accept' }))).toBe('<p>안녕하세요&nbsp;</p>');
    expect(clean(again.getHTML({ changes: 'reject' }))).toBe('<p>안녕 세상</p>');
    expect(again.getHTML()).toBe(saved);
  });

  it('하나씩 적용하거나 취소한다', () => {
    const editor = open('<p>하나 둘 셋</p>');
    editor.engine.commands.deleteRange({ from: 1, to: 3 });
    editor.engine.commands.insertContentAt(editor.engine.state.doc.content.size - 1, ' 넷');
    const [del, ins] = editor.getChanges();
    editor.rejectChange(del.id);
    editor.acceptChange(ins.id);
    expect(editor.getChanges()).toEqual([]);
    expect(clean(editor.getHTML())).toBe('<p>하나 둘 셋 넷</p>');
    expect(editor.isTracking()).toBe(true);
  });

  it('서식 변경도 기록하고 되돌린다', () => {
    const editor = open('<p>글자</p>');
    editor.engine.chain().selectAll().toggleBold().run();
    expect(summary(editor)).toEqual(['가 format 글자']);
    const again = open(editor.getHTML(), '나', false);
    expect(again.getHTML()).toBe(editor.getHTML());
    again.rejectChange();
    expect(again.getHTML()).toBe('<p>글자</p>');
    editor.acceptChange();
    expect(editor.getHTML()).toBe('<p><strong>글자</strong></p>');
  });

  it('다른 사람의 변경에 붙여 써도 작성자가 섞이지 않는다', () => {
    const first = open('<p>본문</p>', '가');
    first.engine.commands.insertContentAt(3, 'AAAA');
    const second = open(first.getHTML(), '나');
    second.engine.commands.insertContentAt(7, 'B'); // 바로 뒤
    expect(summary(second)).toEqual(['가 insert AAAA', '나 insert B']);
    second.engine.commands.insertContentAt(5, 'C'); // 가운데
    expect(summary(second)).toEqual(['가 insert AAAA', '나 insert C', '나 insert B']);
    second.engine.commands.deleteRange({ from: 1, to: 3 }); // 바로 앞의 원문
    expect(summary(second).filter((s) => s.includes('delete'))).toEqual(['나 delete 본문']);
    expect(summary(second)).toContain('가 insert AAAA');
    // 남이 추가한 글자를 지워도 남은 글자의 작성자는 그대로다
    const third = open(first.getHTML(), '다');
    third.engine.view.dispatch(third.engine.state.tr.insertText('D', 4, 5));
    expect(summary(third)).toEqual(['가 insert AAA', '다 insert D']);
  });

  it('실행 취소는 기록하지 않고, 표의 행 삭제도 되돌릴 수 있다', () => {
    const table = '<table><tbody><tr><td><p>1</p></td></tr><tr><td><p>2</p></td></tr></tbody></table><p>끝</p>';
    const editor = open(table);
    const original = editor.getHTML();
    editor.engine.commands.setTextSelection(4);
    editor.engine.commands.deleteRow();
    expect(editor.getChanges()).toHaveLength(1);
    expect(clean(editor.getHTML({ changes: 'accept' })).match(/<tr/g)).toHaveLength(1);
    expect(clean(editor.getHTML({ changes: 'reject' }))).toBe(original);
    editor.engine.commands.undo();
    expect(editor.getHTML()).toBe(original);
  });

  it('잘못된 변경 표시가 든 HTML을 열어도 멈추지 않는다', () => {
    const editor = open('<p><del data-id="{oops">가</del><ins>나</ins><span data-type="modification" data-id="1x">다</span></p>', '가', false);
    expect(editor.getText()).toBe('가나다');
    expect(editor.getChanges()).toEqual([]);
  });

  it('꺼져 있으면 기록하지 않고, 문서를 새로 열어도 켜진 상태를 유지한다', () => {
    const editor = open('<p>가</p>', '가', false);
    editor.engine.commands.insertContent('나');
    expect(editor.getChanges()).toEqual([]);
    editor.setTracking(true);
    editor.setHTML('<p>새 문서</p>');
    expect(editor.isTracking()).toBe(true);
    expect(editor.getChanges()).toEqual([]);
  });
});
