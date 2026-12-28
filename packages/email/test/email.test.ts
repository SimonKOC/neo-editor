import { describe, expect, it } from 'vitest';
import { fillVariables, toEmail, toEml } from '../src';
import { expandBorders, parseStyle, toHex } from '../src/style';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html');

describe('스타일', () => {
  it('따옴표와 괄호 안의 세미콜론을 나누지 않는다', () => {
    const style = parseStyle(`font-family: "a;b", serif; background: url(data:x;y); color: red`);
    expect([...style]).toEqual([['font-family', '"a;b", serif'], ['background', 'url(data:x;y)'], ['color', 'red']]);
  });
  it('rgb를 hex로 바꾸고 반투명은 흰색에 합성한다', () => {
    expect(toHex('rgb(192, 0, 10)')).toBe('#c0000a');
    expect(toHex('1px solid rgba(0, 0, 0, 0.5)')).toBe('1px solid #808080');
  });
});

describe('테두리 풀어 쓰기', () => {
  it('브라우저가 합친 표기를 변마다 나눈다', () => {
    const style = parseStyle('border-width: medium 2px 1px; border-style: none solid dashed; border-color: currentcolor rgb(255, 0, 0) rgb(0, 0, 255)');
    expandBorders(style);
    expect(Object.fromEntries(style)).toEqual({
      'border-top': 'none',
      'border-right': '2px solid #ff0000',
      'border-bottom': '1px dashed #0000ff',
      'border-left': '2px solid #ff0000',
    });
  });
});

describe('메일용 HTML', () => {
  it('병합된 표의 모든 셀에 올바른 너비를 준다', async () => {
    const { html } = await toEmail(
      '<table><tbody><tr><td rowspan="2" colwidth="80"><p>a</p></td><td colspan="2" colwidth="120,200"><p>b</p></td></tr>' +
        '<tr><td colwidth="120"><p>c</p></td><td colwidth="200" style="background-color: rgb(255, 0, 0)"><p>d</p></td></tr></tbody></table>',
    );
    const table = parse(html).querySelector('table')!;
    expect(table.getAttribute('width')).toBe('400');
    expect([...table.querySelectorAll('td')].map((c) => c.getAttribute('width'))).toEqual(['80', '320', '120', '200']);
    expect([...table.querySelectorAll('col')].map((c) => c.getAttribute('width'))).toEqual(['80', '120', '200']);
    expect(table.querySelectorAll('td')[3].getAttribute('bgcolor')).toBe('#ff0000');
    expect(html).not.toContain('colwidth');
  });

  it('셀마다 다른 테두리와 세로 정렬을 유지한다', async () => {
    const { html } = await toEmail(
      '<table><tbody><tr><td style="border-top: none; border-right: 2px solid rgb(255, 0, 0); border-bottom: none; border-left: none; vertical-align: middle"><p>a</p></td></tr></tbody></table>',
    );
    const cell = parse(html).querySelector('td')!;
    expect(cell.getAttribute('valign')).toBe('middle');
    expect(cell.getAttribute('style')).toContain('border-right:2px solid #ff0000');
    expect(cell.getAttribute('style')).not.toContain('#bfbfbf');
  });

  it('행 높이를 Outlook도 읽도록 셀에 적는다', async () => {
    const { html } = await toEmail('<table><tbody><tr style="height: 80px"><td rowspan="2"><p>가</p></td><td><p>나</p></td></tr><tr><td><p>다</p></td></tr></tbody></table>');
    const cells = [...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('td')];
    expect(cells.map((cell) => cell.getAttribute('height'))).toEqual([null, '80', null]);
    expect(cells[1].style.height).toBe('80px');
  });

  it('표의 위치는 Outlook도 읽는 정렬 상자로 바꾼다', async () => {
    for (const [right, align] of [['auto', 'center'], ['0', 'right']]) {
      const { html } = await toEmail(`<table style="margin-left: auto; margin-right: ${right}"><tbody><tr><td colwidth="200"><p>a</p></td></tr></tbody></table>`);
      expect(html).toMatch(new RegExp(`<div align="${align}"><table [^>]*text-align:\\s?left`));
    }
  });

  it('너비가 없는 열은 본문 폭을 나눠 갖는다', async () => {
    const { html } = await toEmail('<table><tbody><tr><td><p>a</p></td><td colwidth="200"><p>b</p></td></tr></tbody></table>');
    expect([...parse(html).querySelectorAll('td')].map((c) => c.getAttribute('width'))).toEqual(['440', '200']);
  });

  it('base64 이미지는 CID로 한 번만 첨부하고 정렬을 유지한다', async () => {
    const mail = await toEmail(
      `<img src="${PNG}" width="100" height="50" data-align="center"><img src="${PNG}"><img src="https://example.com/a.png">`,
    );
    const imgs = [...parse(mail.html).querySelectorAll('img')];
    expect(mail.attachments).toHaveLength(1);
    expect(imgs[0].getAttribute('src')).toBe(`cid:${mail.attachments[0].cid}`);
    expect(imgs[1].getAttribute('src')).toBe(imgs[0].getAttribute('src'));
    expect(imgs[2].getAttribute('src')).toBe('https://example.com/a.png');
    expect(imgs[0].parentElement!.getAttribute('align')).toBe('center');
    expect(mail.html).not.toContain('data:');
  });

  it('옆으로 글이 흐르는 이미지는 다음 문단에 넣고 Outlook용 속성을 적는다', async () => {
    const img = (side: string) => `<img src="https://x.test/a.png" data-align="wrap-${side}" width="100" height="50">`;
    const { html } = await toEmail(`${img('left')}<p>옆 글</p>${img('right')}<hr>`);
    const [left, right] = new DOMParser().parseFromString(html, 'text/html').querySelectorAll('img');
    expect(left.parentElement!.textContent).toBe('옆 글');
    expect([left.align, left.style.float, left.hspace, left.style.width]).toEqual(['left', 'left', 12, '100px']);
    expect([right.align, right.parentElement!.textContent]).toEqual(['right', '']);
    expect(html).not.toContain('data-align');
  });

  it('동영상은 대표 그림과 링크로 바꾼다', async () => {
    const { html, text, attachments } = await toEmail('<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=90" data-align="center"></iframe><video src="https://x.test/a.mp4"></video>');
    expect(html).not.toMatch(/<iframe|<video/);
    expect(html).toContain('src="https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg"');
    expect(html).toContain('href="https://www.youtube.com/watch?v=dQw4w9WgXcQ&amp;t=90s"');
    expect(text).toBe('\n▶ 동영상 보기: https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=90s\n▶ 동영상 보기: https://x.test/a.mp4\n'.trimStart());
    expect(attachments).toEqual([]);
  });

  it('댓글은 받는 사람에게 넘어가지 않는다', async () => {
    const { html, text } = await toEmail('<p>앞 <span data-comment="{&quot;text&quot;:&quot;비밀&quot;}"><strong>글</strong></span></p>');
    expect(html).toContain('<strong>글</strong>');
    expect(html + text).not.toMatch(/비밀|data-comment/);
  });

  it('첨부 파일은 도메인이 있는 링크로 바꾼다', async () => {
    const { html, text } = await toEmail('<p><a href="/files/a" download="a.zip" data-attachment="10">a.zip (10B)</a></p>');
    expect(html).toContain(`href="${location.origin}/files/a"`);
    expect(html).not.toMatch(/download|data-/);
    expect(text).toContain('a.zip (10B)');
  });

  it('줄간격, 글꼴, 빈 문단, 인용을 메일용으로 바꾼다', async () => {
    const { html } = await toEmail(
      '<p style="line-height: 1.8"><span style="font-family: 궁서">가</span></p><p><br></p><blockquote><p>인용</p></blockquote>',
    );
    expect(html).toContain('line-height:27px');
    expect(html).toContain("궁서,'Malgun Gothic'");
    expect(parse(html).querySelectorAll('p')[1].textContent).toBe('\u00a0');
    expect(html).not.toContain('<blockquote');
  });

  it('문단 들여쓰기를 유지한다', async () => {
    const { html } = await toEmail('<p style="margin-left: 64px">가</p>');
    expect(html).toContain('margin:0;');
    expect(html).toMatch(/margin:0;.*margin-left:64px/);
  });

  it('줄간격은 문단에서 가장 큰 글자를 기준으로 px로 바꾼다', async () => {
    const { html } = await toEmail('<p style="line-height: 2">가<span style="font-size: 15pt">나</span></p>');
    expect(html).toContain('mso-line-height-rule:at-least;line-height:40px');
  });

  it('텍스트 본문을 만든다', async () => {
    const { text } = await toEmail(
      '<h1>제목</h1><ol><li><p>하나</p><ul><li><p>안쪽</p></li></ul></li><li><p>둘</p></li></ol>' +
        '<table><tbody><tr><td><p>a</p></td><td><p>b</p></td></tr></tbody></table><p><a href="https://example.com">링크</a></p>',
    );
    expect(text).toBe('제목\n1. 하나\n   - 안쪽\n2. 둘\na\tb\n링크 (https://example.com)\n');
  });

  it('큰 본문과 읽을 수 없는 이미지를 경고한다', async () => {
    const { warnings } = await toEmail(`<img src="data:broken"><p>${'가'.repeat(40000)}</p>`);
    expect(warnings).toHaveLength(2);
  });
});

describe('eml', () => {
  it('ASCII만 쓰고, 한글 제목과 본문을 복원할 수 있다', async () => {
    const mail = await toEmail(`<p>안녕하세요 😀</p><img src="${PNG}">`);
    const subject = '아주 긴 한글 제목으로 인코딩 단위가 나뉘는지 확인합니다 😀';
    const eml = toEml(mail, { subject, from: '홍길동 <a@example.com>', to: 'b@example.com', draft: true });
    expect(eml).toMatch(/^[\x00-\x7f]*$/);
    expect(eml.split('\r\n').every((line) => line.length <= 78 || /boundary|cid|Content-ID/i.test(line))).toBe(true);
    const decode = (b64: string) => Buffer.from(b64, 'base64').toString('utf8');
    const raw = /Subject: ([\s\S]*?)\r\nDate:/.exec(eml)![1];
    expect(raw.split('\r\n ').map((w) => decode(w.slice(10, -2))).join('')).toBe(subject);
    expect(eml).toMatch(/^From: =\?UTF-8\?B\?.+\?= <a@example.com>/);
    const htmlPart = /Content-Type: text\/html[\s\S]*?\r\n\r\n([\s\S]*?)\r\n--/.exec(eml)![1];
    expect(decode(htmlPart)).toBe(mail.html);
    expect(eml).toContain(`Content-ID: <${mail.attachments[0].cid}>`);
  });

  it('제목의 줄바꿈으로 헤더를 추가할 수 없다', async () => {
    const eml = toEml(await toEmail('<p>a</p>'), { subject: 'x\r\nBcc: evil@example.com' });
    expect(eml).not.toMatch(/^Bcc:/m);
  });
});

it('eml의 받는 사람이 여러 명이어도 주소를 그대로 둔다', async () => {
  const to = '홍길동 <a@example.com>, "김, 부장" <b@example.com>, c@example.com, "Lee, J" <d@example.com>';
  const line = /^To: (.*)$/m.exec(toEml(await toEmail('<p>a</p>'), { subject: 'x', to }).replace(/\r\n /g, ' '))![1];
  const decoded = line.replace(/=\?UTF-8\?B\?(.+?)\?=/g, (_all, b64) => Buffer.from(b64, 'base64').toString('utf8'));
  expect(decoded).toBe('홍길동 <a@example.com>, 김, 부장 <b@example.com>, c@example.com, "Lee, J" <d@example.com>');
});

describe('메일 변수', () => {
  it('나뉜 글자와 링크까지 받는 사람의 값으로 바꾸고, 값의 HTML은 글자로 넣는다', async () => {
    const { html, text, warnings } = await toEmail('<p>{이<strong>름</strong>}님, {이름}님 {금액}</p><p><a href="https://a.kr/?n={이름}">보기</a> {회사}</p>', {
      variables: { 이름: '<b>김&하늘', 금액: 3000 },
    });
    expect(text).toContain('<b>김&하늘님, <b>김&하늘님 3000');
    expect(html).not.toContain('<b>김');
    expect(html).toContain(`n=${encodeURIComponent('<b>김&하늘')}`);
    expect(warnings).toEqual(['바꾸지 않은 자리가 있습니다: {회사}']);
  });

  it('값 속의 {이름}은 다시 바꾸지 않는다', () => {
    expect(fillVariables('<p>{가}{나}</p>', { 가: '{나}', 나: '끝' })).toBe('<p>{나}끝</p>');
  });
});

describe('메일의 번호와 목차', () => {
  it('다단계 번호를 글자로 적는다', async () => {
    const { html, text } = await toEmail('<ol data-numbering="multi" start="2"><li><p>가</p><ol data-numbering="multi"><li><p>나</p></li><li><p>다</p><p>이어서</p><ul><li><p>점</p></li></ul></li></ol></li><li><p>라</p></li></ol>');
    expect(html).not.toContain('<ol');
    expect(text.split('\n').map((line) => line.trim().replace(/\s+/g, ' '))).toEqual(['2. 가', '2.1. 나', '2.2. 다', '이어서', '- 점', '3. 라', '']);
  });

  it('목차는 링크 없이 글자로 두고, 문단 간격을 지킨다', async () => {
    const { html } = await toEmail('<nav data-toc=""><p><a href="#oe-h-1">장</a></p></nav><h1 id="oe-h-1">장</h1><p style="margin-top: 6pt">글</p>');
    expect(html).not.toMatch(/<nav|href="#/);
    expect(html).toMatch(/margin-top:\s*6pt/);
  });
});
