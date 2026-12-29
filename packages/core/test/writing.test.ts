import { afterEach, describe, expect, it } from 'vitest';
import { EditorCore } from '../src';

const editors: EditorCore[] = [];
function open(content: string, enabled = false, options = {}) {
  const editor = new EditorCore(document.body.appendChild(document.createElement('div')), { content, trackChanges: { author: '가', enabled }, ...options });
  editors.push(editor);
  return editor;
}
Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();
afterEach(() => editors.splice(0).forEach((e) => e.destroy()));
const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html').body;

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

describe('문단 간격', () => {
  it('선택한 문단에 넣고, 저장했다 열어도 남는다', () => {
    const editor = open('<p>가</p><h2>나</h2><p>다</p>');
    editor.engine.commands.setTextSelection({ from: 1, to: 5 });
    editor.engine.commands.setParagraphSpacing({ before: 6, after: 12 });
    expect(editor.getParagraphSpacing()).toEqual({ before: 6, after: 12 });
    const html = editor.getHTML();
    const [a, b, c] = parse(html).children as unknown as HTMLElement[];
    expect([a.style.marginTop, a.style.marginBottom, b.style.marginBottom, c.style.marginTop]).toEqual(['6pt', '12pt', '12pt', '']);
    expect(open(html).getHTML()).toBe(html);
  });

  it('한쪽만 바꾸고, 문단마다 다르면 undefined로 알린다', () => {
    const editor = open('<p style="margin-top: 5pt">가</p><p>나</p>');
    editor.engine.commands.selectAll();
    expect(editor.getParagraphSpacing()).toEqual({ before: undefined, after: null });
    editor.engine.commands.setParagraphSpacing({ after: 3 });
    expect(parse(editor.getHTML()).innerHTML).toMatch(/margin-top: 5pt/);
    editor.engine.commands.setParagraphSpacing({ before: null, after: null });
    expect(editor.getHTML()).not.toContain('margin');
  });

  it('웹에서 온 margin: 0과 잘못된 값은 적어 두지 않고, 제목의 0은 지킨다', () => {
    expect(open('<p style="margin: 0">가</p><p style="margin-top: -5px; margin-bottom: 2em">나</p>').getHTML()).not.toContain('margin');
    expect(open('<h1 style="margin-top: 0">가</h1>').getHTML()).toContain('margin-top: 0pt');
    const editor = open('<p>가</p>');
    editor.engine.commands.updateAttributes('paragraph', { spaceBefore: '1pt; color: red' });
    expect(editor.getHTML()).not.toContain('color');
  });

  it('변경을 추적한다', () => checkTracked('<p>가</p><p>나</p>', (editor) => {
    editor.engine.commands.selectAll();
    editor.engine.commands.setParagraphSpacing({ before: 10 });
  }));
});

describe('다단계 번호', () => {
  const LIST = '<ol><li><p>가</p><ol><li><p>나</p></li></ol></li><li><p>다</p></li></ol>';

  it('안쪽 목록까지 함께 바꾸고 되돌린다', () => {
    const editor = open(LIST);
    editor.engine.commands.setTextSelection(3);
    editor.engine.commands.toggleMultilevelList();
    expect(editor.isMultilevelList()).toBe(true);
    const html = editor.getHTML();
    expect(html.match(/data-numbering="multi"/g)).toHaveLength(2);
    expect(open(html).getHTML()).toBe(html);
    editor.engine.commands.toggleMultilevelList();
    expect(editor.getHTML()).toBe(open(LIST).getHTML());
  });

  it('보통 문단은 번호 목록으로 만들고, 시작 번호를 지킨다', () => {
    const editor = open('<p>가</p>');
    editor.engine.commands.toggleMultilevelList();
    expect(parse(editor.getHTML()).querySelector('ol')!.dataset.numbering).toBe('multi');
    expect(open('<ol start="3" data-numbering="multi"><li><p>가</p></li></ol>').getHTML()).toContain('counter-reset: oe-n 2');
  });

  it('변경을 추적한다', () => {
    const toggle = (editor: EditorCore) => {
      editor.engine.commands.setTextSelection(3);
      editor.engine.commands.toggleMultilevelList();
    };
    checkTracked(LIST, toggle);
    checkTracked('<p>가나</p>', toggle);
  });
});

describe('목차', () => {
  const DOC = '<p>앞</p><h1>첫 장</h1><p>글</p><h2>안쪽 <strong>제목</strong></h2><h2></h2><h1>첫 장</h1>';

  it('제목을 모아 링크를 만들고, 같은 제목도 구별한다', () => {
    const editor = open(DOC);
    editor.engine.commands.setTextSelection(2);
    editor.insertTableOfContents();
    const html = editor.getHTML();
    const body = parse(html);
    const links = [...body.querySelectorAll('nav a')];
    expect(links.map((a) => a.textContent)).toEqual(['첫 장', '안쪽 제목', '첫 장']);
    const targets = links.map((a) => body.querySelector(a.getAttribute('href')!));
    expect(targets.map((el) => el?.tagName)).toEqual(['H1', 'H2', 'H1']);
    expect(new Set(targets).size).toBe(3);
    expect(open(html).getHTML()).toBe(html);
  });

  it('제목을 고치면 화면과 저장한 글이 함께 바뀐다', () => {
    const editor = open(`<nav data-toc></nav>${DOC}`);
    const shown = () => [...editor.engine.view.dom.querySelectorAll('nav a')].map((a) => a.textContent);
    expect(shown()).toHaveLength(3);
    editor.replaceHTML('<nav data-toc><p><a href="#x">옛 제목</a></p></nav><h3>새 제목</h3>');
    expect(shown()).toEqual(['새 제목']);
    expect(editor.getHTML()).not.toContain('옛 제목');
  });

  it('목차가 없으면 제목에 이름을 붙이지 않고, 제목이 없으면 안내를 보여준다', () => {
    expect(open(DOC).getHTML()).not.toContain('id=');
    const editor = open('<nav data-toc></nav><p>글</p>', false, { tocPlaceholder: '제목 없음' });
    expect(editor.engine.view.dom.querySelector('nav')!.textContent).toBe('제목 없음');
    expect(editor.getHTML()).not.toContain('제목 없음');
  });

  it('변경을 추적하고, 지운 제목은 넣지 않는다', () => {
    checkTracked(DOC, (editor) => {
      editor.engine.commands.setTextSelection(2);
      editor.insertTableOfContents();
    });
    const editor = open('<nav data-toc></nav><h1>가나</h1><h1>다라</h1>', true);
    editor.engine.commands.setTextSelection({ from: 2, to: 4 });
    editor.engine.commands.deleteSelection();
    expect([...parse(editor.getHTML()).querySelectorAll('nav a')].map((a) => a.textContent)).toEqual(['다라']);
  });
});

describe('HTML 넣기와 꺼내기', () => {
  it('빈 문단은 대신하고, 글 중간에는 끼워 넣고, 위험한 것은 뺀다', () => {
    const editor = open('<p>앞</p><p></p>');
    editor.engine.commands.setTextSelection(4);
    editor.insertHTML('<h2 onclick="x()">제목</h2><script>x</script><p>글</p>');
    expect(editor.getHTML()).toBe('<p>앞</p><h2>제목</h2><p>글</p>');
    editor.engine.commands.undo();
    expect(editor.getHTML()).toBe(open('<p>앞</p><p></p>').getHTML());
  });

  it('변경을 추적한다', () => checkTracked('<p>앞뒤</p>', (editor) => {
    editor.engine.commands.setTextSelection(2);
    editor.insertHTML('<h2>제목</h2><table><tbody><tr><td><p>칸</p></td></tr></tbody></table>');
  }));

  it('선택한 부분만 꺼내고, 지운 글과 댓글은 뺀다', () => {
    const editor = open('<p>가<strong>나다</strong>라</p><p>마</p>', true);
    expect(editor.getSelectionHTML()).toBe('');
    editor.engine.commands.setTextSelection({ from: 2, to: 3 });
    editor.engine.commands.deleteSelection();
    editor.engine.commands.setTextSelection({ from: 1, to: 5 });
    expect(editor.getSelectionHTML()).toBe('<p>가<strong>다</strong>라</p>');
  });
});

it('메일 변수를 표시하되 저장하는 글에는 남기지 않는다', () => {
  const editor = open('<p>{이<strong>름</strong>}님 {없음}</p>', false, { variables: ['이름'] });
  expect([...editor.engine.view.dom.querySelectorAll('.oe-variable')].map((el) => el.textContent).join('')).toBe('{이름}');
  expect(editor.getHTML()).toBe('<p>{이<strong>름</strong>}님 {없음}</p>');
});

describe('레이아웃', () => {
  const cell = (width: number, text = '') => `<td colwidth="${width}" style="border: none"><p>${text}</p></td>`;
  const layout = `<table><tbody><tr>${cell(300, '가')}${cell(40)}${cell(300, '나')}</tr></tbody></table><p></p>`;
  const tags = (editor: EditorCore) => [...parse(editor.getHTML()).children].map((el) => el.tagName);

  it('빈 문단이면 그 자리에, 쓰던 문단이면 아래에 넣고 첫 칸에 커서를 둔다', () => {
    const editor = open('<p></p>');
    editor.insertLayout(layout);
    expect(tags(editor)).toEqual(['TABLE', 'P']);
    expect(editor.engine.state.selection.$from.parent.textContent).toBe('가');
    editor.engine.commands.undo();
    expect(editor.isEmpty()).toBe(true);

    const written = open('<p>앞문장</p><p>뒤</p>');
    written.engine.commands.setTextSelection(2);
    written.insertLayout(layout);
    expect(tags(written)).toEqual(['P', 'TABLE', 'P', 'P']);
    expect(parse(written.getHTML()).firstElementChild!.textContent).toBe('앞문장');
  });

  it('이어서 넣어도 표나 목록 안에 들어가지 않고, 비율대로 본문 너비에 맞춘다', () => {
    const editor = open('<ul><li><p>항목</p></li></ul>');
    editor.insertLayout(layout);
    editor.insertLayout(layout);
    expect(tags(editor)).toEqual(['UL', 'TABLE', 'P', 'TABLE', 'P']);
    expect(parse(editor.getHTML()).querySelector('td table, li table')).toBeNull();
    const widths = [...parse(editor.getHTML()).querySelectorAll('tr:first-child > td')].slice(0, 3).map((td) => Number(td.getAttribute('colwidth')));
    expect(widths[0]).toBe(widths[2]);
    expect(widths.reduce((a, b) => a + b)).toBeGreaterThan(630);
    expect(widths.reduce((a, b) => a + b)).toBeLessThan(640);
  });

  it('추적 중에도 넣고 취소할 수 있다', () => {
    checkTracked('<p>글</p>', (editor) => editor.insertLayout(layout));
  });

  it('읽기 전용이면 넣지 않는다', () => {
    const editor = open('<p>글</p>', false, { readOnly: true });
    editor.insertLayout(layout);
    expect(tags(editor)).toEqual(['P']);
  });
});
