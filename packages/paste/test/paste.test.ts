import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cleanOfficeHTML } from '../src';

// 실제 Word 16, Excel 16, 한글 2022에서 뽑은 HTML
const fixture = (name: string) => readFileSync(`packages/paste/test/fixtures/${name}`, name.endsWith('rtf') ? 'latin1' : 'utf8');
const dom = (html: string) => new DOMParser().parseFromString(html, 'text/html').body;
const word = (body: string) => `<html xmlns:w="urn:schemas-microsoft-com:office:word"><body>${body}</body></html>`;
const li = (level: number, marker: string, text: string, id = 'l0') =>
  `<p class=MsoListParagraph style='mso-list:${id} level${level} lfo1'><![if !supportLists]><span><span style='mso-list:Ignore'>${marker}<span>&nbsp;&nbsp;</span></span></span><![endif]>${text}</p>`;

describe('Word', () => {
  const result = cleanOfficeHTML(fixture('word.html'), fixture('word.rtf'));
  const body = dom(result.html);

  it('제목, 서식, 정렬을 옮긴다', () => {
    expect(result.source).toBe('word');
    expect(body.querySelector('h1')!.textContent).toBe('제목 하나');
    expect(body.querySelector('h1 strong')).toBeNull();
    expect(body.querySelector('p strong')!.textContent).toBe('굵게 ');
    expect(body.querySelector('sup')!.textContent).toBe('위');
    expect(result.html).toContain('color: red; font-size: 16pt');
    expect(body.querySelectorAll('p')[1].getAttribute('style')).toBe('text-align: center');
    expect(result.html).not.toMatch(/mso|Mso|o:p|windowtext/);
  });

  it('글자로 된 번호를 지우고 여러 단계 목록을 만든다', () => {
    const lists = [...body.children].filter((el) => /^[OU]L$/.test(el.tagName));
    expect(lists.map((el) => el.tagName)).toEqual(['UL', 'OL']);
    expect([...lists[0].querySelectorAll('li')].map((el) => el.textContent)).toEqual(['글머리 하나', '글머리 둘']);
    expect(lists[1].querySelector(':scope > li > ol > li')!.textContent).toBe('안쪽 항목');
    expect(lists[1].children).toHaveLength(4);
  });

  it('1.1.로 적힌 번호는 다단계 번호로 옮긴다', () => {
    const multi = dom(cleanOfficeHTML(word(li(1, '1.', '가') + li(2, '1.1.', '나') + li(2, '1.2.', '다'))).html);
    expect(multi.querySelectorAll('ol[data-numbering="multi"]')).toHaveLength(2);
    expect(multi.querySelectorAll('ol ol > li')).toHaveLength(2);
    const plain = dom(cleanOfficeHTML(word(li(1, '1.', '가') + li(2, '1)', '나'))).html);
    expect(plain.querySelector('[data-numbering]')).toBeNull();
  });

  it('병합된 표의 너비, 배경, 테두리를 옮긴다', () => {
    const cells = [...body.querySelectorAll('td')];
    expect(cells).toHaveLength(7);
    expect(cells[0].getAttribute('colspan')).toBe('2');
    expect(cells[0].getAttribute('colwidth')).toBe('201,201');
    expect(cells[4].getAttribute('rowspan')).toBe('2');
    expect(cells[3].getAttribute('style')).toContain('background-color: yellow');
    expect(cells[0].getAttribute('style')).toContain('border-top: 1px solid #000000');
  });

  it('RTF에서 그림을 찾고, 없으면 개수를 알린다', () => {
    expect(result.lostImages).toBe(0);
    const src = body.querySelector('img')!.getAttribute('src')!;
    expect(atob(src.split(',')[1]).slice(1, 4)).toBe('PNG');
    const without = cleanOfficeHTML(fixture('word.html'));
    expect(without.lostImages).toBe(1);
    expect(without.html).not.toContain('<img');
  });

  it('번호 표기, 시작 번호, 단계 건너뛰기를 처리한다', () => {
    const { html } = cleanOfficeHTML(word(li(1, '3.', '셋') + li(3, 'a)', '깊은') + li(1, '4.', '넷') + li(1, '·', '점', 'l5') + '<p>끝</p>'));
    expect(html).toBe('<ol start="3"><li><p>셋</p><ol><li><p>깊은</p></li></ol></li><li><p>넷</p></li></ol><ul><li><p>점</p></li></ul><p>끝</p>');
  });
});

describe('Excel', () => {
  const { html, source } = cleanOfficeHTML(fixture('excel.html'));
  const cells = [...dom(html).querySelectorAll('td')];

  it('보이는 값, 열 너비, 정렬, 색을 옮긴다', () => {
    expect(source).toBe('excel');
    expect(cells.map((c) => c.textContent)).toEqual(['분기 실적', '1분기', '1,234,567', '설명', '2분기', '25.6%', '']);
    expect(cells[0].getAttribute('colwidth')).toBe('102,74,198');
    expect(cells[0].querySelector('p')!.getAttribute('style')).toBe('text-align: center');
    expect(cells[0].getAttribute('style')).toContain('background-color: #F2F2F2');
    expect(cells[2].querySelector('p')!.getAttribute('style')).toBe('text-align: right');
    expect(cells[3].innerHTML).toContain('color: red');
  });

  it('너비를 맞추기 위한 숨은 행을 뺀다', () => {
    expect(dom(html).querySelectorAll('tr')).toHaveLength(3);
  });
});

describe('한글', () => {
  const { html, source } = cleanOfficeHTML(fixture('hwp.html'));
  const body = dom(html);

  it('스타일 시트의 글꼴과 크기를 적용하고 쪽 나눔 표시를 뺀다', () => {
    expect(source).toBe('hwp');
    expect(body.querySelector('p')!.textContent).toBe('한글 문단입니다. 굵은 글자');
    expect(html).toContain("font-size: 10pt; font-family: '함초롬바탕', serif");
    expect(body.querySelector('strong')!.textContent).toBe('굵은 글자');
    expect(body.querySelectorAll('p')[1].getAttribute('style')).toBe('text-align: center');
  });

  it('순서가 다른 테두리 표기를 읽는다', () => {
    const cells = [...body.querySelectorAll('td')];
    expect(cells.map((c) => c.textContent)).toEqual(['셀 1', '셀 2', '셀 3', '']);
    expect(cells[0].getAttribute('style')).toContain('border-left: 1px solid #000000');
    expect(cells[0].getAttribute('colwidth')).toBe('280');
  });
});

it('Excel의 이중선 테두리를 유지한다', () => {
  const { html } = cleanOfficeHTML('<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta name=ProgId content=Excel.Sheet></head><body><table><tr><td style="border-bottom:2.25pt double windowtext">합계</td></tr></table></body></html>');
  expect(html).toContain('border-bottom: 3px double #000000');
});

it('오피스 문서가 아니면 바꾸지 않는다', () => {
  const html = '<p class="x">가 <b>나</b></p>';
  expect(cleanOfficeHTML(html)).toEqual({ html, source: null, lostImages: 0 });
});

it('<li> 밖에 있는 안쪽 목록은 앞 항목에 넣는다', () => {
  const { html } = cleanOfficeHTML('<p class="MsoNormal">앞</p><ul><li>하나</li><ul><li>둘</li><li>셋</li></ul><li>넷</li></ul>');
  const body = new DOMParser().parseFromString(html, 'text/html').body;
  expect([...body.querySelectorAll('body > ul > li')].map((li) => li.firstElementChild!.textContent)).toEqual(['하나', '넷']);
  expect([...body.querySelectorAll('body > ul > li:first-child > ul > li')].map((li) => li.textContent)).toEqual(['둘', '셋']);
});

it('Word에서 가운데에 둔 표의 위치를 옮긴다', () => {
  const html = word("<div align=center><table><tr><td width=100><p class=MsoNormal align=center>가</p></td></tr></table></div><table><tr><td>나</td></tr></table>");
  const [center, plain] = dom(cleanOfficeHTML(html, '').html).querySelectorAll('table');
  expect(center.style.marginLeft + center.style.marginRight).toBe('autoauto');
  expect(plain.style.marginLeft).toBe('');
});

it('Word의 각주를 본문의 각주로 바꾸고, 아래쪽 목록은 뺀다', () => {
  const html = `<html xmlns:w="urn:schemas-microsoft-com:office:word"><body><p class=MsoNormal>본문<a style='mso-footnote-id:ftn1' href="#_ftn1" name="_ftnref1" title=""><span class=MsoFootnoteReference><span style='mso-special-character:footnote'><![if !supportFootnotes]>[1]<![endif]></span></span></a> 끝</p>
<div style='mso-element:footnote-list'><![if !supportFootnotes]><br clear=all><hr align=left size=1 width="33%"><![endif]><div style='mso-element:footnote' id=ftn1><p class=MsoFootnoteText><a style='mso-footnote-id:ftn1' href="#_ftnref1" name="_ftn1" title=""><span class=MsoFootnoteReference>[1]</span></a> 각주
 내용</p></div></div></body></html>`;
  expect(cleanOfficeHTML(html).html).toBe('<p>본문<sup data-footnote="각주 내용"></sup> 끝</p>');
});
