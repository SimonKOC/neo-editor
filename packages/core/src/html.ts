import { dropFootnoteList } from './footnote';

const NBSP = '\u00a0';
const TAB = '\u2003'; // Word 파일을 읽을 때와 같이 전각 공백으로 바꾼다
const TEXT_BLOCKS = 'p,h1,h2,h3,h4,h5,h6';

/**
 * 편집 엔진의 HTML을 저장용으로 다듬는다.
 * 브라우저가 합치거나 숨기는 공백은 nbsp로, 탭은 전각 공백으로, 빈 문단은 <br>로 표시해 다시 열어도 유지되게 한다.
 */
export function toStorageHTML(html: string): string {
  const template = document.createElement('template');
  template.innerHTML = html;
  for (const block of template.content.querySelectorAll(TEXT_BLOCKS)) {
    if (!block.hasChildNodes()) {
      block.append(document.createElement('br'));
      continue;
    }
    protectSpaces(block);
  }
  return template.innerHTML;
}

const MERGED = 'SPAN,STRONG,EM,U,S,SUB,SUP,CODE'.split(',');
/** 글자 스타일에 적어도 보이는 것이 달라지지 않는 값 */
const NO_EFFECT: Record<string, RegExp> = { 'background-color': /^(transparent|rgba\(0, 0, 0, 0\))$/, 'letter-spacing': /^(normal|0(px|pt|em)?)$/ };

/**
 * 되풀이되는 글자 태그를 정리한다. 효과 없는 스타일과 빈 <span>을 없애고, 나란히 있는 똑같은 태그를 하나로 합친다.
 * 겹친 태그는 편집 엔진이 정리하지만, 같은 색을 #ff0000과 rgb(255, 0, 0)으로 적은 것은 다른 서식으로 보고 나눠 저장한다.
 */
export function tidyInline(root: ParentNode): void {
  for (const span of root.querySelectorAll('span')) {
    for (const [name, value] of Object.entries(NO_EFFECT)) if (value.test(span.style.getPropertyValue(name))) span.style.removeProperty(name);
    if (span.getAttribute('style') === '') span.removeAttribute('style');
    if (!span.attributes.length) span.replaceWith(...span.childNodes);
  }
  // 댓글과 변경 기록, 첨부 파일처럼 data- 속성이 있는 것은 하나하나가 따로 뜻이 있다.
  const canMerge = (el: Element) => MERGED.includes(el.tagName) && el.getAttributeNames().every((name) => name === 'style');
  for (const el of root.querySelectorAll(MERGED.join())) {
    if (!canMerge(el) || !root.contains(el)) continue;
    for (let next = el.nextSibling; next?.nodeType === 1 && next.cloneNode().isEqualNode(el.cloneNode()); next = el.nextSibling) {
      el.append(...next.childNodes);
      next.remove();
    }
  }
}

/** 정리한 항목을 알릴 때, 뜻이 없어 정리한 것은 빼려고 비교할 글에도 같은 정리를 한다. */
export function tidyHTML(html: string): string {
  const template = document.createElement('template');
  template.innerHTML = html;
  tidyInline(template.content);
  return template.innerHTML;
}

function protectSpaces(block: Element) {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let prevSpace = true; // 줄 시작의 공백도 사라지므로 true에서 시작
  let last: Text | null = null;
  const protectLineEnd = () => {
    if (last?.data.endsWith(' ')) last.data = last.data.slice(0, -1) + NBSP;
    last = null;
  };
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node instanceof Element || node.nodeType === 1) {
      if ((node as Element).tagName === 'BR') {
        protectLineEnd();
        prevSpace = true;
      }
      continue;
    }
    const text = node as Text;
    let out = '';
    for (const ch of text.data) {
      if (ch === '\t' || (ch === ' ' && prevSpace)) {
        out += ch === ' ' ? NBSP : TAB;
        prevSpace = false;
      } else {
        out += ch;
        prevSpace = ch === ' ';
      }
    }
    if (out !== text.data) text.data = out;
    if (out) last = text;
  }
  protectLineEnd();
}

/** 저장용 HTML의 빈 문단 표시(<p><br></p>)를 편집 엔진의 빈 문단으로 되돌린다. */
export function fromStorageHTML(html: string): string {
  const template = document.createElement('template');
  template.innerHTML = html;
  dropFootnoteList(template.content);
  for (const block of template.content.querySelectorAll(TEXT_BLOCKS)) {
    if (block.childNodes.length === 1 && block.firstElementChild?.tagName === 'BR') {
      block.replaceChildren();
    }
  }
  return template.innerHTML;
}

/** 소스 보기용 줄바꿈. 블록 태그 사이에만 넣으므로 내용은 바뀌지 않는다. */
export function formatSource(html: string): string {
  return html.replace(
    /(<\/(?:p|h[1-6]|ul|ol|li|table|colgroup|tbody|tr|td|th|blockquote|pre|nav)>|<(?:ul|ol|table|tbody|tr|colgroup|blockquote|nav)(?:\s[^>]*)?>|<hr[^>]*>|<img[^>]*>|<\/iframe>|<\/video>)(?=<)/g,
    '$1\n',
  );
}
