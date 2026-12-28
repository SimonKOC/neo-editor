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
