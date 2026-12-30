import { addStyle, parseStyle } from './style';

/** 메일에서는 본문 안의 자리로 가는 링크가 동작하지 않으므로 목차를 글자로 둔다. */
export function replaceToc(root: Element): void {
  for (const nav of root.querySelectorAll('nav[data-toc]')) {
    for (const link of nav.querySelectorAll('a')) link.replaceWith(...link.childNodes);
    nav.replaceWith(...nav.childNodes);
  }
}

/** 각주도 번호와 내용을 글자로 둔다. */
export function replaceFootnotes(root: Element): void {
  for (const ref of root.querySelectorAll('sup[data-footnote]')) {
    ref.removeAttribute('data-footnote');
    ref.textContent = ref.textContent;
  }
  for (const list of root.querySelectorAll('section[data-footnotes]')) {
    for (const link of list.querySelectorAll('a[id]')) link.replaceWith(...link.childNodes);
    list.replaceWith(root.ownerDocument.createElement('hr'), ...list.childNodes);
  }
}

/** 1.1.처럼 매기는 번호는 메일 프로그램이 그리지 못하므로, 번호를 글자로 적은 문단으로 바꾼다. */
export function replaceNumbering(root: Element): void {
  const SELECTOR = 'ol[data-numbering="multi"]';
  for (const list of root.querySelectorAll(SELECTOR)) {
    if (list.isConnected && !list.parentElement!.closest(SELECTOR)) list.replaceWith(...flatten(list, [], 0));
  }
}

function flatten(list: Element, path: number[], left: number): Element[] {
  const out: Element[] = [];
  const doc = list.ownerDocument;
  const hang = 28 + path.length * 14; // 1.1.1.은 1.보다 넓다
  const start = Number(list.getAttribute('start') ?? 1);
  [...list.children].forEach((item, i) => {
    const number = [...path, (Number.isInteger(start) ? start : 1) + i];
    const blocks = [...item.children];
    if (!blocks[0]?.matches('p,h1,h2,h3,h4')) blocks.unshift(doc.createElement('p'));
    blocks.forEach((block, n) => {
      if (block.tagName === 'OL') return out.push(...flatten(block, number, left + hang));
      if (block.matches('p,h1,h2,h3,h4')) {
        const own = parseFloat(parseStyle(block.getAttribute('style')).get('margin-left') ?? '') || 0;
        addStyle(block, {}, { 'margin-left': `${left + hang + own}px`, ...(n ? {} : { 'text-indent': `-${hang}px` }) });
        if (!n) block.prepend(`${number.join('.')}.\u00a0\u00a0`);
        return out.push(block);
      }
      const box = doc.createElement('div');
      box.setAttribute('style', `margin-left:${left + hang}px`);
      box.append(block);
      return out.push(box);
    });
  });
  return out;
}
