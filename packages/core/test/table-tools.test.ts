import { fixTables, TableMap } from '@tiptap/pm/tables';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EditorCore, type MoveDirection } from '../src';
import { toNumber } from '../src/table-total';

const editors: EditorCore[] = [];
function open(content: string, enabled = false) {
  const editor = new EditorCore(document.body.appendChild(document.createElement('div')), { content, trackChanges: { author: '가', enabled } });
  editors.push(editor);
  return editor;
}
// jsdom에는 없고, 실행 취소가 화면을 옮길 때 쓰인다.
Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();
afterEach(() => editors.splice(0).forEach((e) => e.destroy()));

const table = (rows: string[][]) => `<table><tbody>${rows.map((row) => `<tr>${row.map((cell) => (cell.startsWith('<') ? cell : `<td colwidth="100"><p>${cell}</p></td>`)).join('')}</tr>`).join('')}</tbody></table><p></p>`;
const th = (text: string) => `<th colwidth="100"><p>${text}</p></th>`;
const cells = (editor: EditorCore) => {
  const out: number[] = [];
  editor.engine.state.doc.descendants((node, pos) => void (/^table(Cell|Header)$/.test(node.type.name) && out.push(pos)));
  return out;
};
const cursor = (editor: EditorCore, index: number) => editor.engine.commands.setTextSelection(cells(editor)[index] + 2);
const select = (editor: EditorCore, from: number, to: number) => editor.engine.commands.setCellSelection({ anchorCell: cells(editor)[from], headCell: cells(editor)[to] });
const shape = (html: string) => {
  const box = document.createElement('div');
  box.innerHTML = html;
  return [...box.querySelectorAll('tr')].map((row) => [...row.cells].map((cell) => `${cell.textContent}${cell.colSpan > 1 || cell.rowSpan > 1 ? ` ${cell.colSpan}x${cell.rowSpan}` : ''}`));
};
const show = (editor: EditorCore) => shape(editor.getHTML());
const widths = (editor: EditorCore) => cells(editor).map((pos) => editor.engine.state.doc.nodeAt(pos)!.attrs.colwidth);

/** 추적 중에 고친 뒤 모두 취소하면 원래 글, 모두 적용하면 추적하지 않고 고친 글이어야 한다. */
function checkTracked(html: string, change: (editor: EditorCore) => void) {
  const plain = open(html);
  const before = plain.getHTML();
  change(plain);
  const tracked = open(html, true);
  change(tracked);
  expect(tracked.getHTML({ changes: 'reject' })).toBe(before);
  expect(tracked.getHTML({ changes: 'accept' })).toBe(plain.getHTML());
  expect(plain.getHTML()).not.toBe(before);
}

describe('행·열 옮기기', () => {
  it('툴바가 글자를 칠 때마다 묻는 것은 큰 표에서도 셀마다 표를 다시 훑지 않는다', () => {
    const editor = open(table(Array.from({ length: 40 }, (_, i) => [`가${i}`, `${i}`, `${i}`])));
    cursor(editor, 60);
    const findCell = vi.spyOn(TableMap.prototype, 'findCell');
    try {
      expect(editor.canMoveTableLine('up')).toBe(true);
      expect(editor.canMoveTableLine('left')).toBe(false);
      expect(editor.canSortTable()).toBe(true);
      expect(findCell.mock.calls.length).toBeLessThan(20);
    } finally {
      findCell.mockRestore();
    }
  });

  it('커서가 있는 행과 열을 옮기고 커서가 따라간다', () => {
    const editor = open(table([['가', '나'], ['다', '라'], ['마', '바']]));
    cursor(editor, 0);
    expect(editor.canMoveTableLine('up')).toBe(false);
    expect(editor.moveTableLine('down')).toBe(true);
    expect(editor.moveTableLine('down')).toBe(true);
    expect(editor.moveTableLine('down')).toBe(false);
    expect(show(editor)).toEqual([['다', '라'], ['마', '바'], ['가', '나']]);
    editor.moveTableLine('right');
    editor.engine.commands.insertContent('!');
    expect(show(editor)).toEqual([['라', '다'], ['바', '마'], ['나', '!가']]);
    editor.engine.commands.undo(); // 바로 이어 쓴 글자는 함께 취소된다
    expect(show(editor)).toEqual([['다', '라'], ['마', '바'], ['가', '나']]);
  });

  it('여러 행을 선택하면 함께 옮기고 선택을 유지한다', () => {
    const editor = open(table([['가'], ['나'], ['다'], ['라']]));
    select(editor, 0, 1);
    editor.moveTableLine('down');
    editor.moveTableLine('down');
    expect(show(editor)).toEqual([['다'], ['라'], ['가'], ['나']]);
  });

  it('병합된 셀은 자르지 않고, 옮길 줄을 모두 덮는 셀은 그대로 둔다', () => {
    const merged = [['<td colspan="3" colwidth="50,60,70"><p>제목</p></td>'], ['<td rowspan="2" colwidth="50"><p>묶음</p></td>', '가', '나'], ['다', '라'], ['마', '바', '사']].map((row, r) =>
      row.map((cell, i) => (cell.startsWith('<') ? cell : `<td colwidth="${[50, 60, 70][r === 3 ? i : r === 1 ? i : i + 1]}"><p>${cell}</p></td>`)),
    );
    const editor = open(table(merged));
    cursor(editor, 2); // 가
    editor.moveTableLine('down');
    expect(show(editor)).toEqual([['제목 3x1'], ['묶음 1x2', '다', '라'], ['가', '나'], ['마', '바', '사']]);
    editor.moveTableLine('down'); // 묶음을 모두 옮긴다
    expect(show(editor)).toEqual([['제목 3x1'], ['마', '바', '사'], ['묶음 1x2', '다', '라'], ['가', '나']]);
    editor.setHTML(table(merged));
    cursor(editor, 1);
    editor.moveTableLine('right');
    expect(show(editor)[1]).toEqual(['가', '묶음 1x2', '나']);
    expect(widths(editor)[0]).toEqual([60, 50, 70]);
  });

  it('배경과 행 높이는 함께 옮기고 테두리는 제자리에 둔다', () => {
    const line = (top: string) => `border-top: ${top}; border-right: none; border-bottom: none; border-left: none`;
    const editor = open(`<table><tbody><tr style="height: 80px"><td style="${line('3px solid #000000')}; background-color: #ddeeff"><p>가</p></td></tr><tr><td style="${line('none')}"><p>나</p></td></tr></tbody></table><p></p>`);
    cursor(editor, 0);
    editor.moveTableLine('down');
    const box = document.createElement('div');
    box.innerHTML = editor.getHTML();
    const [first, second] = box.querySelectorAll('td');
    expect(first.style.borderTopWidth).toBe('3px');
    expect(first.style.backgroundColor).toBe('');
    expect(second.style.backgroundColor).not.toBe('');
    expect(second.parentElement!.style.height).toBe('80px');
  });

  it('병합이 섞인 표를 아무렇게나 옮겨도 글이 빠지거나 표가 깨지지 않고, 되돌아온다', () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const back: Record<MoveDirection, MoveDirection> = { up: 'down', down: 'up', left: 'right', right: 'left' };
    let moved = 0;
    for (let round = 0; round < 12; round++) {
      const editor = open(table(Array.from({ length: 4 }, (_, r) => Array.from({ length: 4 }, (_, c) => `${r}${c}`))));
      for (let i = 0; i < 3; i++) {
        const all = cells(editor);
        select(editor, random(all.length), random(all.length));
        editor.engine.commands.mergeCells();
      }
      const letters = () => [...editor.engine.state.doc.textContent].sort().join('');
      const before = letters();
      for (let i = 0; i < 8; i++) {
        cursor(editor, random(cells(editor).length));
        const direction = (['up', 'down', 'left', 'right'] as const)[random(4)];
        const html = editor.getHTML();
        if (!editor.moveTableLine(direction)) continue;
        moved++;
        expect(letters()).toBe(before);
        const node = editor.engine.state.doc.firstChild!;
        expect(TableMap.get(node).problems).toBeNull();
        expect(fixTables(editor.engine.state)).toBeUndefined();
        const after = editor.getHTML();
        editor.engine.commands.undo();
        expect(editor.getHTML()).toBe(html);
        editor.engine.commands.redo();
        expect(editor.getHTML()).toBe(after);
        expect(editor.canMoveTableLine(back[direction])).toBe(true);
      }
    }
    expect(moved).toBeGreaterThan(30);
  }, 30_000);
});

describe('표 크기와 위치', () => {
  it('열 너비를 같게 맞추고 전체 너비는 유지한다', () => {
    const editor = open('<table><tbody><tr><td colwidth="50"><p>가</p></td><td colwidth="100"><p>나</p></td><td colwidth="151"><p>다</p></td></tr></tbody></table><p></p>');
    select(editor, 0, 1);
    editor.distributeColumns();
    expect(widths(editor)).toEqual([[75], [75], [151]]);
    cursor(editor, 0);
    editor.distributeColumns();
    expect(widths(editor)).toEqual([[101], [100], [100]]);
  });

  it('표를 가운데나 오른쪽에 두고, 저장한 뒤 다시 열어도 같다', () => {
    expect(open('<p>가</p>').getTableAlign()).toBe(null);
    const editor = open(table([['가']]));
    cursor(editor, 0);
    expect(editor.getTableAlign()).toBe('left');
    for (const [align, right] of [['center', 'auto'], ['right', '0']] as const) {
      editor.setTableAlign(align);
      expect(editor.getHTML()).toMatch(new RegExp(`width: 100px; margin-left: auto; margin-right: ${right}`));
      const again = open(editor.getHTML());
      expect(again.getHTML()).toBe(editor.getHTML());
    }
    editor.setTableAlign('left');
    expect(editor.getHTML()).not.toContain('margin');
    const old = open('<div align="center"><table><tbody><tr><td align="right"><p>가</p></td></tr></tbody></table></div><p></p>');
    cursor(old, 0);
    expect(old.getTableAlign()).toBe('center');
    editor.engine.view.dispatch(editor.engine.state.tr.setNodeAttribute(0, 'align', 'auto; background: url(//x)'));
    expect(editor.getHTML()).not.toContain('url');
  });
});

describe('정렬', () => {
  const column = (editor: EditorCore, index = 0) => show(editor).map((row) => row[index]);

  it('수는 크기로, 글자는 가나다순으로 정렬하고 빈 칸은 끝에 둔다', () => {
    const editor = open(table([['1,200원'], ['다'], [''], ['△5'], ['90원'], ['가 10'], ['가 9']]));
    cursor(editor, 0);
    editor.sortTable('asc');
    expect(column(editor)).toEqual(['△5', '90원', '1,200원', '가 9', '가 10', '다', '']);
    editor.sortTable('desc');
    expect(column(editor)).toEqual(['다', '가 10', '가 9', '1,200원', '90원', '△5', '']);
  });

  it('제목 행과 합계 행은 그대로 두고, 행을 통째로 옮긴다', () => {
    const rows = [['부산', '80'], ['서울', '120'], ['대구', '100'], ['합계', '300']];
    for (const heading of [[th('지점'), th('매출')], ['지점', '매출']]) {
      const editor = open(table([heading, ...rows]));
      cursor(editor, 3);
      editor.sortTable('desc');
      expect(show(editor)).toEqual([['지점', '매출'], ['서울', '120'], ['대구', '100'], ['부산', '80'], ['합계', '300']]);
      cursor(editor, 2);
      editor.sortTable('asc');
      expect(column(editor)).toEqual(['지점', '대구', '부산', '서울', '합계']);
    }
  });

  it('여러 행을 선택하면 그 행만 정렬한다. 행을 병합한 셀이 잘리면 정렬하지 않는다', () => {
    const editor = open(table([['4'], ['3'], ['2'], ['1']]));
    select(editor, 1, 3);
    editor.sortTable('asc');
    expect(column(editor)).toEqual(['4', '1', '2', '3']);
    const merged = open(table([['<td rowspan="2"><p>묶음</p></td>', '2'], ['1'], ['나', '3']]));
    cursor(merged, 1);
    expect(merged.canSortTable()).toBe(false);
    expect(merged.sortTable('asc')).toBe(false);
    select(merged, 1, 2); // 두 행을 모두 덮는 셀은 괜찮다
    merged.sortTable('asc');
    expect(show(merged)).toEqual([['묶음 1x2', '1'], ['2'], ['나', '3']]);
  });
});

describe('합계와 평균', () => {
  it('셀에 적힌 수를 읽는다', () => {
    const values = { '1,234': 1234, '1,234.5원': 1234.5, '₩3,000': 3000, '-5%': -5, '△10': -10, '(20)': -20, '.5': 0.5, '-$3': -3 };
    for (const [text, value] of Object.entries(values)) expect([text, toNumber(text)?.value]).toEqual([text, value]);
    for (const text of ['', '-', '3월', '1분기', '12,34', '2026-12-28', '010-1234', '(5', '원']) expect([text, toNumber(text)]).toEqual([text, null]);
  });

  it('빈 칸에 커서를 두면 위의 수로, 위에 없으면 왼쪽의 수로 계산한다', () => {
    const editor = open(table([[th('지점'), th('2025'), th('계')], ['서울', '1,200', ''], ['부산', '900.5', ''], ['합계', '', ''], ['평균', '', '']]));
    cursor(editor, 10);
    expect(editor.getTableTotal('sum')).toEqual(['2,100.5']);
    editor.insertTableTotal('sum');
    cursor(editor, 13);
    editor.insertTableTotal('average'); // 위의 합계 행은 빼고 계산한다
    expect(show(editor).slice(3)).toEqual([['합계', '2,100.5', ''], ['평균', '1,050.25', '']]);
    cursor(editor, 5);
    expect(editor.getTableTotal('sum')).toEqual(['1,200']);
    cursor(editor, 3);
    expect(editor.getTableTotal('sum')).toBe(null); // 글자가 있는 칸은 지우지 않는다
    expect(editor.insertTableTotal('sum')).toBe(false);
  });

  it('칸을 선택하면 열마다 아래 빈 행에 넣고, 없으면 새 행을 만든다', () => {
    const editor = open(table([['가', '0.1', '10%'], ['나', '0.2', '20%'], ['', '', '']]));
    select(editor, 1, 5);
    editor.insertTableTotal('sum', '합계');
    expect(show(editor)[2]).toEqual(['', '0.3', '30%']);
    editor.setHTML(table([['가', '1', '10'], ['나', '2', '20']]));
    select(editor, 1, 5);
    editor.insertTableTotal('average', '평균');
    expect(show(editor)).toEqual([['가', '1', '10'], ['나', '2', '20'], ['평균', '1.5', '15']]);
    editor.engine.commands.undo();
    expect(show(editor)).toHaveLength(2);
  });

  it('오른쪽 빈 칸을 함께 선택하거나 한 행만 선택하면 행마다 계산한다', () => {
    const editor = open(table([['1', '2', ''], ['3', '4', '']]));
    select(editor, 0, 5);
    editor.insertTableTotal('sum');
    expect(show(editor)).toEqual([['1', '2', '3'], ['3', '4', '7']]);
    editor.setHTML(table([['1', '2', ''], ['3', '4', '5']]));
    select(editor, 0, 1);
    editor.insertTableTotal('sum');
    expect(show(editor)[0]).toEqual(['1', '2', '3']);
    select(editor, 3, 5);
    expect(editor.getTableTotal('sum')).toBe(null);
  });

  it('원본 칸의 정렬과 글자 크기를 따른다', () => {
    const editor = open(table([['<td><p style="text-align: right"><span style="font-size: 12pt; color: #ff0000">1</span></p></td>'], ['']]));
    cursor(editor, 1);
    editor.insertTableTotal('sum');
    const cell = editor.getHTML().split('<tr>')[2];
    expect(cell).toContain('text-align: right');
    expect(cell).toContain('font-size: 12pt');
    expect(cell).not.toContain('color: ');
  });
});

describe('합계 자동 계산', () => {
  const type = (editor: EditorCore, index: number, text: string) => {
    const pos = cells(editor)[index];
    const cell = editor.engine.state.doc.nodeAt(pos)!;
    editor.engine.view.dispatch(editor.engine.state.tr.insertText(text, pos + 2, pos + cell.nodeSize - 2));
  };
  const last = (editor: EditorCore) => show(editor).at(-1);
  const SALES = table([[th('지점'), th('1월'), th('2월')], ['나', '1,000', '10'], ['가', '2,000', '20']]);
  const withTotal = (enabled = false) => {
    const editor = open(SALES);
    select(editor, 4, 8);
    expect(editor.isTableTotalAuto('sum')).toBe(true);
    editor.insertTableTotal('sum', '합계');
    if (enabled) editor.setTracking(true);
    return editor;
  };

  it('숫자를 고치면 다시 계산하고, 한 번에 실행 취소한다', () => {
    const editor = withTotal();
    type(editor, 4, '1,500');
    expect(last(editor)).toEqual(['합계', '3,500', '30']);
    editor.engine.commands.undo();
    expect(last(editor)).toEqual(['합계', '3,000', '30']);
    expect(show(editor)[1][1]).toBe('1,000');
    editor.engine.commands.redo();
    expect(last(editor)).toEqual(['합계', '3,500', '30']);
    type(editor, 4, '미정');
    expect(last(editor)![1]).toBe('2,000');
    type(editor, 7, '');
    expect(last(editor)![1]).toBe('0');
    type(editor, 7, '7');
    expect(last(editor)![1]).toBe('7');
  });

  it('행을 넣고 지우고 옮기고 정렬해도 맞는다', () => {
    const editor = withTotal();
    cursor(editor, 7);
    editor.engine.commands.addRowAfter();
    type(editor, 10, '500');
    expect(last(editor)![1]).toBe('3,500');
    cursor(editor, 4);
    editor.sortTable('asc');
    expect(show(editor).map((row) => row[1])).toEqual(['1월', '500', '1,000', '2,000', '3,500']);
    cursor(editor, 4);
    editor.engine.commands.deleteRow();
    expect(last(editor)![1]).toBe('3,000');
    cursor(editor, 4);
    editor.moveTableLine('right');
    expect(last(editor)).toEqual(['합계', '30', '3,000']);
  });

  it('저장하고 다시 열어도 이어서 계산하고, 열기만 해서는 바꾸지 않는다', () => {
    const html = withTotal().getHTML();
    const editor = open(html);
    expect(editor.getHTML()).toBe(html);
    type(editor, 4, '0');
    expect(last(editor)![1]).toBe('2,000');
    expect(open(html.replace(/data-total="sum up/g, 'data-total="x')).getHTML()).not.toContain('data-total');
  });

  it('합계를 직접 고치거나 지우면 그 칸만 멈춘다', () => {
    const editor = withTotal();
    type(editor, 10, '약 3천');
    type(editor, 4, '1');
    type(editor, 5, '1');
    expect(last(editor)).toEqual(['합계', '약 3천', '21']);
    type(editor, 11, '');
    type(editor, 5, '2');
    expect(last(editor)![2]).toBe('');
  });

  it('행과 열의 합계가 이어지고, 서식은 그대로 둔다', () => {
    const editor = open(table([['1', '2', ''], ['3', '4', '']]));
    select(editor, 0, 5);
    editor.insertTableTotal('sum');
    select(editor, 0, 5);
    editor.insertTableTotal('sum');
    expect(last(editor)).toEqual(['4', '6', '10']);
    select(editor, 8, 8);
    editor.engine.commands.toggleBold();
    type(editor, 0, '11');
    expect(show(editor)).toEqual([['11', '2', '13'], ['3', '4', '7'], ['14', '6', '20']]);
    expect(editor.getHTML()).toContain('<strong>20</strong>');
  });

  it('소계는 자기 묶음만, 마지막 합계는 소계를 빼고 모두 더한다', () => {
    const editor = open(table([['가', '1'], ['나', '2'], ['소계', ''], ['다', '3'], ['라', '4'], ['소계', ''], ['총계', '']]));
    select(editor, 1, 5);
    editor.insertTableTotal('sum');
    select(editor, 7, 11);
    expect(editor.isTableTotalAuto('sum')).toBe(true);
    editor.insertTableTotal('sum');
    select(editor, 1, 13);
    editor.insertTableTotal('sum');
    type(editor, 1, '10');
    type(editor, 7, '30');
    expect(show(editor).map((row) => row[1])).toEqual(['10', '2', '12', '30', '4', '34', '46']);
  });

  it('방향으로 나타낼 수 없는 칸은 값만 넣는다', () => {
    const editor = open(table([['1'], ['2'], ['3'], ['']]));
    select(editor, 1, 3);
    expect(editor.getTableTotal('sum')).toEqual(['5']);
    expect(editor.isTableTotalAuto('sum')).toBe(false);
    editor.insertTableTotal('sum');
    type(editor, 2, '9');
    expect(last(editor)).toEqual(['5']);
  });

  it('추적 중에는 합계를 기록하지 않고, 적용하거나 취소한 숫자에 맞춘다', () => {
    const editor = withTotal(true);
    const before = editor.getHTML();
    type(editor, 4, '5,000');
    expect(editor.getHTML({ changes: 'accept' })).toContain('7,000');
    expect(editor.getHTML({ changes: 'reject' })).toBe(before);
    editor.rejectChange();
    expect(editor.getHTML()).toBe(before);
    cursor(editor, 7);
    editor.engine.commands.deleteRow();
    expect(shape(editor.getHTML({ changes: 'accept' })).at(-1)![1]).toBe('1,000');
    expect(editor.getHTML({ changes: 'reject' })).toBe(before);
  });

  it('합계 칸을 나누면 새 칸에는 넣지 않고, 다른 곳에 붙여넣으면 값을 남긴다', () => {
    const editor = withTotal();
    cursor(editor, 10);
    editor.splitCells(1, 2);
    type(editor, 4, '1');
    expect(last(editor)).toEqual(['합계', '2,001', '', '30']);
    const copy = open('<table><tbody><tr><td data-total="sum up all:30"><p>30</p></td></tr></tbody></table><p></p>');
    copy.engine.commands.addColumnAfter();
    type(copy, 1, '5');
    expect(show(copy)).toEqual([['30', '5']]);
  });

  it('다른 확장이 같은 편집에 이어서 문서를 고쳐도 계산한다', () => {
    const editor = withTotal();
    const { state, view } = editor.engine;
    const size = state.doc.content.size;
    const pos = cells(editor)[4];
    // 마지막 문단을 지우면 표 뒤에 빈 문단을 다시 넣는 확장이 이어서 실행된다.
    view.dispatch(state.tr.delete(size - 2, size).insertText('9', pos + 2, pos + 7));
    expect(last(editor)![1]).toBe('2,009');
  });
});

describe('변경 추적', () => {
  const HTML = table([[th('이름'), th('값')], ['다', '3'], ['가', '1'], ['나', '2']]);
  it.each<[string, (editor: EditorCore) => void]>([
    ['행 옮기기', (e) => (cursor(e, 2), e.moveTableLine('down'))],
    ['열 옮기기', (e) => (cursor(e, 2), e.moveTableLine('right'))],
    ['정렬', (e) => (cursor(e, 2), e.sortTable('asc'))],
    ['합계', (e) => (select(e, 3, 7), e.insertTableTotal('sum', '합계'))],
    ['표 위치', (e) => (cursor(e, 2), e.setTableAlign('center'))],
    ['행 높이', (e) => (cursor(e, 2), e.distributeRows())],
  ])('추적 중에도 취소하면 원래대로, 적용하면 같은 결과가 된다: %s', (_name, change) => checkTracked(HTML, change));
});
