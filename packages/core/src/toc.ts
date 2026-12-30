import { Node as TiptapNode } from '@tiptap/core';
import type { Node } from '@tiptap/pm/model';
import { Plugin, TextSelection } from '@tiptap/pm/state';

const STEP = 20;
interface Heading {
  level: number;
  text: string;
}

const isDeleted = (node: Node) => node.marks.some((mark) => mark.type.name === 'deletion');

function listHeadings(doc: Node): (Heading & { pos: number })[] {
  const out: (Heading & { pos: number })[] = [];
  doc.descendants((node, pos) => {
    if (isDeleted(node)) return false;
    if (node.type.name !== 'heading') return !node.isTextblock;
    let text = '';
    node.descendants((child) => {
      if (isDeleted(child)) return false;
      text += child.text ?? (child.type.name === 'hardBreak' ? ' ' : '');
      return true;
    });
    if (text.trim()) out.push({ pos, level: node.attrs.level, text: text.trim() });
    return false;
  });
  return out;
}

/** 목차의 줄들. 가장 큰 제목이 왼쪽 끝에 오게 한다. */
function drawItems(document: Document, headings: Heading[], hrefs: string[]): HTMLElement[] {
  const top = Math.min(...headings.map(({ level }) => level));
  return headings.map(({ level, text }, i) => {
    const p = document.createElement('p');
    if (level > top) p.setAttribute('style', `margin-left: ${(level - top) * STEP}px`);
    const link = document.createElement('a');
    link.setAttribute('href', hrefs[i]);
    link.textContent = text;
    p.append(link);
    return p;
  });
}

/** 같은 제목은 언제나 같은 이름이 되게 한다. 한 페이지에 글이 여럿 있어도 겹치지 않도록 제목의 글자로 만든다. */
function headingId(text: string, used: Set<string>): string {
  let hash = 5381;
  for (const char of text) hash = ((hash * 33) ^ char.codePointAt(0)!) >>> 0;
  const base = `oe-h-${hash.toString(36)}`;
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
  used.add(id);
  return id;
}

/** 저장할 HTML의 목차를 지금 제목으로 채우고, 제목에 링크가 가리킬 이름을 붙인다. */
export function fillToc(box: Element): void {
  const navs = [...box.querySelectorAll('nav[data-toc]')];
  if (!navs.length) return;
  const used = new Set<string>();
  const found: Heading[] = [];
  const hrefs: string[] = [];
  for (const el of box.querySelectorAll('h1, h2, h3, h4')) {
    if (el.closest('del[data-id], [data-changes*=\'["del"\']')) continue;
    const copy = el.cloneNode(true) as Element;
    copy.querySelectorAll('del[data-id], sup[data-footnote]').forEach((old) => old.remove());
    copy.querySelectorAll('br').forEach((br) => br.replaceWith(' '));
    const text = copy.textContent!.trim();
    if (!text) continue;
    el.id = headingId(text, used);
    found.push({ level: Number(el.tagName[1]), text });
    hrefs.push(`#${el.id}`);
  }
  for (const nav of navs) nav.replaceChildren(...drawItems(box.ownerDocument, found, hrefs));
}

/** 제목을 모은 목차. 내용은 문서에 두지 않고 그릴 때와 저장할 때 만들므로 제목을 고치면 저절로 바뀐다. */
export const TableOfContents = TiptapNode.create<{ empty: string }, { redraw: Set<(headings: ReturnType<typeof listHeadings>) => void> }>({
  name: 'tableOfContents',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addOptions: () => ({ empty: '' }),
  addStorage: () => ({ redraw: new Set() }),
  parseHTML: () => [{ tag: 'nav[data-toc]' }],
  renderHTML: () => ['nav', { 'data-toc': '' }],
  addNodeView() {
    const { empty } = this.options;
    const { redraw } = this.storage;
    return ({ view, node }) => {
      const dom = document.createElement('nav');
      dom.setAttribute('data-toc', '');
      dom.contentEditable = 'false';
      let shown = '';
      const draw = (headings: ReturnType<typeof listHeadings>) => {
        const key = JSON.stringify(headings.map(({ level, text }) => [level, text]));
        if (key === shown) return;
        shown = key;
        if (headings.length) dom.replaceChildren(...drawItems(document, headings, headings.map(() => '#')));
        else dom.replaceChildren(Object.assign(document.createElement('p'), { textContent: empty, className: 'oe-toc-empty' }));
      };
      // 누르면 그 제목으로 간다. 주소가 바뀌거나 페이지가 움직이지 않게 직접 옮긴다.
      dom.onclick = (event) => {
        const link = (event.target as Element).closest('a');
        if (!link) return;
        event.preventDefault();
        const heading = listHeadings(view.state.doc)[[...dom.querySelectorAll('a')].indexOf(link)];
        if (!heading) return;
        view.focus();
        view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, heading.pos + 1)));
        (view.nodeDOM(heading.pos) as HTMLElement | null)?.scrollIntoView({ block: 'start' });
      };
      draw(listHeadings(view.state.doc));
      redraw.add(draw);
      return {
        dom,
        update: (next) => next.type === node.type,
        ignoreMutation: () => true,
        stopEvent: (event) => event.type === 'click' || (event.type === 'mousedown' && !!(event.target as Element).closest?.('a')),
        destroy: () => redraw.delete(draw),
      };
    };
  },
  addProseMirrorPlugins() {
    const { redraw } = this.storage;
    return [
      new Plugin({
        view: () => ({
          update: (view, before) => {
            if (!redraw.size || view.state.doc === before.doc) return;
            const headings = listHeadings(view.state.doc);
            redraw.forEach((draw) => draw(headings));
          },
        }),
      }),
    ];
  },
});
