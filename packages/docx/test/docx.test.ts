import { EditorCore } from '@neo-editor/core';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { expect, it, vi } from 'vitest';
import { DocxError, exportDocx, importDocx } from '../src';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const bytes = async (blob: Blob) => new Uint8Array(await new Promise<ArrayBuffer>((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result as ArrayBuffer); r.readAsArrayBuffer(blob); }));
function normalize(html: string) {
  const editor = new EditorCore(document.createElement('div'), { content: html });
  const out = editor.getHTML();
  editor.destroy();
  return out;
}
/** 편집기 → Word → 편집기 */
async function roundTrip(html: string) {
  const { html: back, lost } = await importDocx(await bytes(await exportDocx(html)));
  expect(lost).toEqual({});
  return normalize(back);
}
const docx = (body: string, extra: Record<string, string> = {}) =>
  zipSync(Object.fromEntries(Object.entries({
    'word/document.xml': `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${body}</w:body></w:document>`,
    ...extra,
  }).map(([k, v]) => [k, strToU8(v)])));

it.each([
  ['글자 서식', '<p>보통 <strong>굵게</strong> <em>기울임</em> <u>밑줄</u> <s>취소</s> x<sup>2</sup> H<sub>2</sub>O <span style="color: #cc0000; font-size: 16pt; font-family: \'바탕\'; background-color: #ffff00">색</span> <span style="letter-spacing: -0.5px">자간</span></p>'],
  ['제목, 정렬, 줄간격, 들여쓰기', '<h1>하나</h1><h2 style="text-align: center">둘</h2><h4>넷</h4><p style="text-align: right">오른쪽</p><p style="line-height: 1.8">줄간격</p><p style="margin-left: 64px">들여쓰기</p>'],
  ['공백, 줄바꿈, 빈 문단', '<p>가&nbsp; &nbsp;나<br>다</p><p><br></p><p>끝</p>'],
  ['목록', '<ul><li><p>하나</p><ol><li><p>안쪽</p></li><li><p>둘</p></li></ol></li><li><p>다음</p></li></ul><p>사이</p><ol><li><p>새 번호</p></li></ol><p>사이</p><ol start="5"><li><p>다섯</p></li></ol>'],
  ['문단 간격', '<p style="margin-top: 6pt; margin-bottom: 12.5pt">가</p><h2 style="margin-top: 0pt; margin-bottom: 20pt">나</h2><p style="margin-bottom: 3pt; line-height: 1.8">다</p>'],
  ['다단계 번호', '<ol data-numbering="multi" start="2"><li><p>가</p><ol data-numbering="multi"><li><p>나</p><ol data-numbering="multi"><li><p>다</p></li></ol></li><li><p>라</p></li></ol></li><li><p>마</p></li></ol><p>사이</p><ol><li><p>보통</p><ol><li><p>안쪽</p></li></ol></li></ol>'],
  ['목차', '<nav data-toc=""></nav><h1>첫 장</h1><p>글</p><h2>안쪽</h2><p>글</p><h1>첫 장</h1>'],
  ['각주', '<p>가<sup data-footnote="첫 줄&#10;C:\\u003cb\\u003e &amp; 둘"></sup> 나<sup data-footnote="다음"></sup></p><table><tbody><tr><td colwidth="100"><p>표<sup data-footnote="표 안"></sup></p></td></tr></tbody></table><p>끝</p>'],
  ['링크와 구분선', '<p>앞 <a href="https://example.com/?a=1&amp;b=2">링크</a> 뒤</p><hr><p>끝</p>'],
  ['병합된 표', '<table><tbody><tr><th colspan="2" colwidth="100,150"><p>제목</p></th><th colwidth="80"><p>C</p></th></tr><tr><td rowspan="2" colwidth="100" style="background-color: #ddeeff; vertical-align: middle"><p>세로</p></td><td colwidth="150" style="border-top: 2px dashed #ff0000; border-right: none; border-bottom: 1px solid #000000; border-left: 3px dotted #0000ff"><p>1</p></td><td colwidth="80"><p>2</p></td></tr><tr><td colwidth="150"><p>3</p><p>4</p></td><td colwidth="80"><p><br></p></td></tr></tbody></table><p>끝</p>'],
  ['옆으로 글이 흐르는 이미지', `<p>앞</p><img src="data:image/png;base64,${PNG}" width="120" height="60" data-align="wrap-right"><p>옆 글</p><img src="data:image/png;base64,${PNG}" width="50" height="60" data-align="wrap-left"><ul><li><p>목록</p></li></ul>`],
  ['가운데에 둔 표', '<table style="margin-left: auto; margin-right: auto"><tbody><tr><td colwidth="100"><p>가</p></td></tr></tbody></table><p>끝</p>'],
  ['오른쪽에 둔 표', '<table style="margin-left: auto; margin-right: 0"><tbody><tr><td colwidth="100"><p>가</p></td></tr></tbody></table><p>끝</p>'],
  ['행 높이', '<table><tbody><tr style="height: 80px"><td colwidth="100"><p>가</p></td></tr><tr><td colwidth="100"><p>나</p></td></tr></tbody></table><p>끝</p>'],
  ['이미지', `<img src="data:image/png;base64,${PNG}" alt="그림 &quot;하나&quot;" width="120" height="60" data-align="center"><p>끝</p>`],
])('%s: Word로 저장했다가 열어도 같다', async (_name, html) => {
  const source = normalize(html);
  expect(await roundTrip(source)).toBe(source);
});

it('다단계 번호와 목차의 링크를 Word의 기능으로 만든다', async () => {
  const files = unzipSync(await bytes(await exportDocx(normalize('<nav data-toc></nav><h1>장</h1><ol data-numbering="multi"><li><p>가</p><ol><li><p>나</p></li></ol></li></ol>'))));
  expect(strFromU8(files['word/numbering.xml'])).toContain('w:val="%1.%2."');
  const body = strFromU8(files['word/document.xml']);
  const anchor = /w:anchor="([^"]+)"/.exec(body)![1];
  expect(body).toContain(`w:name="${anchor}"`);
});

it('Word가 만든 목차는 한 번만 넣고 쪽 번호 줄은 옮기지 않는다', async () => {
  const styles = '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:styleId="10"><w:name w:val="toc 1"/></w:style><w:style w:type="paragraph" w:styleId="1"><w:name w:val="heading 1"/></w:style></w:styles>';
  const line = (text: string) => `<w:p><w:pPr><w:pStyle w:val="10"/></w:pPr><w:r><w:t>${text}</w:t></w:r></w:p>`;
  const { html } = await importDocx(docx(`${line('장 3')}${line('절 5')}<w:p><w:pPr><w:pStyle w:val="1"/></w:pPr><w:r><w:t>장</w:t></w:r></w:p>`, { 'word/styles.xml': styles }));
  expect(html.match(/<nav/g)).toHaveLength(1);
  expect(html).not.toMatch(/장 3|절 5/);
});

it('동영상과 첨부 파일은 링크로 옮긴다', async () => {
  const html = await roundTrip('<iframe src="https://player.vimeo.com/video/1"></iframe><p><a href="/files/a" download="a.zip" data-attachment="10">a.zip (10B)</a></p>');
  expect(html).toContain('href="https://vimeo.com/1"');
  expect(html).toContain(`href="${location.origin}/files/a"`);
});

it('댓글은 옮기지 않는다', async () => {
  const html = await roundTrip('<p>앞 <span data-comment="{&quot;text&quot;:&quot;비밀&quot;}">글</span></p>');
  expect(html).toContain('앞 글');
  expect(html).not.toMatch(/비밀|comment/);
});

it('어두운 셀의 흰 글자를 유지한다', async () => {
  const { html } = await importDocx(await bytes(await exportDocx('<table><tbody><tr><td style="background-color: #1e4f9c; color: #ffffff"><p>가</p></td></tr></tbody></table>')));
  expect(html).toMatch(/color: #ffffff[^>]*>가/i);
});

it('이중선 테두리를 유지한다', async () => {
  const { html } = await importDocx(await bytes(await exportDocx('<table><tbody><tr><td style="border: 3px double #ff0000"><p>가</p></td></tr></tbody></table>')));
  expect(html).toContain('border-bottom: 3px double');
});

it('가져온 이미지는 주소로 읽고, 실패하면 대체 텍스트를 남긴다', async () => {
  const loadImage = vi.fn(async (url: string) => (url.includes('ok') ? Uint8Array.from(atob(PNG), (c) => c.charCodeAt(0)) : Promise.reject(new Error('CORS'))));
  const file = await bytes(await exportDocx('<img src="https://x.test/ok.png"><img src="https://x.test/no.png" alt="실패한 그림">', { loadImage }));
  const { html } = await importDocx(file);
  expect(html).toContain('data:image/png');
  expect(html).toContain('실패한 그림');
});

it('추적 중인 변경은 적용한 상태로 내보내고, Word의 변경 기록도 적용해 읽는다', async () => {
  const file = await bytes(await exportDocx('<p>가<del data-id="&quot;1&quot;">나</del><ins data-id="&quot;1&quot;">다</ins></p>'));
  expect((await importDocx(file)).html).toBe('<p>가다</p>');
  const rows = await bytes(await exportDocx('<table><tbody><tr data-changes=\'[["del",{"id":"1"}]]\'><td><p>지운 행</p></td></tr><tr data-changes=\'[["ins",{"id":"1"}]]\'><td><p>새 행</p></td></tr></tbody></table>'));
  expect((await importDocx(rows)).html).toContain('새 행');
  expect((await importDocx(rows)).html).not.toContain('지운 행');
  const word = docx('<w:p><w:ins><w:r><w:t>추가</w:t></w:r></w:ins><w:del><w:r><w:delText>삭제</w:delText></w:r></w:del></w:p>');
  expect((await importDocx(word)).html).toBe('<p>추가</p>');
});

it('작성자나 프로그램 사용자의 이름을 파일에 남기지 않는다', async () => {
  const files = unzipSync(await bytes(await exportDocx('<p>가</p>')));
  const core = strFromU8(files['docProps/core.xml']);
  expect(core).not.toMatch(/<(dc:creator|cp:lastModifiedBy)>[^<]/);
});

it('Word 필드 링크를 읽고 위험한 링크와 글자는 실행되지 않게 한다', async () => {
  const field = (url: string) => `<w:p><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText> HYPERLINK "${url}" </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>글</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>`;
  const { html } = await importDocx(docx(field('https://example.com') + field('javascript:alert(1)') + '<w:p><w:r><w:rPr><w:rFonts w:ascii="x&quot; onclick=&quot;a"/></w:rPr><w:t>&lt;img src=x onerror=alert(1)&gt;</w:t></w:r></w:p>'));
  expect(html).toContain('<a href="https://example.com">글</a>');
  expect(html).not.toMatch(/javascript|<img|onclick="/);
});

it('옮기지 못한 항목을 세고, 읽을 수 없는 파일은 이유를 알려준다', async () => {
  const { html, lost } = await importDocx(docx('<w:p><w:r><w:t>글</w:t></w:r><w:r><w:footnoteReference w:id="1"/></w:r><w:r><w:drawing/></w:r></w:p>'));
  expect(html).toBe('<p>글</p>');
  expect(lost).toEqual({ notes: 1, shapes: 1 });
  await expect(importDocx(strToU8('\xd0\xcf\x11\xe0'))).rejects.toMatchObject({ code: 'not-docx' });
  await expect(importDocx(strToU8('PK 깨진 파일'))).rejects.toBeInstanceOf(DocxError);
  await expect(importDocx(docx('<w:p>').slice())).rejects.toMatchObject({ code: 'broken' });
});

it('이미지 캡션의 글자 크기, 색, 정렬을 Word로 옮긴다', async () => {
  const blob = await exportDocx('<p data-caption="center" style="font-size: 13px; color: #5f6670; text-align: center;">그림 1</p>');
  const xml = strFromU8(unzipSync(await bytes(blob))['word/document.xml']);
  expect(xml).toMatch(/<w:jc w:val="center"\/>/);
  expect(xml).toMatch(/<w:color w:val="5F6670"\/>/i);
  expect(xml).toMatch(/<w:sz w:val="(19|20)"\/>/);
  expect(xml).toContain('그림 1');
});

it('Word의 각주와 미주를 각주로 읽고, 각주로 저장한다', async () => {
  const w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const { html, lost } = await importDocx(docx('<w:p><w:r><w:t>글</w:t></w:r><w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteReference w:id="2"/></w:r><w:r><w:endnoteReference w:id="1"/></w:r></w:p>', {
    'word/footnotes.xml': `<w:footnotes ${w}><w:footnote w:id="-1" w:type="separator"><w:p/></w:footnote><w:footnote w:id="2"><w:p><w:r><w:footnoteRef/></w:r><w:r><w:t xml:space="preserve"> 각주 </w:t></w:r><w:hyperlink><w:r><w:t>링크</w:t></w:r></w:hyperlink><w:del><w:r><w:delText>지움</w:delText></w:r></w:del></w:p><w:p><w:r><w:t>둘째 줄</w:t></w:r></w:p></w:footnote></w:footnotes>`,
    'word/endnotes.xml': `<w:endnotes ${w}><w:endnote w:id="1"><w:p><w:r><w:t>미주</w:t></w:r></w:p></w:endnote></w:endnotes>`,
  }));
  expect(lost).toEqual({});
  expect(html).toBe('<p>글<sup data-footnote="각주 링크\n둘째 줄"></sup><sup data-footnote="미주"></sup></p>');
  const files = unzipSync(await bytes(await exportDocx(normalize(html))));
  expect(strFromU8(files['word/document.xml']).match(/<w:footnoteReference /g)).toHaveLength(2);
  expect(strFromU8(files['word/document.xml'])).not.toContain('미주'); // 아래쪽 목록은 본문에 넣지 않는다
  expect(strFromU8(files['word/footnotes.xml'])).toContain('미주');
});
