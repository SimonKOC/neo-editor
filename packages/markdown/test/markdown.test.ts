import { EditorCore } from '@neo-editor/core';
import { expect, it } from 'vitest';
import { importMarkdown, MarkdownError } from '../src';

/** 편집기에 넣고 다시 꺼낸 HTML */
async function open(markdown: string) {
  const { html, lost } = await importMarkdown(markdown);
  const editor = new EditorCore(document.createElement('div'), { content: html });
  const out = editor.getHTML();
  editor.destroy();
  return { html: out, lost };
}

it.each([
  ['제목', '# 하나\n\n둘\n===\n\n###### 여섯', ['<h1>하나</h1>', '<h1>둘</h1>', '<h4>여섯</h4>']],
  ['글자 서식', '**굵게** *기울임* ~~취소~~ `코드` [링크](https://example.com/)', ['<strong>굵게</strong>', '<em>기울임</em>', '<s>취소</s>', '<code>코드</code>', 'href="https://example.com/"']],
  ['목록', '- 가\n  1. 나\n- 다', ['<ul><li><p>가</p><ol><li><p>나</p></li></ol></li><li><p>다</p></li></ul>']],
  ['할 일 목록', '- [x] 끝\n- [ ] 남음', ['☑ 끝', '☐ 남음']],
  ['인용과 구분선', '> 인용\n\n---\n\n끝', ['<blockquote><p>인용</p></blockquote>', '<hr>']],
  ['코드', '```js\nif (a < b) {\n  c();\n}\n```', ['if (a &lt; b) {\n  c();\n}</code></pre>']],
  ['표', '| 가 | 나 |\n|---|--:|\n| 1 | 2 |', ['<th', '<p>가</p>', '<p style="text-align: right;">2</p>']],
  ['그림', '![설명](https://example.com/a.png)', ['src="https://example.com/a.png"', 'alt="설명"']],
])('%s', async (_name, markdown, expected) => {
  const { html, lost } = await open(markdown);
  for (const part of expected) expect(html).toContain(part);
  expect(lost).toEqual({});
});

it.each([
  ['**단어(word)**는', '<strong>단어(word)</strong>는'],
  ['이것은**"인용"**이다', '이것은<strong>"인용"</strong>이다'],
  ['**`code`**를', '<strong><code>code</code></strong>를'],
  ['**[링크](https://a.example/)**를', '<strong><a href="https://a.example/">링크</a></strong>를'],
  ['`**(가)**나`', '<code>**(가)**나</code>'],
  ['2 ** (3) ** 4', '2 ** (3) ** 4'],
  ['\\*\\*(가)\\*\\*나', '**(가)**나'],
])('조사가 붙은 굵은 글자: %s', async (markdown, expected) => {
  expect((await importMarkdown(markdown)).html).toBe(`<p>${expected}</p>`);
});

it('각주를 편집기의 각주로 옮긴다', async () => {
  const { html } = await open('가[^a] 나[^없음]\n\n[^a]: **첫** <줄> & "둘"\n    이어서\n\n다음 문단');
  expect(html).toContain('data-footnote="첫');
  expect(html).toContain('이어서');
  expect(html).toContain('나[^없음]');
  expect(html).toContain('<p>다음 문단</p>');
  expect(html).not.toContain('[^a]');
});

it('문서 정보는 빼고, 구분선으로 시작하는 글은 그대로 둔다', async () => {
  expect((await importMarkdown('---\ntitle: 제목\n---\n본문')).html).toBe('<p>본문</p>');
  expect((await importMarkdown('---\n\n본문\n\n---\n')).html).toContain('<p>본문</p>');
});

it('가져올 수 없는 그림을 세고, 갈 곳 없는 링크는 글자만 남긴다', async () => {
  const { html, lost } = await importMarkdown('![로고](./logo.png) <img src="a.png" alt="둘"> [다음](other.md) [위로](#top)');
  expect(lost).toEqual({ images: 2 });
  expect(html).toBe('<p>로고 둘 다음 위로</p>');
});

it('그릴 수 없는 도표는 코드로 남기고 센다', async () => {
  const { html, lost } = await importMarkdown('```mermaid\n도표가 아님\n```');
  expect(lost).toEqual({ diagrams: 1 });
  expect(html).toContain('도표가 아님');
});

it('위험한 HTML은 편집기가 거른다', async () => {
  const { html } = await open('<script>alert(1)</script>\n\n<img src="https://a.example/x.png" onerror="alert(1)">\n\n[x](javascript:alert(1))');
  expect(html).not.toMatch(/script|onerror/);
});

it('여러 문자 인코딩을 읽는다', async () => {
  const read = async (bytes: number[]) => (await importMarkdown(new Uint8Array(bytes))).html;
  expect(await read([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('# 가')])).toBe('<h1>가</h1>');
  expect(await read([0xb0, 0xa1])).toBe('<p>가</p>'); // EUC-KR
  expect(await read([0xff, 0xfe, 0x00, 0xac])).toBe('<p>가</p>'); // UTF-16
  await expect(read([0x50, 0x4b, 3, 4, 0, 0])).rejects.toThrow(MarkdownError);
});
