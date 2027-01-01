import { EditorCore } from '@neo-editor/core';
import { afterEach, expect, it } from 'vitest';
import * as Y from 'yjs';
import { createCollaboration } from '../src';

const editors: EditorCore[] = [];
afterEach(() => editors.splice(0).forEach((e) => e.destroy()));
function pair(options = {}) {
  const docs = [new Y.Doc(), new Y.Doc()];
  docs[0].on('update', (u, origin) => origin !== 'net' && Y.applyUpdate(docs[1], u, 'net'));
  docs[1].on('update', (u, origin) => origin !== 'net' && Y.applyUpdate(docs[0], u, 'net'));
  return docs.map((document, i) => {
    const editor = new EditorCore(document.clientID ? globalThis.document.body.appendChild(globalThis.document.createElement('div')) : (null as never), {
      collaboration: createCollaboration({ document }),
      trackChanges: { author: `사람${i + 1}` },
      ...options,
    });
    editors.push(editor);
    return editor;
  });
}

it('서식, 표, 이미지가 상대에게 똑같이 보이고 자기 것만 실행 취소한다', async () => {
  const [a, b] = pair();
  a.setHTML('<h2 style="text-align: center">제목</h2><table><tbody><tr><td colspan="2" colwidth="100,120" style="background-color: #ddeeff; vertical-align: middle"><p style="margin-left: 32px">셀</p></td></tr><tr><td><p>1</p></td><td><p>2</p></td></tr></tbody></table><img src="https://example.com/a.png" width="10" height="5" data-align="center"><p>끝</p>');
  expect(b.getHTML()).toBe(a.getHTML());
  expect(b.getHTML()).toContain('colwidth="100,120"');
  await new Promise((r) => setTimeout(r, 600)); // 0.5초 안의 편집은 한 번에 취소된다
  a.engine.commands.insertContentAt(1, 'A');
  b.engine.commands.insertContentAt(b.engine.state.doc.content.size - 1, 'B');
  a.engine.commands.undo();
  expect(a.getHTML()).toBe(b.getHTML());
  expect(a.getHTML()).toContain('끝B');
  expect(a.getHTML()).toContain('>제목</h2>');
});

it('변경 추적의 작성자가 상대에게도 보이고, 상대가 적용할 수 있다', () => {
  const [a, b] = pair();
  a.setHTML('<p>본문</p>');
  a.setTracking(true);
  a.engine.commands.insertContentAt(3, '추가');
  expect(b.getChanges().map((c) => [c.author, c.type, c.text])).toEqual([['사람1', 'insert', '추가']]);
  expect(b.isTracking()).toBe(false);
  b.acceptChange();
  expect(a.getHTML()).toBe('<p>본문추가</p>');
});

it('업로드하는 동안 상대가 앞에서 편집해도 이미지가 제자리에 들어간다', async () => {
  let finish!: (r: { url: string }) => void;
  const [a, b] = pair({ uploadImage: () => new Promise((r) => (finish = r)) });
  a.setHTML('<p>앞</p><p>자리</p><p>뒤</p>');
  a.engine.commands.setTextSelection(6);
  // jsdom은 그림을 읽지 않으므로 크기 확인을 바로 끝낸다
  const img = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')!;
  Object.defineProperty(HTMLImageElement.prototype, 'src', { ...img, set(v) { img.set!.call(this, v); queueMicrotask(() => this.onerror?.(new Event('error'))); } });
  const done = a.insertImages([new File(['x'], 'a.png', { type: 'image/png' })]);
  b.engine.commands.insertContentAt(1, '상대가 쓴 긴 글 ');
  finish({ url: 'https://example.com/a.png' });
  await done;
  Object.defineProperty(HTMLImageElement.prototype, 'src', img);
  expect(a.getHTML().replace(/<img[^>]*>/, '[그림]')).toBe('<p>상대가 쓴 긴 글 앞</p><p>자리</p>[그림]<p>뒤</p>');
  expect(b.getHTML()).toBe(a.getHTML());
});

it('상대가 보낸 위험한 값은 화면과 저장 HTML에 나오지 않는다', () => {
  const [a, b] = pair();
  a.setHTML('<p>글</p><table><tbody><tr><td><p>셀</p></td></tr></tbody></table><p>끝</p>');
  const evil = 'red; position: fixed; background: url(https://evil.example)';
  const { state, view, schema } = b.engine;
  const tr = state.tr;
  state.doc.descendants((node, pos) => {
    if (node.type.name === 'paragraph') tr.setNodeMarkup(pos, null, { ...node.attrs, lineHeight: evil, indent: evil, textAlign: evil });
    if (node.type.name === 'tableCell') tr.setNodeMarkup(pos, null, { ...node.attrs, backgroundColor: evil, verticalAlign: evil, borders: { top: evil, right: evil, bottom: evil, left: evil } });
  });
  tr.addMark(1, 2, schema.marks.textStyle.create({ color: evil, fontFamily: evil, fontSize: evil, backgroundColor: evil }));
  tr.addMark(1, 2, schema.marks.link.create({ href: 'javascript:alert(1)' }));
  view.dispatch(tr);
  for (const html of [a.getHTML(), a.engine.view.dom.outerHTML]) expect(html).not.toMatch(/position|evil|javascript/);
});

it('행 높이, 글 흘리기, 첨부 파일, 동영상, 겹친 댓글이 상대에게 똑같이 보인다', () => {
  const [a, b] = pair({ author: '가' });
  a.setHTML('<table><tbody><tr style="height: 80px"><td><p>셀</p></td></tr></tbody></table><img src="https://example.com/a.png" data-align="wrap-left"><p>글 <a href="/files/a" download="a.zip" data-attachment="5">a.zip (5B)</a></p><iframe src="https://player.vimeo.com/video/1" width="320" height="180"></iframe><p>가나다라</p>');
  const end = a.engine.state.doc.content.size - 1;
  a.engine.commands.setTextSelection({ from: end - 4, to: end - 1 });
  const first = a.addComment('하나')!;
  a.engine.commands.setTextSelection({ from: end - 2, to: end });
  a.addComment('둘');
  b.replyComment(first, '답글');
  expect(b.getComments().map(({ quote, items }) => [quote, items.length])).toEqual([['가나다', 2], ['다라', 1]]);
  expect(b.getComments()).toEqual(a.getComments());
  for (const part of ['height: 80px', 'wrap-left', 'data-attachment="5"', '<iframe']) expect(b.getHTML()).toContain(part);
  expect(b.getHTML({ comments: 'remove' })).toBe(a.getHTML({ comments: 'remove' }));
});

it('글자를 서식으로 바꿔 붙여넣은 것을 취소하면 글자로 돌아간다', async () => {
  const [a, b] = pair({ convertPastedText: async () => '<h2>가</h2>' });
  const event = Object.assign(new Event('paste', { bubbles: true, cancelable: true }), { clipboardData: { files: [], types: ['text/plain'], getData: (type: string) => (type === 'text/plain' ? '## 가' : '') } });
  a.engine.view.dom.dispatchEvent(event);
  await new Promise((r) => setTimeout(r, 5));
  expect(b.getHTML()).toContain('<h2>가</h2>');
  a.engine.commands.undo();
  expect(a.getHTML()).toContain('<p>## 가</p>');
  expect(b.getHTML()).toBe(a.getHTML());
});
