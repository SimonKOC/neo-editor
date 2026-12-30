import { mergeAttributes, Node } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { safeUrl } from './safe-url';

export interface AttachmentAttrs {
  href: string;
  name: string;
  /** 바이트. 모르면 null */
  size: number | null;
}

export function sizeText(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  const [value, unit] = bytes < 1024 * 1024 ? [bytes / 1024, 'KB'] : bytes < 1024 ** 3 ? [bytes / 1024 ** 2, 'MB'] : [bytes / 1024 ** 3, 'GB'];
  return `${value < 10 ? Math.round(value * 10) / 10 : Math.round(value)}${unit}`;
}

const readSize = (value: unknown) => (/^\d{1,15}$/.test(String(value ?? '')) ? Number(value) : null);
const nameOf = (node: PMNode) => String(node.attrs.name || '').slice(0, 300);

/** 글자 사이에 놓이는 첨부 파일. 에디터가 없는 곳에서는 '이름 (크기)' 링크로 보인다. */
export const Attachment = Node.create({
  name: 'attachment',
  group: 'inline',
  inline: true,
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      href: { default: '', rendered: false, parseHTML: (el) => safeUrl(el.getAttribute('href')) },
      name: { default: '', rendered: false, parseHTML: (el) => el.getAttribute('download') || el.textContent?.trim() || '' },
      size: { default: null, rendered: false, parseHTML: (el) => readSize(el.getAttribute('data-attachment')) },
    };
  },
  // 링크 서식보다 먼저 확인한다.
  parseHTML: () => [{ tag: 'a[data-attachment][href]', priority: 1100, getAttrs: (el) => (safeUrl(el.getAttribute('href')) ? null : false) }],
  renderHTML({ node, HTMLAttributes }) {
    const size = readSize(node.attrs.size);
    const name = nameOf(node);
    return [
      'a',
      mergeAttributes(HTMLAttributes, { href: safeUrl(node.attrs.href), download: name, 'data-attachment': String(size ?? '') }),
      size === null ? name : `${name} (${sizeText(size)})`,
    ];
  },
  renderText: ({ node }) => nameOf(node),
});

/** 첨부 파일이나 각주가 든 글자에 링크를 걸면 링크 안에 링크가 생긴다. 바깥 링크를 그 앞뒤로 나눈다. */
export function splitLinks(root: ParentNode): void {
  for (const file of root.querySelectorAll('a a[data-attachment], a sup[data-footnote]')) {
    const outer = file.parentElement!.closest('a')!;
    // 댓글이나 변경 기록이 사이에 끼어 있으면 그것도 함께 나눈다.
    for (let part: Element = file, done = false; !done; ) {
      const parent = part.parentElement!;
      done = parent === outer;
      const [before, middle] = [parent.cloneNode() as Element, parent.cloneNode() as Element];
      while (parent.firstChild !== part) before.append(parent.firstChild!);
      if (before.hasChildNodes()) parent.before(before);
      parent.before(done ? part : middle);
      if (!done) middle.append(part);
      if (!parent.hasChildNodes()) parent.remove();
      part = middle;
    }
  }
}
