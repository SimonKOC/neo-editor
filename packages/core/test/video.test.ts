import { afterEach, expect, it } from 'vitest';
import { EditorCore, readVideo, sanitizeHTML } from '../src';

const editors: EditorCore[] = [];
function open(content: string, enabled = false) {
  const editor = new EditorCore(document.body.appendChild(document.createElement('div')), { content, trackChanges: { author: '가', enabled } });
  editors.push(editor);
  return editor;
}
afterEach(() => editors.splice(0).forEach((e) => e.destroy()));
const YOUTUBE = 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ';

it.each([
  ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=1&t=1m30s', `${YOUTUBE}?start=90`],
  ['youtu.be/dQw4w9WgXcQ?si=abc', YOUTUBE],
  ['https://m.youtube.com/shorts/dQw4w9WgXcQ', YOUTUBE],
  ['<iframe width="560" src="https://www.youtube.com/embed/dQw4w9WgXcQ?si=1&amp;start=5" allowfullscreen></iframe>', `${YOUTUBE}?start=5`],
  ['https://vimeo.com/76979871', 'https://player.vimeo.com/video/76979871'],
  ['https://vimeo.com/76979871/abcdef12', 'https://player.vimeo.com/video/76979871?h=abcdef12'],
  ['https://tv.naver.com/v/12345', 'https://tv.naver.com/embed/12345'],
  ['/files/a.mp4?x=1', '/files/a.mp4?x=1'],
  ['https://evil.test/embed/dQw4w9WgXcQ', undefined],
  ['https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ', undefined],
  ['<iframe src="https://evil.test/a.mp4"></iframe>', undefined],
  ['javascript:alert(1)//a.mp4', undefined],
  ['', undefined],
])('주소를 읽는다: %s', (input, src) => {
  expect(readVideo(input)?.src).toBe(src);
});

it('저장하고 다시 연다', () => {
  const editor = open('<p>글</p>');
  expect(editor.insertVideo('https://youtu.be/dQw4w9WgXcQ')).toBe(true);
  editor.engine.chain().setNodeSelection(0).setImageAlign('center').run();
  expect(editor.engine.can().setImageAlign('wrap-left')).toBe(false);
  editor.setImageSize(320);
  const saved = editor.getHTML();
  expect(saved).toContain(`<iframe src="${YOUTUBE}"`);
  expect(saved).toMatch(/width="320" height="180" data-align="center"/);
  const again = open('');
  expect(again.setHTML(saved).removed).toEqual([]);
  expect(again.getHTML()).toBe(saved);
  expect(open('<video controls><source src="/a.webm"></video>').getHTML()).toContain('<video src="/a.webm" controls="true"');
});

it('모르는 사이트의 iframe과 위험한 값은 남지 않는다', () => {
  const bad = '<iframe src="https://evil.test/"></iframe><iframe srcdoc="<script>1</script>"></iframe><iframe src="javascript:alert(1)"></iframe>';
  expect(sanitizeHTML(bad)).toBe('');
  expect(sanitizeHTML(`<iframe src="${YOUTUBE}" onload="alert(1)" srcdoc="x"></iframe>`)).toBe(`<iframe src="${YOUTUBE}"></iframe>`);
  const editor = open('');
  // 공동 편집으로 들어온 값은 HTML 필터를 거치지 않는다.
  editor.engine.commands.setContent({ type: 'doc', content: [{ type: 'video', attrs: { src: 'javascript:alert(1)', width: '1;x', align: 'constructor' } }] });
  expect(editor.getHTML()).not.toMatch(/javascript|iframe|;x|constructor/);
});

it('추적 중에 넣은 동영상을 적용하거나 취소한다', () => {
  const editor = open('<p>앞뒤</p>', true);
  editor.engine.commands.setTextSelection(2);
  editor.insertVideo('https://vimeo.com/1');
  expect(editor.getChanges().map((change) => change.text)).toEqual(['[동영상]']);
  expect(editor.getHTML({ changes: 'reject' })).toBe('<p>앞뒤</p>');
  expect(editor.getHTML({ changes: 'accept' })).toMatch(/^<p>앞<\/p><iframe.*<\/iframe><p>뒤<\/p>$/);
  const again = open(editor.getHTML());
  again.rejectChange();
  expect(again.getHTML()).toBe('<p>앞뒤</p>');
});
