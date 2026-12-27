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

describe('변경 추적 중의 바꾸기와 이미지', () => {
  it('하나씩 바꿔도 지운 글자를 다시 찾지 않는다', () => {
    const editor = open('<p>abc abc abc</p>');
    editor.engine.commands.search('abc');
    for (const left of [2, 1, 0]) {
      editor.engine.commands.searchReplace('abcd');
      if (left) expect(editor.engine.state.doc.textBetween(editor.engine.state.selection.from, editor.engine.state.selection.to)).toBe('abc');
    }
    expect(clean(editor.getHTML({ changes: 'accept' }))).toBe('<p>abcd abcd abcd</p>');
    expect(clean(editor.getHTML({ changes: 'reject' }))).toBe('<p>abc abc abc</p>');
  });

  // jsdom은 이미지를 불러오지 않으므로 크기를 모르는 이미지로 처리하게 한다.
  const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')!;
  afterEach(() => Object.defineProperty(HTMLImageElement.prototype, 'src', src));

  for (const [where, html, pos, accepted] of [
    ['문단 가운데', '<p>가나</p>', 2, '<p>가</p>[1][2]<p>나</p>'],
    ['문단 처음', '<p>가나</p>', 1, '[1][2]<p>가나</p>'],
    ['문단 끝', '<p>가나</p><p>다</p>', 3, '<p>가나</p>[1][2]<p>다</p>'],
    ['빈 문단', '<p>앞</p><p><br></p><p>뒤</p>', 4, '<p>앞</p>[1][2]<p>뒤</p>'],
    ['목록 항목', '<ul><li><p>가나</p></li></ul>', 4, '<ul><li><p>가</p>[1][2]<p>나</p></li></ul>'],
  ] as const) {
    it(`이미지 두 장을 ${where}에 순서대로 넣고, 적용하거나 취소한다`, async () => {
      Object.defineProperty(HTMLImageElement.prototype, 'src', {
        ...src,
        set(value) {
          src.set!.call(this, value);
          setTimeout(() => this.onerror?.(new Event('error')));
        },
      });
      let count = 0;
      const editor = new EditorCore(document.body.appendChild(document.createElement('div')), {
        content: html,
        trackChanges: { author: '가', enabled: true },
        uploadImage: async () => ({ url: `/${++count}.png` }),
      });
      editors.push(editor);
      editor.engine.commands.setTextSelection(pos);
      await editor.insertImages(['a', 'b'].map((name) => new File(['x'], `${name}.png`, { type: 'image/png' })));
      expect(editor.isUploading()).toBe(false);
      const short = (value: string) => clean(value).replace(/<img src="\/(\d)\.png"[^>]*>/g, '[$1]');
      expect(short(editor.getHTML({ changes: 'accept' }))).toBe(accepted);
      expect(short(editor.getHTML({ changes: 'reject' }))).toBe(html);
      expect(new Set(editor.getChanges().map((change) => change.id)).size).toBe(1);
      const again = open(editor.getHTML(), '나', false);
      again.rejectChange(again.getChanges()[0].id);
      expect(short(again.getHTML())).toBe(html);
    });
  }
});

describe('추적한 편집은 취소하면 원래대로, 적용하면 추적하지 않은 결과와 같다', () => {
  const TABLE = '<table><tbody><tr><td colwidth="100"><p>a</p></td><td colwidth="100"><p>b</p></td></tr><tr><td colwidth="100"><p>c</p></td><td colwidth="100"><p>d</p></td></tr></tbody></table><p>뒤</p>';
  const LIST = '<ul><li><p>하나</p><ul><li><p>안쪽</p></li></ul></li><li><p>둘</p></li></ul><p>끝</p>';
  const TEXT = '<p>첫 문단</p><h2 style="text-align: center">제목</h2>';
  const key = (name: string) => (e: EditorCore) => void e.engine.view.someProp('handleKeyDown', (f) => f(e.engine.view, new KeyboardEvent('keydown', { key: name })));
  type Edit = (editor: EditorCore) => unknown;
  const at = (pos: number): Edit => (e) => e.engine.commands.setTextSelection(pos);
  const merge: Edit = (e) => {
    const cells: number[] = [];
    e.engine.state.doc.descendants((node, pos) => void (node.type.name === 'tableCell' && cells.push(pos)));
    e.engine.commands.setCellSelection({ anchorCell: cells[0], headCell: cells[1] });
    e.engine.commands.mergeCells();
  };
  const cases: [string, string, Edit[]][] = [
    ['행 추가', TABLE, [at(4), (e) => e.engine.commands.addRowAfter()]],
    ['열 삭제', TABLE, [at(4), (e) => e.engine.commands.deleteColumn()]],
    ['셀 병합', TABLE, [merge]],
    ['제목 행', TABLE, [at(4), (e) => e.engine.commands.toggleHeaderRow()]],
    ['셀 배경', TABLE, [at(4), (e) => e.engine.commands.setCellAttribute('backgroundColor', '#ff0000')]],
    ['글 흘리기', '<img src="https://x.test/a.png"><p>글</p>', [(e) => e.engine.chain().setNodeSelection(0).setImageAlign('wrap-left').run()]],
    ['행 높이', TABLE, [at(4), (e) => e.engine.commands.setRowHeight(80)]],
    ['표 스타일과 셀 배경', TABLE, [at(4), (e) => e.engine.commands.setTableStyle({ line: '#bfbfbf', header: '#1e4f9c' }), (e) => e.engine.commands.setCellBackground('#ffe699')]],
    ['셀 테두리', TABLE, [at(4), (e) => e.engine.commands.setCellBorders('bottom', { width: 2, style: 'solid', color: '#ff0000' }), (e) => e.engine.commands.setCellEdges([{ pos: 2, side: 'right' }], null)]],
    ['마지막 문단을 목록으로', TEXT, [at(8), (e) => e.engine.commands.toggleBulletList()]],
    ['목록에서 꺼내기', LIST, [at(3), (e) => e.engine.commands.toggleBulletList()]],
    ['인용', TEXT, [at(1), (e) => e.engine.commands.toggleBlockquote()]],
    ['제목을 문단으로', TEXT, [at(8), (e) => e.engine.commands.setParagraph()]],
    ['구분선', LIST, [at(3), (e) => e.engine.commands.setHorizontalRule()]],
    ['표 넣기', TEXT, [at(2), (e) => e.insertTable(2, 2)]],
    ['정렬한 다음 인용', TEXT, [at(1), (e) => e.engine.commands.setTextAlign('center'), (e) => e.engine.commands.toggleBlockquote()]],
    ['나눈 문단에 이어 쓰기', TEXT, [at(1), key('Enter'), at(8), (e) => e.engine.view.dispatch(e.engine.state.tr.insertText('글'))]],
  ];
  it.each(cases)('%s', (_name, html, edits) => {
    const run = (enabled: boolean) => {
      const editor = open(html, '가', enabled);
      for (const edit of edits) edit(editor);
      return editor;
    };
    const original = open(html, '가', false).getHTML();
    const tracked = run(true);
    const saved = tracked.getHTML();
    expect(tracked.getChanges().length).toBeGreaterThan(0);
    expect(clean(tracked.getHTML({ changes: 'reject' }))).toBe(original);
    if (!_name.startsWith('나눈')) expect(clean(tracked.getHTML({ changes: 'accept' }))).toBe(run(false).getHTML());
    // 저장했다가 다시 열어도 같은 기록이 남아 있어야 한다.
    const again = open(saved, '나', false);
    expect(again.getHTML()).toBe(saved);
    expect(again.getChanges().map(({ id, type, text }) => [id, type, text])).toEqual(tracked.getChanges().map(({ id, type, text }) => [id, type, text]));
    again.rejectChange();
    expect(clean(again.getHTML())).toBe(original);
  });

  it('지운 문단의 정렬을 바꿔도 취소하면 원래 정렬로 돌아온다', () => {
    const editor = open(TABLE);
    const original = editor.getHTML();
    editor.engine.commands.setTextSelection(4);
    editor.engine.commands.deleteTable();
    editor.engine.chain().selectAll().setTextAlign('center').run();
    expect(clean(editor.getHTML({ changes: 'reject' }))).toBe(original);
  });
});

describe('변경 추적과 저장', () => {
  it('모두 지운 글을 적용하면 빈 문서다', () => {
    const editor = open('<p>가나</p><p>다라</p>');
    editor.engine.chain().selectAll().deleteSelection().run();
    expect(editor.getHTML({ changes: 'accept' })).toBe('');
    expect(clean(editor.getHTML({ changes: 'reject' }))).toBe('<p>가나</p><p>다라</p>');
    const added = open('');
    added.engine.commands.insertContent('새 글');
    expect(added.getHTML({ changes: 'reject' })).toBe('');
  });

  it('이미지를 따라간 캡션의 정렬은 저장한 뒤에 취소해도 돌아온다', () => {
    const content = '<img src="/a.png" width="100" height="50" data-align="center"><p data-caption="center">캡션</p><p>끝</p>';
    const editor = open(content);
    const original = editor.getHTML();
    editor.engine.commands.setNodeSelection(0);
    editor.engine.commands.setImageAlign('left');
    expect(open(editor.getHTML()).getHTML({ changes: 'reject' })).toBe(original);
    // 사용자가 캡션을 따로 정렬한 것은 유지한다
    const own = open('<p data-caption="center" style="text-align: right">캡션</p>', '가', false).getHTML();
    expect(own).toMatch(/text-align: right;?"/);
    expect(open(own, '가', false).getHTML()).toBe(own);
  });

  it('셀에서 시작해 표 밖까지 선택하고 셀을 나누면 시작한 셀만 나눈다', () => {
    const table = '<p>앞</p><table><tbody><tr><td colspan="2"><p>병합</p></td><td><p>나</p></td></tr><tr><td><p>1</p></td><td><p>2</p></td><td><p>3</p></td></tr></tbody></table><p>뒤</p>';
    for (const enabled of [false, true]) {
      const editor = open(table, '가', enabled);
      const original = editor.getHTML();
      const { size } = editor.engine.state.doc.content;
      editor.engine.commands.setTextSelection({ from: 7, to: size - 1 });
      expect(editor.engine.commands.splitCell()).toBe(true);
      const box = document.createElement('div');
      box.innerHTML = editor.getHTML({ changes: 'accept' });
      expect([...box.querySelectorAll('tr')].map((row) => [...row.children].map((cell) => cell.textContent))).toEqual([['병합', '', '나'], ['1', '2', '3']]);
      if (enabled) expect(clean(editor.getHTML({ changes: 'reject' }))).toBe(original);
    }
  });
});

it('제목을 문단으로, 다시 목록으로 바꿔도 모두 취소할 수 있다', () => {
  const content = '<h2>제목</h2><p>끝</p>';
  const editor = open(content);
  editor.engine.commands.setTextSelection(2);
  editor.engine.commands.toggleHeading({ level: 2 });
  editor.engine.commands.toggleBulletList();
  expect(editor.getHTML({ changes: 'accept' })).toBe('<ul><li><p>제목</p></li></ul><p>끝</p>');
  expect(clean(editor.getHTML({ changes: 'reject' }))).toBe(content);
  editor.rejectChange();
  expect(clean(editor.getHTML())).toBe(content);
});

describe('변경 추적 중의 글자 서식', () => {
  it('여러 문단의 서식을 거듭 바꿔도 글이 불어나지 않는다', () => {
    const content = Array.from({ length: 12 }, (_, i) => `<p>문단${i} <strong>굵게</strong> 끝</p>`).join('');
    const editor = open(content);
    const plain = open(content, '가', false);
    for (const target of [editor, plain]) {
      target.engine.chain().selectAll().setLetterSpacing('2px').run();
      target.engine.chain().selectAll().setFontSize('20px').run();
      target.engine.chain().selectAll().toggleItalic().run();
    }
    expect(editor.engine.state.doc.textContent.length).toBe(plain.engine.state.doc.textContent.length * 2);
    expect(editor.getHTML({ changes: 'accept' })).toBe(plain.getHTML());
    expect(editor.getHTML({ changes: 'reject' })).toBe(content);
  });

  it('지운 글과 새로 쓴 글이 섞여 있어도 각각의 기록을 지킨다', () => {
    const first = open('<p>가나다라</p><p>마바</p>', '가');
    first.engine.commands.deleteRange({ from: 1, to: 2 });
    first.engine.commands.insertContentAt(4, 'NEW');
    const second = open(first.getHTML(), '나');
    second.engine.chain().selectAll().toggleBold().run();
    expect(summary(second)).toEqual(['가 delete 가', '나 format 나다라마바', '가 insert NEW']);
    expect(clean(second.getHTML({ changes: 'reject' }))).toBe('<p>가나다라</p><p>마바</p>');
    expect(clean(second.getHTML({ changes: 'accept' }))).toBe('<p><strong>나다NEW라</strong></p><p><strong>마바</strong></p>');
    expect(open(second.getHTML()).getHTML()).toBe(second.getHTML());
  });
});

it('여러 블록에 걸쳐 선택하고 Enter를 누르면 지우고 줄을 나눈다', () => {
  const press = (editor: EditorCore) => {
    const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    return editor.engine.view.someProp('handleKeyDown', (handle: any) => handle(editor.engine.view, event));
  };
  for (const enabled of [false, true]) {
    for (const [content, to, expected] of [
      ['<h2>제목</h2><blockquote><p>인용</p></blockquote><p>끝</p>', 6, '인용끝'],
      ['<h2>제목</h2><ul><li><p>하나</p></li><li><p>둘</p></li></ul><p>끝</p>', 7, '하나둘끝'],
      ['<p>가나</p><p>다라</p>', 5, '다라'],
    ] as const) {
      const editor = open(content, '가', enabled);
      editor.engine.commands.setTextSelection({ from: 1, to });
      expect(press(editor)).toBe(true);
      const box = document.createElement('div');
      box.innerHTML = clean(editor.getHTML({ changes: 'accept' }));
      expect(box.textContent).toBe(expected);
      expect(box.querySelector('p, h2')!.textContent).toBe('');
      if (enabled) expect(clean(editor.getHTML({ changes: 'reject' }))).toBe(content);
    }
  }
});
