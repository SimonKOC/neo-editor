import { afterEach, expect, it } from 'vitest';
import { EditorCore } from '../src';

const editors: EditorCore[] = [];
function open(content: string) {
  const editor = new EditorCore(document.body.appendChild(document.createElement('div')), { content });
  editors.push(editor);
  return editor;
}
afterEach(() => editors.splice(0).forEach((e) => e.destroy()));
const table = (...rows: string[]) => `<table><tbody>${rows.map((style) => `<tr${style}><td><p>가</p></td><td><p>나</p></td></tr>`).join('')}</tbody></table>`;
const heights = (html: string) => [...html.matchAll(/<tr([^>]*)>/g)].map(([, attrs]) => /height: (\d+)px/.exec(attrs)?.[1] ?? null);

it('행 높이를 저장하고 다시 연다', () => {
  const editor = open(table(' style="height: 60px"', ' height="45"', ' style="height: 30pt"', ' style="height: 50%"', ' style="height: 99999px"', ' style="height: 3px"'));
  const saved = editor.getHTML();
  expect(heights(saved)).toEqual(['60', '45', '40', null, '2000', '20']);
  expect(open(saved).getHTML()).toBe(saved);
});

it('선택한 행이나 지정한 행의 높이를 바꾸고 자동으로 되돌린다', () => {
  const editor = open(table('', '', ''));
  const { state } = editor.engine;
  const rows: number[] = [];
  state.doc.descendants((node, pos) => void (node.type.name === 'tableRow' && rows.push(pos)));
  editor.engine.commands.setTextSelection(rows[0] + 3);
  expect(editor.getRowHeight()).toBeNull();
  editor.engine.commands.setRowHeight(70);
  expect(editor.getRowHeight()).toBe(70);
  editor.engine.commands.setRowHeight(90, rows[2]);
  expect(heights(editor.getHTML())).toEqual(['70', null, '90']);
  editor.engine.commands.addRowAfter(); // 새 행은 옆 행의 높이를 이어받는다
  expect(heights(editor.getHTML())).toEqual(['70', '70', null, '90']);
  editor.engine.commands.setCellSelection({ anchorCell: rows[0] + 1, headCell: rows[2] - 1 });
  editor.engine.commands.setRowHeight(null);
  expect(heights(editor.getHTML())).toEqual([null, null, null, '90']);
  expect(editor.engine.commands.setRowHeight(10, 0)).toBe(false); // 행이 아닌 자리
});
