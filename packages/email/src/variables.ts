export type VariableValues = Record<string, string | number>;

const BLOCKS = 'p,h1,h2,h3,h4,h5,h6,li,td,th,pre,div,blockquote';

/** 본문의 {이름}을 받는 사람의 값으로 바꾼다. 값은 글자로만 들어가므로 HTML이 섞여 있어도 안전하다. */
export function replaceVariables(root: Element, values: VariableValues): void {
  const tokens = Object.entries(values).map(([name, value]) => ({ token: `{${name}}`, value: String(value) }));
  const doc = root.ownerDocument;
  // 이름의 일부만 굵게 해도 글자가 나뉘므로, 같은 문단의 글자를 이어서 찾는다.
  const groups: Text[][] = [];
  let last: Element | null = null;
  const walker = doc.createTreeWalker(root, 4 /* SHOW_TEXT */);
  while (walker.nextNode()) {
    const text = walker.currentNode as Text;
    const block = text.parentElement!.closest(BLOCKS);
    if (!groups.length || block !== last) groups.push([]);
    last = block;
    groups.at(-1)!.push(text);
  }
  for (const nodes of groups) {
    const all = nodes.map((node) => node.data).join('');
    const found = tokens
      .flatMap(({ token, value }) => {
        const out: { at: number; end: number; value: string }[] = [];
        for (let at = all.indexOf(token); at >= 0; at = all.indexOf(token, at + token.length)) out.push({ at, end: at + token.length, value });
        return out;
      })
      .sort((a, b) => b.at - a.at); // 뒤에서부터 바꾸면 앞의 위치가 달라지지 않는다
    for (const { at, end, value } of found) {
      let start = 0;
      let used = false;
      for (const node of nodes) {
        const { length } = node.data;
        const [from, to] = [Math.max(at - start, 0), Math.min(end - start, length)];
        start += length;
        if (from >= to) continue;
        node.data = node.data.slice(0, from) + (used ? '' : value) + node.data.slice(to);
        used = true;
      }
    }
  }
  for (const link of root.querySelectorAll('a[href]')) {
    let href = link.getAttribute('href')!;
    for (const { token, value } of tokens) {
      for (const name of [token, encodeURI(token), encodeURIComponent(token)]) href = href.split(name).join(encodeURIComponent(value));
    }
    link.setAttribute('href', href);
  }
}

/** 저장한 HTML의 {이름}을 값으로 바꾼 HTML을 돌려준다. */
export function fillVariables(html: string, values: VariableValues): string {
  const { body } = new DOMParser().parseFromString(`<!DOCTYPE html><body>${html}</body>`, 'text/html');
  replaceVariables(body, values);
  return body.innerHTML;
}

/** 아직 바꾸지 않은 자리 */
export const leftVariables = (root: Element): string[] => [...new Set(root.textContent!.match(/\{[^{}\n]{1,30}\}/g) ?? [])];
