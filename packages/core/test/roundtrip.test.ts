import { afterEach, describe, expect, it } from 'vitest';
import { TABLE_STYLES, EditorCore, formatSource } from '../src';

const editors: EditorCore[] = [];
function open(html = '') {
  const el = document.createElement('div');
  document.body.append(el);
  const editor = new EditorCore(el, { content: html });
  editors.push(editor);
  return editor;
}
afterEach(() => editors.splice(0).forEach((e) => e.destroy()));

/** 저장 -> 새 편집기에서 열기 -> 저장 */
function expectStable(input: string) {
  const first = open();
  first.setHTML(input);
  const saved = first.getHTML();
  const second = open();
  const { removed } = second.setHTML(saved);
  expect(second.getHTML()).toBe(saved);
  expect(removed).toEqual([]);
  return saved;
}

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('저장/복원', () => {
  it('글자 서식을 유지한다', () => {
    const saved = expectStable(
      `<p>한글 <strong>굵게</strong> <em>기울임</em> <u>밑줄</u> <s>취소</s> <span style="color: #c00000; background-color: rgb(255, 255, 0); font-size: 18px; font-family: '맑은 고딕', sans-serif">색과 글꼴</span></p>`,
    );
    for (const part of ['<strong>굵게', '<em>기울임', '<u>밑줄', '<s>취소', 'color: rgb(192, 0, 0)', '18px', '맑은 고딕']) {
      expect(saved).toContain(part);
    }
  });

  it('정렬, 줄간격, 제목, 목록, 인용, 링크를 유지한다', () => {
    const saved = expectStable(
      '<h2 style="text-align: center">제목</h2><p style="text-align: right; line-height: 1.8">본문</p>' +
        '<ul><li><p>하나</p><ol><li><p>안쪽</p></li></ol></li></ul><blockquote><p>인용</p></blockquote><hr>' +
        '<p><a href="https://example.com/?a=1&amp;b=2">링크</a></p>',
    );
    expect(saved).toContain('line-height: 1.8');
    expect(saved).toContain('text-align: center');
    expect(saved).toContain('https://example.com/?a=1&amp;b=2');
  });

  it('연속 공백, 앞뒤 공백, 빈 문단을 유지한다', () => {
    const editor = open();
    editor.engine.commands.setContent({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: '  앞  중간   셋 ' }] },
        { type: 'paragraph' },
        { type: 'paragraph', content: [{ type: 'text', text: '굵 ', marks: [{ type: 'bold' }] }, { type: 'text', text: ' 뒤' }] },
      ],
    });
    const saved = expectStable(editor.getHTML());
    expect(saved).toBe(editor.getHTML());
    const again = open(saved);
    expect(again.engine.state.doc.childCount).toBe(3);
    expect(again.engine.state.doc.child(0).textContent.replace(/\u00a0/g, ' ')).toBe('  앞  중간   셋 ');
    expect(again.engine.state.doc.child(1).childCount).toBe(0);
    expect(again.engine.state.doc.child(2).textContent.replace(/\u00a0/g, ' ')).toBe('굵  뒤');
  });

  it('병합 셀, 열 너비, 셀 배경을 유지한다', () => {
    const saved = expectStable(
      '<table><tbody>' +
        '<tr><td colspan="2" colwidth="120,200" style="background-color: #ddeeff"><p>가로 병합</p></td><td rowspan="2" colwidth="80"><p>세로</p></td></tr>' +
        '<tr><td colwidth="120"><p>1</p></td><td colwidth="200"><p>2</p></td></tr></tbody></table><p>끝</p>',
    );
    expect(saved).toContain('colspan="2"');
    expect(saved).toContain('rowspan="2"');
    expect(saved).toContain('colwidth="120,200"');
    expect(saved).toContain('width: 400px');
    expect(saved).toContain('background-color: rgb(221, 238, 255)');
  });

  it('이미지 크기, 정렬, 대체 텍스트를 유지한다', () => {
    const saved = expectStable(`<img src="${PNG}" alt="그림 > 1" width="240" height="160" data-align="center"><p>끝</p>`);
    expect(saved).toContain('width="240"');
    expect(saved).toContain('height="160"');
    expect(saved).toContain('data-align="center"');
    expect(saved).toContain(PNG);
  });

  it('소스 보기의 줄바꿈이 내용을 바꾸지 않는다', () => {
    const saved = expectStable(
      '<h1>가</h1><ul><li><p>나</p></li></ul><table><tbody><tr><td><p>다</p></td></tr></tbody></table><pre><code>a\n  b</code></pre><p>라 <strong>마</strong></p>',
    );
    const editor = open();
    editor.setHTML(formatSource(saved));
    expect(editor.getHTML()).toBe(saved);
  });
});

describe('문서 API', () => {
  const type = (editor: EditorCore, text: string) => editor.engine.commands.insertContent(text);

  it('빈 문서는 빈 문자열이고, 빈 문단이 둘이면 유지한다', () => {
    const editor = open();
    expect(editor.isEmpty()).toBe(true);
    expect(editor.getHTML()).toBe('');
    editor.setHTML('<p><br></p><p><br></p>');
    expect(editor.getHTML()).toBe('<p><br></p><p><br></p>');
  });

  it('setHTML은 실행 취소할 수 없고 change를 내지 않는다', () => {
    const editor = open('<p>처음</p>');
    let changes = 0;
    let selections = 0;
    const off = editor.on('change', () => changes++);
    editor.on('selection', () => selections++);
    type(editor, 'x');
    expect(changes).toBe(1);
    editor.setHTML('<table><tbody><tr><td><p>불러옴</p></td></tr></tbody></table>');
    expect(changes).toBe(1);
    expect(selections).toBe(2);
    expect(editor.engine.can().undo()).toBe(false);
    type(editor, 'y');
    expect(changes).toBe(2);
    editor.engine.commands.undo();
    expect(editor.getText().trim()).toBe('불러옴');
    off();
    type(editor, 'z');
    expect(changes).toBe(3);
  });

  it('replaceHTML은 실행 취소할 수 있다', () => {
    const editor = open('<p>처음</p>');
    editor.replaceHTML('<p>바뀜</p>');
    editor.engine.commands.undo();
    expect(editor.getHTML()).toBe('<p>처음</p>');
  });

  it('읽기 전용을 켜고 끈다', () => {
    const editor = open();
    let changes = 0;
    editor.on('change', () => changes++);
    editor.setReadOnly(true);
    expect(editor.engine.view.editable).toBe(false);
    editor.setReadOnly(false);
    expect(editor.engine.view.editable).toBe(true);
    expect(changes).toBe(0);
  });
});

describe('문단 명령', () => {
  it('여러 문단을 들여쓰고 저장 후에도 유지한다', () => {
    const editor = open('<p>가</p><h2>나</h2>');
    editor.engine.commands.selectAll();
    editor.engine.commands.indent();
    editor.engine.commands.indent();
    expect(editor.getHTML()).toBe('<p style="margin-left: 64px;">가</p><h2 style="margin-left: 64px;">나</h2>');
    expectStable(editor.getHTML());
    editor.engine.commands.outdent();
    editor.engine.commands.outdent();
    expect(editor.engine.commands.outdent()).toBe(false);
    expect(editor.getHTML()).toBe('<p>가</p><h2>나</h2>');
  });

  it('목록에서는 단계를 바꾼다', () => {
    const editor = open('<ul><li><p>가</p></li><li><p>나</p></li></ul>');
    editor.engine.commands.setTextSelection(8);
    editor.engine.commands.indent();
    expect(editor.getHTML()).toBe('<ul><li><p>가</p><ul><li><p>나</p></li></ul></li></ul>');
    editor.engine.commands.outdent();
    expect(editor.getHTML()).toBe('<ul><li><p>가</p></li><li><p>나</p></li></ul>');
  });

  it('서식 지우기는 링크를 남긴다', () => {
    const editor = open('<p><a href="https://example.com"><strong><span style="color: red">가</span></strong></a></p>');
    editor.engine.commands.selectAll();
    editor.engine.commands.clearFormatting();
    expect(editor.getHTML()).toContain('href="https://example.com"');
    expect(editor.getHTML()).not.toMatch(/strong|color/);
  });
});

describe('표 명령', () => {
  it('병합하고 다시 분할한다', () => {
    const editor = open();
    editor.insertTable(2, 3);
    const cells: number[] = [];
    editor.engine.state.doc.descendants((node, pos) => {
      if (node.type.name === 'tableCell') cells.push(pos);
    });
    expect(cells).toHaveLength(6);
    editor.engine.commands.setCellSelection({ anchorCell: cells[0], headCell: cells[4] });
    editor.engine.commands.mergeCells();
    expect(editor.getHTML()).toContain('colspan="2" rowspan="2"');
    expectStable(editor.getHTML());
    editor.engine.commands.splitCell();
    expect(editor.getHTML().match(/<td/g)).toHaveLength(6);
  });
});

describe('셀 테두리', () => {
  const cellPositions = (editor: EditorCore) => {
    const out: number[] = [];
    editor.engine.state.doc.descendants((node, pos) => {
      if (node.type.name === 'tableCell') out.push(pos);
    });
    return out;
  };
  const cellBorders = (editor: EditorCore) =>
    cellPositions(editor).map((pos) => editor.engine.state.doc.nodeAt(pos)!.attrs.borders);
  const RED = { width: 2, style: 'solid', color: '#ff0000' } as const;

  it('바깥쪽 테두리는 이웃 셀의 맞닿은 변도 함께 바꾼다', () => {
    const editor = open();
    editor.insertTable(3, 3);
    const center = cellPositions(editor)[4];
    editor.engine.commands.setTextSelection(center + 2);
    editor.engine.commands.setCellBorders('outer', RED);
    const borders = cellBorders(editor);
    expect(Object.values(borders[4])).toEqual(Array(4).fill('2px solid #ff0000'));
    expect(borders[1].bottom).toBe('2px solid #ff0000');
    expect(borders[1].top).toBe('1px solid #bfbfbf');
    expect(borders[3].right).toBe('2px solid #ff0000');
    expect(borders[5].left).toBe('2px solid #ff0000');
    expect(borders[7].top).toBe('2px solid #ff0000');
    expect(borders[0]).toBeNull();
    expectStable(editor.getHTML());
  });

  it('안쪽만, 없음, 기본값으로 되돌리기를 처리한다', () => {
    const editor = open();
    editor.insertTable(2, 2);
    const cells = cellPositions(editor);
    const all = () => editor.engine.commands.setCellSelection({ anchorCell: cells[0], headCell: cells[3] });
    all();
    editor.engine.commands.setCellBorders('inner', RED);
    expect(cellBorders(editor)[0]).toEqual({ top: '1px solid #bfbfbf', left: '1px solid #bfbfbf', right: '2px solid #ff0000', bottom: '2px solid #ff0000' });
    all();
    editor.engine.commands.setCellBorders('none');
    const saved = expectStable(editor.getHTML());
    expect(saved).not.toContain('solid');
    expect(cellBorders(open(saved))[0]).toEqual({ top: 'none', right: 'none', bottom: 'none', left: 'none' });
    all();
    editor.engine.commands.setCellBorders('all');
    expect(cellBorders(editor)).toEqual([null, null, null, null]);
  });

  it('한쪽 선과 안쪽 가로선만 바꾸고, 같은 선인지 알려준다', () => {
    const editor = open();
    editor.insertTable(3, 3);
    let cells = cellPositions(editor);
    editor.engine.commands.setCellSelection({ anchorCell: cells[0], headCell: cells[4] });
    editor.engine.commands.setCellBorders('bottom', RED);
    expect(cellBorders(editor).map((b) => b && Object.keys(b).filter((side) => b[side] === '2px solid #ff0000').join())).toEqual([
      null, null, null, 'bottom', 'bottom', null, 'top', 'top', null,
    ]);
    expect(editor.hasCellBorders('bottom', RED)).toBe(true);
    expect(editor.hasCellBorders('top', RED)).toBe(false);
    editor.engine.commands.setCellBorders('horizontal', { ...RED, style: 'double' });
    expect(cellBorders(editor)[0].bottom).toBe('3px double #ff0000');
    expect(cellBorders(editor)[0].right).toBe('1px solid #bfbfbf');
    // 저장했다가 불러와 색 표기가 바뀌어도 같은 선으로 본다
    editor.setHTML(expectStable(editor.getHTML()));
    cells = cellPositions(editor);
    editor.engine.commands.setCellSelection({ anchorCell: cells[0], headCell: cells[4] });
    expect(editor.hasCellBorders('bottom', RED)).toBe(true);
    editor.engine.commands.setCellBorders('bottom', null);
    expect(cellBorders(editor)[6].top).toBe('none');
    editor.engine.commands.setTextSelection(cells[0] + 2);
    expect(editor.hasCellBorders('inner', RED)).toBeNull();
  });

  it('고른 선만 바꾸고 한 번에 실행 취소한다', () => {
    const editor = open();
    editor.insertTable(2, 2);
    const before = editor.getHTML();
    const cells = cellPositions(editor);
    editor.engine.commands.setCellEdges([{ pos: cells[0], side: 'right' }, { pos: cells[2], side: 'right' }], RED);
    expect(cellBorders(editor).map((b) => [b.left, b.right].indexOf('2px solid #ff0000'))).toEqual([1, 0, 1, 0]);
    editor.engine.commands.setCellEdges([{ pos: cells[0], side: 'right' }], null);
    expect(cellBorders(editor)[1].left).toBe('none');
    editor.engine.commands.undo();
    expect(cellBorders(editor)[1].left).toBe('2px solid #ff0000');
    editor.engine.commands.undo();
    expect(editor.getHTML()).toBe(before);
    expect(editor.engine.commands.setCellEdges([{ pos: 0, side: 'top' }], RED)).toBe(false);
  });

  it('행과 열을 추가하면 바깥 선과 안쪽 선을 이어받는다', () => {
    const [outer, inner] = ['3px solid #0000ff', '2px solid #ff0000'];
    for (const command of ['addRowBefore', 'addRowAfter', 'addColumnBefore', 'addColumnAfter'] as const) {
      for (const at of [0, 1, 3]) {
        const editor = open();
        editor.insertTable(2, 2);
        const cells = cellPositions(editor);
        const all = () => editor.engine.commands.setCellSelection({ anchorCell: cells[0], headCell: cells[3] });
        all();
        editor.engine.commands.setCellBorders('inner', RED);
        editor.engine.commands.setCellBorders('outer', { width: 3, style: 'solid', color: '#0000ff' });
        const before = editor.getHTML();
        editor.engine.commands.setTextSelection(cells[at] + 2);
        editor.engine.chain()[command]().run();
        const [rows, cols] = command.startsWith('addRow') ? [3, 2] : [2, 3];
        const borders = cellBorders(editor);
        expect(borders).toHaveLength(6);
        borders.forEach((b, i) => {
          const [r, c] = [Math.floor(i / cols), i % cols];
          expect(b, `${command} ${at} ${i}`).toEqual({
            top: r === 0 ? outer : inner,
            bottom: r === rows - 1 ? outer : inner,
            left: c === 0 ? outer : inner,
            right: c === cols - 1 ? outer : inner,
          });
        });
        expectStable(editor.getHTML());
        editor.engine.commands.undo();
        expect(editor.getHTML()).toBe(before);
      }
    }
  });

  it('병합된 셀 옆에 행을 추가해도 테두리를 이어받고, 기본 테두리는 그대로 둔다', () => {
    const editor = open();
    editor.insertTable(3, 3);
    editor.engine.commands.setTextSelection(cellPositions(editor)[4] + 2);
    editor.engine.commands.addRowAfter();
    expect(cellBorders(editor)).toEqual(Array(12).fill(null));

    let cells = cellPositions(editor);
    editor.engine.commands.setCellSelection({ anchorCell: cells[0], headCell: cells[11] });
    editor.engine.commands.setCellBorders('all', RED);
    editor.engine.commands.setCellSelection({ anchorCell: cells[0], headCell: cells[4] });
    editor.engine.commands.mergeCells();
    cells = cellPositions(editor);
    editor.engine.commands.setTextSelection(cells[1] + 2); // 병합 셀 가운데에 행이 들어간다
    editor.engine.commands.addRowAfter();
    editor.engine.commands.setTextSelection(cells[0] + 2);
    editor.engine.commands.addRowBefore();
    for (const b of cellBorders(editor)) expect(Object.values(b)).toEqual(Array(4).fill('2px solid #ff0000'));
    expectStable(editor.getHTML());
  });

  it('표 스타일을 표 전체에 입히고 기본으로 되돌린다', () => {
    const editor = open();
    editor.insertTable(4, 2);
    const plain = editor.getHTML();
    editor.engine.commands.setTableStyle(TABLE_STYLES.striped);
    const html = expectStable(editor.getHTML());
    expect(html.match(/background-color/g)).toHaveLength(4); // 첫 행과 셋째 행
    editor.engine.commands.setTableStyle(TABLE_STYLES.lines);
    expect(cellBorders(editor)[0]).toEqual({ top: '2px solid #404040', right: 'none', bottom: '1px solid #404040', left: 'none' });
    expectStable(editor.getHTML());
    editor.engine.commands.setTableStyle(TABLE_STYLES.plain);
    expect(editor.getHTML()).toBe(plain);
  });

  it('모든 표 스타일이 저장해도 그대로이고, 기본으로 되돌아온다', () => {
    const editor = open();
    editor.insertTable(4, 3);
    const plain = editor.getHTML();
    const seen = new Set<string>();
    for (const style of Object.values(TABLE_STYLES)) {
      editor.engine.commands.setTableStyle(style);
      seen.add(expectStable(editor.getHTML()));
    }
    expect(seen.size).toBe(Object.keys(TABLE_STYLES).length);
    editor.engine.commands.setTableStyle(TABLE_STYLES.plain);
    expect(editor.getHTML()).toBe(plain);
  });

  it('어두운 제목은 글자를 흰색으로 하고, 밝은 배경으로 바꾸면 되돌린다', () => {
    const editor = open();
    editor.insertTable(3, 2);
    editor.engine.commands.setTableStyle(TABLE_STYLES.totalBlue);
    const white = () => editor.getHTML().match(/[ "]color: rgb\(255, 255, 255\)/g)?.length ?? 0;
    expect(white()).toBe(2);
    editor.setHTML(editor.getHTML());
    expect(white()).toBe(2);
    editor.engine.commands.setTextSelection(cellPositions(editor)[0] + 2);
    editor.engine.commands.setCellBackground('#6b21a8');
    expect(white()).toBe(2);
    editor.engine.commands.setCellBackground('#ffe699');
    expect(white()).toBe(1);
  });

  it('병합된 셀과 세로 정렬을 유지한다', () => {
    const editor = open();
    editor.insertTable(3, 3);
    const cells = cellPositions(editor);
    editor.engine.commands.setCellSelection({ anchorCell: cells[0], headCell: cells[4] });
    editor.engine.commands.mergeCells();
    editor.engine.commands.setCellBorders('outer', RED);
    editor.engine.commands.setCellAttribute('verticalAlign', 'middle');
    const borders = cellBorders(editor);
    expect(borders.filter((b) => b?.left === '2px solid #ff0000')).toHaveLength(3); // 병합 셀과 오른쪽 두 셀
    expect(expectStable(editor.getHTML())).toContain('vertical-align: middle');
  });
});

describe('이미지 캡션', () => {
  const image = '<img src="https://example.com/a.png" data-align="center"><p>끝</p>';
  it('이미지 아래에 한 번만 넣고, 정렬을 따라가며, Enter 뒤에는 보통 문단이 된다', () => {
    const editor = open(image);
    const run = () => editor.engine.commands;
    run().setNodeSelection(0);
    expect(run().insertCaption()).toBe(true);
    run().insertContent('설명');
    expect(expectStable(editor.getHTML())).toContain('<p data-caption="center"');
    run().setNodeSelection(0);
    run().insertCaption();
    expect(editor.getHTML().match(/data-caption/g)).toHaveLength(1);
    run().setNodeSelection(0);
    run().setImageAlign('right');
    expect(expectStable(editor.getHTML())).toMatch(/data-align="right".*data-caption="right"[^>]*text-align: right/);
    run().insertCaption();
    run().splitBlock();
    expect(editor.getHTML().match(/data-caption/g)).toHaveLength(1);
    run().setTextSelection(3);
    expect(run().insertCaption()).toBe(false);
  });
});

describe('이미지 옆으로 글 흘리기', () => {
  const image = '<img src="https://example.com/a.png" width="200" height="100">';
  it('저장하고 다시 열며, 다른 곳에서 만든 글도 읽는다', () => {
    const editor = open(`${image}<p>글</p>`);
    editor.engine.chain().setNodeSelection(0).setImageAlign('wrap-right').run();
    expect(expectStable(editor.getHTML())).toContain('data-align="wrap-right" style="float: right;');
    for (const old of ['style="float: left"', 'align="left"']) expect(expectStable(`<img src="https://example.com/a.png" ${old}><p>글</p>`)).toContain('data-align="wrap-left"');
    editor.engine.chain().setNodeSelection(0).setImageAlign('left').run();
    expect(editor.getHTML()).not.toContain('float');
  });

  it('캡션과 함께 쓰지 않고, 나란히 넣으면 풀린다', () => {
    const editor = open(`${image}<p data-caption="left">설명</p>`);
    editor.engine.commands.setNodeSelection(0);
    expect(editor.engine.can().setImageAlign('wrap-left')).toBe(false);
    const wrapped = open(`<img src="https://example.com/a.png" data-align="wrap-left"><p>글</p>`);
    wrapped.engine.commands.setNodeSelection(0);
    expect(wrapped.engine.can().insertCaption()).toBe(false);
  });
});

describe('서식 복사', () => {
  it('글자 서식만, 문단 전체를 고르면 문단 서식까지 입히고 링크는 건드리지 않는다', () => {
    const editor = open('<h2 style="text-align: center;"><strong>제목</strong></h2><p><em>가나</em> <a href="https://example.com">다라</a></p>');
    const run = () => editor.engine.commands;
    run().setTextSelection({ from: 1, to: 3 });
    const format = editor.copyFormat();
    run().setTextSelection({ from: 5, to: 6 });
    editor.applyFormat(format);
    expect(editor.getHTML()).toContain('<p><strong>가</strong><em>나</em> <a');
    run().setTextSelection({ from: 5, to: 10 });
    editor.applyFormat(format);
    expect(editor.getHTML()).toMatch(/<h2 style="text-align: center;"><strong>가나 <\/strong><a [^>]*><strong>다라<\/strong><\/a><\/h2>/);
    run().undo();
    expect(editor.getHTML()).toContain('<em>나</em>');
    // 커서만 있으면 그 낱말에 입힌다
    run().setTextSelection(9);
    editor.applyFormat(format);
    expect(editor.getHTML()).toContain('<strong>다라</strong>');
  });
});

describe('찾기/바꾸기', () => {
  it('서식 경계와 nbsp를 넘어 찾고, 특수 기호는 글자 그대로 다룬다', () => {
    const editor = open('<p>보<strong>고</strong>서 a.b</p><table><tbody><tr><td><p>보고서&nbsp;A.B axb</p></td></tr></tbody></table>');
    const count = (query: string, matchCase = false) => {
      editor.engine.commands.search(query, { matchCase });
      return editor.searchStatus().count;
    };
    expect(count('보고서')).toBe(2);
    expect(count('보고서 a')).toBe(2);
    expect(count('a.b')).toBe(2);
    expect(count('a.b', true)).toBe(1);
    expect(count('없음')).toBe(0);
    expect(count('')).toBe(0);
  });

  it('하나씩 바꿀 때 바꾼 글자를 다시 찾지 않는다', () => {
    const editor = open('<p>가 가 가</p>');
    editor.engine.commands.setTextSelection(1);
    editor.engine.commands.search('가');
    editor.engine.commands.searchReplace('가가');
    expect(editor.getText()).toBe('가가 가 가');
    expect(editor.searchStatus()).toEqual({ count: 4, current: 3 });
    editor.engine.commands.searchReplace('나');
    expect(editor.getText()).toBe('가가 나 가');
  });

  it('모두 바꾸기는 서식을 유지하고 한 번에 실행 취소된다', () => {
    const editor = open('<p>old <strong>old</strong> old$&amp;</p>');
    editor.engine.commands.search('old');
    editor.engine.commands.searchReplaceAll('$& new');
    expect(editor.getHTML()).toBe('<p>$&amp; new <strong>$&amp; new</strong> $&amp; new$&amp;</p>');
    editor.engine.commands.undo();
    expect(editor.getHTML()).toBe('<p>old <strong>old</strong> old$&amp;</p>');
    editor.engine.commands.search('old');
    editor.engine.commands.searchReplaceAll('');
    expect(editor.getText()).not.toContain('old');
  });
});

describe('보안과 정리 알림', () => {
  it('스크립트, 이벤트 속성, 위험한 링크를 제거한다', () => {
    const editor = open();
    editor.setHTML(
      '<p onclick="x()">글<script>x()</script></p><img src="x" onerror="x()"><p><a href="javascript:x()">링크</a><a href=" jav&#x09;ascript:x()">둘</a></p><iframe src="https://example.com"></iframe><svg onload="x()"></svg>',
    );
    expect(editor.getHTML()).not.toMatch(/script|onclick|onerror|onload|iframe|svg/i);
    expect(editor.getHTML()).toContain('링크');
  });

  it('지원하지 않는 항목을 알려준다', () => {
    const { removed } = open().setHTML('<section class="a"><p class="b" style="letter-spacing: 2px">글 <b>굵게</b></p></section>');
    expect(removed).toEqual(['<section>', 'p[class]', 'style: letter-spacing']);
  });
});

it('이미지의 % 너비를 px로 읽지 않는다', () => {
  const editor = open('<img src="/a.png" width="100%"><img src="/b.png" style="width: 50%; height: auto"><img src="/c.png" style="width: 300px"><img src="/d.png" width="75pt"><img src="/e.png" width="20.4" height="10">');
  expect(editor.getHTML().match(/<img[^>]*>/g)!.map((tag) => /width="(\d+)"/.exec(tag)?.[1] ?? null)).toEqual([null, null, '300', '100', '20']);
});

it('들여쓰기 단축키는 바꿀 것이 없어도 브라우저로 넘어가지 않는다', () => {
  const editor = open('<p>가</p>');
  const event = new KeyboardEvent('keydown', { key: '[', ctrlKey: true, cancelable: true, bubbles: true });
  editor.engine.view.dom.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
});

it('탭은 다시 열어도 사라지지 않는다', () => {
  const editor = open();
  editor.engine.commands.insertContent({ type: 'text', text: '이름\t나이' });
  const saved = editor.getHTML();
  expect(saved).toBe('<p>이름\u2003나이</p>');
  expect(open(saved).getHTML()).toBe(saved);
});

it('여러 셀을 선택하고 목록을 누르면 모든 셀이 바뀌고, 다시 누르면 풀린다', () => {
  const editor = open('<table><tbody><tr><td><p>가</p></td><td><ul><li><p>나</p></li></ul></td><td><p>다</p></td></tr></tbody></table>');
  const { commands } = editor.engine;
  const cells: number[] = [];
  editor.engine.state.doc.descendants((node, pos) => void (node.type.name === 'tableCell' && cells.push(pos)));
  const count = (tag: string) => editor.getHTML().split(`<${tag}>`).length - 1;
  commands.setCellSelection({ anchorCell: cells[0], headCell: cells[2] });
  editor.engine.commands.toggleBulletList();
  expect(count('ul')).toBe(3);
  editor.engine.commands.toggleOrderedList();
  expect([count('ul'), count('ol')]).toEqual([0, 3]);
  editor.engine.commands.toggleOrderedList();
  expect(count('ol')).toBe(0);
  expect(editor.getText().replace(/\s/g, '')).toBe('가나다');
});

describe('중복 태그 정리', () => {
  const RED = 'color: rgb(255, 0, 0);';
  it.each([
    ['겹친 태그', '<p><b><strong><b>가</b></strong></b><b>나</b></p>', '<p><strong>가나</strong></p>'],
    ['다르게 적은 같은 색', '<p><span style="color:rgb(255,0,0)">가</span><span style="color:#ff0000">나<b>다</b></span></p>', `<p><span style="${RED}">가나<strong>다</strong></span></p>`],
    ['뜻이 없는 span', '<p><span style="font-weight:bold">가</span><span>나</span></p>', '<p><strong>가</strong>나</p>'],
    ['효과 없는 스타일', '<p>가<span style="background-color:transparent;letter-spacing:0px">나</span><span style="color:#ff0000;letter-spacing:0">다</span></p>', `<p>가나<span style="${RED}">다</span></p>`],
    ['정리한 뒤에 맞닿은 태그', '<p><b>가</b><span style="background-color:transparent"><b>나</b></span></p>', '<p><strong>가나</strong></p>'],
  ])('%s', (_name, input, output) => {
    const editor = open();
    expect(editor.setHTML(input).removed.filter((item) => !item.includes('font-weight'))).toEqual([]);
    expect(editor.getHTML()).toBe(output);
    editor.setHTML(output);
    expect(editor.getHTML()).toBe(output);
  });

  it('서식이 다르거나 떨어져 있으면 합치지 않고, 빈 줄과 겹친 인용은 그대로 둔다', () => {
    const html = `<p><span style="${RED}">가</span> <span style="${RED}">나</span><span style="${RED} font-size: 12pt;">다</span></p><p><br></p><p><br></p><blockquote><blockquote><p>라</p></blockquote></blockquote><p>마</p>`;
    const editor = open();
    editor.setHTML(html);
    expect(editor.getHTML()).toBe(html);
  });

  it('나란히 있는 댓글과 변경 기록, 첨부 파일은 합치지 않는다', () => {
    const editor = open();
    const file = '<a href="https://a.com/a.pdf" download="a.pdf" data-attachment="">a.pdf</a>';
    editor.setHTML(`<p>${file}${file}<ins data-id="&quot;m1|가&quot;">나</ins><ins data-id="&quot;m2|나&quot;">다</ins></p>`);
    const html = editor.getHTML();
    expect(html.match(/data-attachment/g)).toHaveLength(2);
    expect(html.match(/<ins/g)).toHaveLength(2);
  });
});
