import { CellSelection, TableMap } from '@tiptap/pm/tables';
import { afterEach, describe, expect, it } from 'vitest';
import { EditorCore } from '../src';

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
const GRID = table([['가', '나'], ['다', '라']]);
const cells = (editor: EditorCore) => {
  const out: number[] = [];
  editor.engine.state.doc.descendants((node, pos) => void (/^table(Cell|Header)$/.test(node.type.name) && out.push(pos)));
  return out;
};
const cursor = (editor: EditorCore, index: number) => editor.engine.commands.setTextSelection(cells(editor)[index] + 2);
const select = (editor: EditorCore, from: number, to: number) => editor.engine.commands.setCellSelection({ anchorCell: cells(editor)[from], headCell: cells(editor)[to] });
/** 셀마다 글자와 병합된 열 수, 행 수 */
const shape = (html: string) => {
  const box = document.createElement('div');
  box.innerHTML = html;
  return [...box.querySelectorAll('tr')].map((row) => [...row.cells].map((cell) => `${cell.textContent}${cell.colSpan > 1 || cell.rowSpan > 1 ? ` ${cell.colSpan}x${cell.rowSpan}` : ''}`));
};
const widths = (editor: EditorCore) => cells(editor).map((pos) => editor.engine.state.doc.nodeAt(pos)!.attrs.colwidth);

describe('셀 분할', () => {
  it('보통 셀을 열과 행으로 나누고, 옆 셀은 그 크기에 맞춰 병합된 것으로 둔다', () => {
    const editor = open(GRID);
    cursor(editor, 0);
    expect(editor.getSplitSize()).toEqual({ rows: 1, columns: 2 });
    expect(editor.splitCells(1, 2)).toBe(true);
    expect(shape(editor.getHTML())).toEqual([['가', '', '나'], ['다 2x1', '라']]);
    expect(widths(editor)).toEqual([[50], [50], [100], [50, 50], [100]]);
    editor.engine.commands.undo();
    expect(shape(editor.getHTML())).toEqual([['가', '나'], ['다', '라']]);
    cursor(editor, 3);
    editor.splitCells(3, 1);
    expect(shape(editor.getHTML())).toEqual([['가', '나'], ['다 1x3', '라'], [''], ['']]);
    expect(open(editor.getHTML()).getHTML()).toBe(editor.getHTML());
  });

  it('병합된 셀은 원래 칸 수를 먼저 보여주고, 다르게도 나눌 수 있다', () => {
    const merged = table([['<td colspan="3" rowspan="2" colwidth="100,100,100"><p>합</p></td>', '나'], ['다'], ['라', '마', '바', '사']]);
    const editor = open(merged);
    cursor(editor, 0);
    expect(editor.getSplitSize()).toEqual({ rows: 2, columns: 3 });
    editor.splitCells(2, 3);
    expect(shape(editor.getHTML())).toEqual([['합', '', '', '나'], ['', '', '', '다'], ['라', '마', '바', '사']]);
    editor.setHTML(merged);
    cursor(editor, 0);
    editor.splitCells(1, 2);
    expect(shape(editor.getHTML())).toEqual([['합 2x2', ' 1x2', '나'], ['다'], ['라', '마', '바', '사']]);
    editor.setHTML(merged);
    cursor(editor, 0);
    editor.splitCells(3, 1);
    expect(shape(editor.getHTML())).toEqual([['합 3x1', '나 1x2'], [' 3x1'], [' 3x1', '다'], ['라', '마', '바', '사']]);
  });

  it('여러 셀을 선택하면 셀마다 나누고, 나눈 칸을 모두 선택해 둔다', () => {
    const editor = open(GRID);
    select(editor, 0, 2);
    editor.splitCells(2, 2);
    expect(shape(editor.getHTML())).toEqual([['가', '', '나 1x2'], ['', ''], ['다', '', '라 1x2'], ['', '']]);
    let count = 0;
    (editor.engine.state.selection as CellSelection).forEachCell(() => count++);
    expect(count).toBe(8);
  });

  it('배경, 테두리, 제목 칸, 행 높이를 이어받는다', () => {
    const editor = open('<table><tbody><tr style="height: 80px"><th style="background-color: #dbe9f9; vertical-align: middle"><p>제목</p></th></tr></tbody></table><p></p>');
    cursor(editor, 0);
    editor.splitCells(2, 2);
    const box = document.createElement('div');
    box.innerHTML = editor.getHTML();
    expect([...box.querySelectorAll('th')].map((el) => [el.style.backgroundColor, el.style.verticalAlign])).toEqual(Array(4).fill(['rgb(219, 233, 249)', 'middle']));
    expect([...box.querySelectorAll('tr')].map((el) => el.style.height)).toEqual(['40px', '40px']);
  });

  it('표 밖이거나 칸 수가 잘못되면 바꾸지 않는다', () => {
    const editor = open(GRID);
    cursor(editor, 0);
    for (const [rows, columns] of [[0, 2], [1, 21], [1.5, 1], [NaN, 1]]) expect(editor.splitCells(rows, columns)).toBe(false);
    editor.engine.commands.setTextSelection(editor.engine.state.doc.content.size - 1);
    expect(editor.getSplitSize()).toBeNull();
    expect(editor.splitCells(1, 2)).toBe(false);
  });

  it('추적 중에 나눠도 취소하면 그대로 돌아온다', () => {
    const editor = open(GRID, true);
    const before = editor.getHTML();
    cursor(editor, 0);
    editor.splitCells(2, 2);
    expect(shape(editor.getHTML({ changes: 'accept' }))).toEqual([['가', '', '나 1x2'], ['', ''], ['다 2x1', '라']]);
    expect(editor.getHTML({ changes: 'reject' })).toBe(before);
  });

  it('어떻게 병합하고 나눠도 칸이 어긋나거나 내용이 사라지지 않는다', () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
    for (let round = 0; round < 15; round++) {
      const editor = open(table(Array.from({ length: 1 + random(4) }, () => Array.from({ length: 3 }, () => String.fromCharCode(0xac00 + random(5000))))));
      const text = editor.getText().replace(/\s/g, '');
      for (let step = 0; step < 6; step++) {
        const all = cells(editor);
        if (all.length > 60) break;
        if (random(2)) cursor(editor, random(all.length));
        else select(editor, random(all.length), random(all.length));
        if (random(3) === 0) editor.engine.commands.mergeCells();
        else {
          const before = editor.getHTML();
          const size = { rows: 1 + random(3), columns: 1 + random(3) };
          const { selection } = editor.engine.state;
          const picked: number[] = [];
          if (selection instanceof CellSelection) selection.forEachCell((_, pos) => picked.push(pos));
          const selected = picked.length || 1;
          expect(editor.splitCells(size.rows, size.columns)).toBe(true);
          // 나눈 만큼 셀이 늘어난다.
          expect(cells(editor).length - all.length).toBe(selected * (size.rows * size.columns - 1));
          if (editor.getHTML() !== before && random(4) === 0) {
            const after = editor.getHTML();
            editor.engine.commands.undo();
            editor.engine.commands.redo();
            expect(editor.getHTML()).toBe(after);
          }
        }
        const node = editor.engine.state.doc.firstChild!;
        expect(TableMap.get(node).problems).toBeNull();
        expect([...editor.getText().replace(/\s/g, '')].sort().join('')).toBe([...text].sort().join(''));
      }
      expect(open(editor.getHTML()).getHTML()).toBe(editor.getHTML());
      editors.splice(0).forEach((e) => e.destroy());
    }
  }, 30_000);
});
