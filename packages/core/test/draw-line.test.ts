import { TableMap } from '@tiptap/pm/tables';
import { afterEach, describe, expect, it } from 'vitest';
import { EditorCore, type TableLine } from '../src';

const editors: EditorCore[] = [];
function open(content: string, enabled = false) {
  const editor = new EditorCore(document.body.appendChild(document.createElement('div')), { content, trackChanges: { author: '가', enabled } });
  editors.push(editor);
  return editor;
}
Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();
afterEach(() => editors.splice(0).forEach((e) => e.destroy()));
const table = (rows: string[][], width = ' colwidth="100"') => `<table><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td${width}><p>${cell}</p></td>`).join('')}</tr>`).join('')}</tbody></table><p></p>`;
const GRID = table([['가', '나'], ['다', '라']]);
const LINE = { width: 2, style: 'solid', color: '#ff0000' } as const;
const mapOf = (editor: EditorCore) => TableMap.get(editor.engine.state.doc.firstChild!);
/** picked는 행과 열로 적은 셀 */
const draw = (editor: EditorCore, axis: TableLine['axis'], index: number, split: TableLine['split'], picked: [number, number][]) => {
  const map = mapOf(editor);
  return editor.drawTableLine({ tablePos: 0, axis, index, split, cells: [...new Set(picked.map(([r, c]) => map.map[r * map.width + c]))], columns: Array(map.width).fill(100), marks: [] }, LINE);
};
const box = (editor: EditorCore) => Object.assign(document.createElement('div'), { innerHTML: editor.getHTML() });
const shape = (editor: EditorCore) =>
  [...box(editor).querySelectorAll('tr')].map((row) => [...row.cells].map((cell) => `${cell.textContent}${cell.colSpan > 1 || cell.rowSpan > 1 ? ` ${cell.colSpan}x${cell.rowSpan}` : ''}`));
const red = (editor: EditorCore) =>
  [...box(editor).querySelectorAll('td')].map((cell) => (['top', 'right', 'bottom', 'left'] as const).filter((side) => cell.style.getPropertyValue(`border-${side}-width`) === '2px').join());

describe('표에 새 선 긋기', () => {
  it('세로로 그으면 지나간 셀만 그은 자리에서 나뉘고 새 선에 모양이 들어간다', () => {
    const editor = open(GRID);
    draw(editor, 'column', 1, { line: 0, sizes: [36, 64] }, [[0, 0]]);
    expect(shape(editor)).toEqual([['가', '', '나'], ['다 2x1', '라']]);
    expect([...box(editor).querySelectorAll('td')].map((cell) => cell.getAttribute('colwidth'))).toEqual(['36', '64', '100', '36,64', '100']);
    expect(red(editor)).toEqual(['right', 'left', '', '', '']);
    editor.engine.commands.undo();
    expect(shape(editor)).toEqual([['가', '나'], ['다', '라']]);
  });

  it('가로로 여러 셀을 지나면 모두 나뉜다', () => {
    const editor = open(GRID);
    draw(editor, 'row', 1, { line: 0, sizes: [30, 50] }, [[0, 0], [0, 1]]);
    expect(shape(editor)).toEqual([['가', '나'], ['', ''], ['다', '라']]);
    expect([...box(editor).querySelectorAll('tr')].map((row) => row.style.height)).toEqual(['30px', '50px', '']);
    expect(red(editor)).toEqual(['bottom', 'bottom', 'top', 'top', '', '']);
  });

  it('병합된 셀 안의 다른 선에 맞추면 새 열이나 행을 만들지 않고, 있는 선이면 모양만 바꾼다', () => {
    const editor = open('<table><tbody><tr><td colspan="2" colwidth="100,100"><p>합</p></td></tr><tr><td colwidth="100"><p>가</p></td><td colwidth="100"><p>나</p></td></tr></tbody></table><p></p>');
    draw(editor, 'column', 1, null, [[0, 0], [1, 0], [1, 1]]);
    expect(shape(editor)).toEqual([['합', ''], ['가', '나']]);
    expect(red(editor)).toEqual(['right', 'left', 'right', 'left']);
    const tall = open('<table><tbody><tr><td rowspan="2" colwidth="100"><p>합</p></td><td colwidth="100"><p>가</p></td></tr><tr><td colwidth="100"><p>나</p></td></tr></tbody></table><p></p>');
    draw(tall, 'row', 1, null, [[0, 0]]);
    expect(shape(tall)).toEqual([['합', '가'], ['', '나']]);
  });

  it('위에서 시작해 병합된 셀과 함께 가로로 나눠도 셀이 다른 열로 밀리지 않는다', () => {
    const merged = (span: number) => `<table><tbody><tr><td colwidth="100"><p>엑</p></td><td rowspan="${span}" colwidth="200" style="background-color: #ffff00"><p>병</p></td></tr><tr><td colwidth="100"><p>나</p></td></tr>${span > 2 ? '<tr><td colwidth="100"><p>다</p></td></tr>' : ''}</tbody></table><p></p>`;
    const editor = open(merged(3));
    draw(editor, 'row', 2, { line: 1, sizes: [30, 30] }, [[1, 0], [1, 1]]);
    expect(shape(editor)).toEqual([['엑', '병 1x2'], ['나'], ['', ' 1x2'], ['다']]);
    expect([...box(editor).querySelectorAll('td')].map((cell) => cell.getAttribute('colwidth'))).toEqual(['100', '200', '100', '100', '200', '100']);
    // 이미 있는 선에 맞춰 나눌 때
    const snapped = open('<table><tbody><tr><td colwidth="50"><p>가</p></td><td rowspan="3" colwidth="60"><p>병</p></td></tr><tr><td rowspan="2" colwidth="50"><p>나</p></td></tr><tr></tr></tbody></table><p></p>');
    draw(snapped, 'row', 2, null, [[1, 0], [1, 1]]);
    expect([...box(snapped).querySelectorAll('td')].map((cell) => [cell.textContent, cell.getAttribute('colwidth')])).toEqual([['가', '50'], ['병', '60'], ['나', '50'], ['', '50'], ['', '60']]);
  });

  it('너비를 정하지 않은 표는 화면에서 잰 너비로 정한다', () => {
    const editor = open(table([['가', '나']], ''));
    draw(editor, 'column', 2, { line: 1, sizes: [40, 60] }, [[0, 1]]);
    expect([...box(editor).querySelectorAll('td')].map((cell) => cell.getAttribute('colwidth'))).toEqual(['100', '40', '60']);
  });

  it('추적 중에 그어도 취소하면 그대로 돌아온다', () => {
    const editor = open(GRID, true);
    const before = editor.getHTML();
    draw(editor, 'row', 1, { line: 0, sizes: [30, 50] }, [[0, 0]]);
    expect(editor.getHTML({ changes: 'reject' })).toBe(before);
  });

  it('어디에 그어도 칸이 어긋나거나 내용이 사라지지 않는다', () => {
    let seed = 11;
    const random = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
    for (let round = 0; round < 25; round++) {
      const editor = open(table([['가', '나', '다'], ['라', '마', '바'], ['사', '아', '자']]));
      for (let step = 0; step < 7; step++) {
        const map = mapOf(editor);
        const isColumn = !!random(2);
        const [size, other] = isColumn ? [map.width, map.height] : [map.height, map.width];
        const line = random(size);
        const isNew = !!random(2);
        const index = isNew ? line + 1 : random(size + 1);
        const at = isNew ? line : Math.min(index, size - 1);
        const from = random(other);
        const picked = Array.from({ length: 1 + random(other - from) }, (_, i): [number, number] => (isColumn ? [from + i, at] : [at, from + i]));
        const lefts = () => {
          const now = mapOf(editor);
          const found: Record<string, number[]> = {};
          for (const pos of new Set(now.map)) {
            const label = editor.engine.state.doc.firstChild!.nodeAt(pos)!.textContent;
            const { left, top } = now.findCell(pos);
            if (label) found[label] = [left, top];
          }
          return found;
        };
        const before = lefts();
        draw(editor, isColumn ? 'column' : 'row', index, isNew ? { line, sizes: [40, 60] } : null, picked);
        expect(mapOf(editor).problems).toBeNull();
        // 나눈 줄 뒤의 셀만 한 칸 밀린다
        const moved = ([left, top]: number[]) => (!isNew ? [left, top] : isColumn ? [left + Number(left > line), top] : [left, top + Number(top > line)]);
        expect(lefts()).toEqual(Object.fromEntries(Object.entries(before).map(([label, at]) => [label, moved(at)])));
      }
      expect([...editor.getText().replace(/\s/g, '')].sort().join('')).toBe('가나다라마바사아자');
      expect(open(editor.getHTML()).getHTML()).toBe(editor.getHTML());
      editors.splice(0).forEach((e) => e.destroy());
    }
  }, 30_000);
});
