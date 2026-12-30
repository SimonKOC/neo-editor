import { describe, expect, it } from 'vitest';
import { EditorCore } from '../src';
import { compareHTML } from '../src/diff';

const table = (rows: string[][]) => `<table><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td><p>${cell}</p></td>`).join('')}</tr>`).join('')}</tbody></table>`;
/** 표시를 빼고 지운 것이나 추가한 것 한쪽만 남긴다. 원래 글이 그대로 나와야 한다. */
function side(html: string, drop: 'insert' | 'delete') {
  const box = document.createElement('div');
  box.innerHTML = html;
  box.querySelectorAll(`[data-diff=${drop}]`).forEach((el) => el.remove());
  return box.textContent;
}
const plain = (html: string) => Object.assign(document.createElement('div'), { innerHTML: html }).textContent;

describe('두 글 비교', () => {
  it('같으면 표시하지 않는다', () => {
    const html = `<h2>제목</h2><p>글</p>${table([['1', '2']])}`;
    expect(compareHTML(html, html)).toEqual({ html, changes: 0 });
    expect(compareHTML('', '')).toEqual({ html: '', changes: 0 });
  });

  it('문단 속에서 바뀐 낱말만 표시하고 서식을 지킨다', () => {
    const { html, changes } = compareHTML('<p>회의는 <strong>6월 20일</strong> 오전입니다.</p>', '<p>회의는 <strong>6월 25일</strong> 오전입니다.</p>');
    expect(html).toBe('<p>회의는 <strong>6월 <del data-diff="delete">20일</del><ins data-diff="insert">25일</ins></strong> 오전입니다.</p>');
    expect(changes).toBe(1);
  });

  it('추가하거나 지운 문단은 통째로 표시한다', () => {
    const { html, changes } = compareHTML('<p>첫째 문단</p><p>지울 내용</p><p>끝</p>', '<p>첫째 문단</p><p>끝</p><p>새로 쓴 글</p>');
    expect(html).toBe('<p>첫째 문단</p><p data-diff="delete">지울 내용</p><p>끝</p><p data-diff="insert">새로 쓴 글</p>');
    expect(changes).toBe(2);
  });

  it('서식과 정렬만 바꾼 곳은 따로 표시한다', () => {
    expect(compareHTML('<p>가 나 다</p>', '<p>가 <strong>나</strong> 다</p>')).toEqual({ html: '<p>가 <strong><span data-diff="format">나</span></strong> 다</p>', changes: 1 });
    expect(compareHTML('<p>가</p>', '<p style="text-align: center">가</p>')).toEqual({ html: '<p style="text-align: center" data-diff="format">가</p>', changes: 1 });
  });

  it('표는 셀마다 비교하고, 행을 더하면 그 행만 표시한다', () => {
    const { html, changes } = compareHTML(table([['서울', '120'], ['부산', '80']]), table([['서울', '130'], ['대전', '55'], ['부산', '80']]));
    expect(changes).toBe(2);
    expect(html).toContain('<del data-diff="delete">120</del><ins data-diff="insert">130</ins>');
    expect(html).toContain('<tr data-diff="insert"><td><p>대전</p></td><td><p>55</p></td></tr>');
    expect(html.match(/<table/g)).toHaveLength(1);
  });

  it('병합이 달라진 표와 바꾼 이미지는 앞뒤를 나란히 둔다', () => {
    const merged = '<table><tbody><tr><td colspan="2"><p>합</p></td></tr></tbody></table>';
    expect(compareHTML(table([['합', '1']]), merged).html).toMatch(/^<table data-diff="delete">.*<table data-diff="insert">/);
    expect(compareHTML('<img src="/a.png">', '<img src="/b.png">').html).toBe('<img src="/a.png" data-diff="delete"><img src="/b.png" data-diff="insert">');
  });

  it('어떤 글이든 표시를 걷어 내면 양쪽의 글이 그대로 나온다', () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const word = () => ['가', '나다', '라', '10', 'A', '<strong>굵게</strong>', '<em>기 울임</em>', ','][random(8)];
    const text = () => Array.from({ length: 1 + random(8) }, word).join(' ');
    const block = () => [`<p>${text()}</p>`, `<h2>${text()}</h2>`, `<ul><li><p>${text()}</p></li><li><p>${text()}</p></li></ul>`, table([[text(), text()], [text(), text()]]), `<blockquote><p>${text()}</p></blockquote>`][random(5)];
    for (let i = 0; i < 300; i++) {
      const before = Array.from({ length: random(7) }, block);
      const after = before.flatMap((html) => [[html], [], [block()], [html, block()], [html.replace('가', '하')]][random(5)]);
      const { html, changes } = compareHTML(before.join(''), after.join(''));
      expect(side(html, 'insert')).toBe(plain(before.join('')));
      expect(side(html, 'delete')).toBe(plain(after.join('')));
      if (!changes) expect(before.join('')).toBe(after.join(''));
    }
  });

  it('에디터는 추적 중인 변경을 적용하고 댓글과 위험한 내용을 뺀 뒤 비교한다', () => {
    const editor = new EditorCore(document.body.appendChild(document.createElement('div')), { content: '<p>가 나</p>', trackChanges: { author: '가', enabled: true } });
    editor.engine.commands.insertContentAt(4, ' 다');
    const result = editor.compareWith('<p>가 나<img src="x" onerror="alert(1)"></p><script>alert(1)</script>');
    expect(result.before).not.toMatch(/onerror|script/);
    expect(editor.compareWith('<p>가 나</p>').html).toBe('<p>가 나<ins data-diff="insert"> 다</ins></p>');
    expect(editor.compareWith(editor.getHTML()).changes).toBe(0);
    editor.destroy();
  });
});
