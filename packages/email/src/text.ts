/** HTML을 볼 수 없는 환경을 위한 텍스트 본문 */
export function toPlainText(root: Element): string {
  return blocks(root, '').join('\n').replace(/\u00a0/g, ' ').replace(/[ \t]+$/gm, '').trim() + '\n';
}

function blocks(parent: Element, indent: string): string[] {
  const out: string[] = [];
  for (const el of parent.children) {
    const tag = el.tagName;
    if (tag === 'UL' || tag === 'OL') {
      let n = Number(el.getAttribute('start') ?? 1);
      for (const li of el.children) {
        const marker = tag === 'OL' ? `${n++}. ` : '- ';
        const [first = '', ...rest] = blocks(li, `${indent}   `);
        out.push(indent + marker + first.trimStart(), ...rest);
      }
    } else if (tag === 'TABLE') {
      for (const row of (el as HTMLTableElement).rows) {
        out.push(indent + [...row.cells].map((c) => blocks(c, '').join(' ')).join('\t'));
      }
    } else if (tag === 'BLOCKQUOTE') {
      out.push(...blocks(el, '').map((line) => `${indent}> ${line}`));
    } else if (tag === 'DIV' && el.children.length) {
      out.push(...blocks(el, `${indent}   `));
    } else if (tag === 'HR') {
      out.push(`${indent}----------`);
    } else if (tag === 'IMG') {
      const alt = el.getAttribute('alt');
      if (alt) out.push(`${indent}[${alt}]`);
    } else {
      out.push(...inline(el).split('\n').map((line) => indent + line));
    }
  }
  return out;
}

function inline(node: Node): string {
  let out = '';
  for (const child of node.childNodes) {
    if (child.nodeType === 3) out += child.textContent;
    else if ((child as Element).tagName === 'BR') out += '\n';
    else if ((child as Element).tagName === 'A') {
      const href = (child as Element).getAttribute('href') ?? '';
      const label = inline(child);
      // 주소를 이미 적었거나 이미지뿐인 링크에는 덧붙이지 않는다.
      out += href && label && !label.includes(href) ? `${label} (${href})` : label;
    } else out += inline(child);
  }
  return out;
}
