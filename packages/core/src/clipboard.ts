import { DOMSerializer, type Schema } from '@tiptap/pm/model';
import { splitLinks } from './attachment';
import { fillFootnotes } from './footnote';

/** 문서에 적힌 원래 주소. 에디터에 다시 붙여넣을 때 쓴다. */
const ORIGINAL = 'data-oe-src';

function absoluteUrl(src: string): string {
  try {
    return new URL(src, document.baseURI).href;
  } catch {
    return src;
  }
}

/** 복사하는 HTML의 이미지에 도메인까지 적는다. Word 같은 다른 프로그램은 /uploads/a.png처럼 적힌 이미지를 찾지 못한다. */
export function clipboardSerializer(schema: Schema): DOMSerializer {
  const base = DOMSerializer.fromSchema(schema);
  const serializer = new DOMSerializer(base.nodes, base.marks);
  serializer.serializeFragment = (fragment, options, target) => {
    const result = base.serializeFragment(fragment, options, target);
    splitLinks(result as DocumentFragment);
    fillFootnotes(result as DocumentFragment);
    for (const img of result.querySelectorAll('img[src]')) {
      const src = img.getAttribute('src')!;
      const url = absoluteUrl(src);
      if (/^data:/i.test(src) || url === src) continue;
      img.setAttribute('src', url);
      img.setAttribute(ORIGINAL, src);
    }
    return result;
  };
  return serializer;
}

/** 같은 사이트에서 복사한 이미지는 문서에 적혀 있던 주소로 되돌린다. 다른 사이트에서 왔으면 도메인이 있는 주소를 그대로 쓴다. */
export function restoreImageUrls(html: string): string {
  if (!html.includes(ORIGINAL)) return html;
  const template = document.createElement('template');
  template.innerHTML = html;
  for (const img of template.content.querySelectorAll(`img[${ORIGINAL}]`)) {
    const src = img.getAttribute(ORIGINAL)!;
    if (absoluteUrl(src) === img.getAttribute('src')) img.setAttribute('src', src);
    img.removeAttribute(ORIGINAL);
  }
  return template.innerHTML;
}
