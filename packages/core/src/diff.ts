/** 바뀐 곳을 표시한 HTML. 보여주기만 하는 것으로, 저장하거나 에디터에 넣지 않는다. */
export interface Comparison {
  /** 추가된 곳은 data-diff="insert", 지워진 곳은 "delete", 서식만 바뀐 곳은 "format" */
  html: string;
  /** 바뀐 곳의 개수 */
  changes: number;
}

type Kind = 'insert' | 'delete' | 'format';
interface Token {
  key: string;
  /** 글자, 또는 이미지처럼 나눌 수 없는 요소 */
  content: string | Element;
  /** 문단과 이 글자 사이의 서식 요소 */
  path: Element[];
}
interface Part {
  same?: [number, number];
  before: number[];
  after: number[];
}

const TEXT_BLOCK = /^(P|H[1-6]|PRE)$/;
const CONTAINER = /^(UL|OL|LI|BLOCKQUOTE|TABLE|TBODY|THEAD|TFOOT|TR|TD|TH)$/;
/** 이보다 크면 표를 만들지 않고 모두 바뀐 것으로 본다. */
const MAX_CELLS = 16_000_000;
/** 낱말이 이만큼 같으면 고친 문단으로, 아니면 지우고 새로 쓴 문단으로 본다. */
const SIMILAR = 0.4;

/** 양쪽에 순서대로 있는 것 중 가장 긴 것. 짝지은 번호를 돌려준다. */
function matches(a: string[], b: string[]): [number, number][] {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const [n, m] = [a.length - start - end, b.length - start - end];
  const found: [number, number][] = Array.from({ length: start }, (_, i) => [i, i]);
  if (n && m && (n + 1) * (m + 1) <= MAX_CELLS) {
    const width = m + 1;
    const best = new Uint16Array((n + 1) * width);
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        best[i * width + j] = a[start + i] === b[start + j] ? best[(i + 1) * width + j + 1] + 1 : Math.max(best[(i + 1) * width + j], best[i * width + j + 1]);
      }
    }
    for (let i = 0, j = 0; i < n && j < m; ) {
      if (a[start + i] === b[start + j]) found.push([start + i++, start + j++]);
      else if (best[(i + 1) * width + j] >= best[i * width + j + 1]) i++;
      else j++;
    }
  }
  for (let i = end; i > 0; i--) found.push([a.length - i, b.length - i]);
  return found;
}

/** 같은 곳과, 그 사이의 바뀐 곳을 차례로 돌려준다. */
function parts(pairs: [number, number][], before: number, after: number): Part[] {
  const out: Part[] = [];
  const range = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i);
  let [i, j] = [0, 0];
  for (const [x, y] of [...pairs, [before, after] as [number, number]]) {
    if (x > i || y > j) out.push({ before: range(i, x), after: range(j, y) });
    if (x < before || y < after) out.push({ same: [x, y], before: [], after: [] });
    [i, j] = [x + 1, y + 1];
  }
  return out;
}

const shell = (el: Element) => (el.cloneNode(false) as Element).outerHTML;
/** 각주의 번호 */
const NOTE_LINK = 'a[id^="oe-fn"]';
/** 셀이나 항목이 다르면 붙어 있어도 다른 낱말이다. */
function words(el: Element): string[] {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const found: string[] = [];
  while (walker.nextNode()) if (!walker.currentNode.parentElement?.matches(NOTE_LINK)) found.push(...((walker.currentNode as Text).data.match(/[\p{L}\p{N}]+/gu) ?? []));
  return found;
}

function similarity(a: Element, b: Element): number {
  const [x, y] = [words(a), words(b)];
  if (!x.length || !y.length) return 0;
  const left = new Map<string, number>();
  for (const word of x) left.set(word, (left.get(word) ?? 0) + 1);
  let shared = 0;
  for (const word of y) {
    const count = left.get(word) ?? 0;
    if (count) shared++;
    left.set(word, count - 1);
  }
  return (2 * shared) / (x.length + y.length);
}

function tokenize(block: Element): Token[] {
  const tokens: Token[] = [];
  const walk = (parent: Element, path: Element[]) => {
    for (const node of parent.childNodes) {
      if (node.nodeType === 3) {
        // 줄 끝의 공백은 저장할 때 nbsp가 되므로 같은 것으로 본다.
        for (const text of (node as Text).data.match(/[\p{L}\p{N}]+|\s+|[^\p{L}\p{N}\s]/gu) ?? []) tokens.push({ key: text.replace(/\u00a0/g, ' '), content: text, path });
      } else if (node.nodeType === 1) {
        const el = node as Element;
        // 앞에 각주를 넣으면 뒤의 번호가 모두 밀린다. 내용이 같으면 같은 각주다.
        if (el.matches(`sup[data-footnote], ${NOTE_LINK}`)) tokens.push({ key: `footnote:${el.getAttribute('data-footnote') ?? ''}`, content: el, path });
        else if (!el.childNodes.length || el.hasAttribute('data-attachment')) tokens.push({ key: el.outerHTML, content: el, path });
        else walk(el, [...path, el]);
      }
    }
  };
  walk(block, []);
  return tokens;
}

/** 병합된 셀이 있는 표의 짜임새. 병합이 없으면 '' */
const spans = (table: Element) =>
  table.querySelector('[colspan]:not([colspan="1"]), [rowspan]:not([rowspan="1"])')
    ? [...table.querySelectorAll('tr')].map((row) => [...row.children].map((cell) => `${cell.getAttribute('colspan')}x${cell.getAttribute('rowspan')}`).join()).join(';')
    : '';

/** 앞의 글을 뒤의 글로 고쳤을 때 바뀐 곳을 표시한다. 둘 다 저장용 HTML이어야 한다. */
export function compareHTML(before: string, after: string): Comparison {
  let changes = 0;
  const read = (html: string) => {
    const template = document.createElement('template');
    template.innerHTML = html;
    // 목차가 생기면 제목에 붙는 이름이다. 글이 바뀐 것이 아니다.
    template.content.querySelectorAll('h1, h2, h3, h4').forEach((heading) => heading.removeAttribute('id'));
    // 각주는 하나씩 비교한다.
    for (const list of template.content.querySelectorAll('section[data-footnotes]')) list.replaceWith(document.createElement('hr'), ...list.childNodes);
    return [...template.content.children];
  };
  const mark = (el: Element, kind: Kind) => {
    changes++;
    el.setAttribute('data-diff', kind);
    return el;
  };
  const whole = (el: Element, kind: Kind) => mark(el.cloneNode(true) as Element, kind);

  function inline(a: Element, b: Element): Element {
    const out = b.cloneNode(false) as Element;
    const [old, now] = [tokenize(a), tokenize(b)];
    let pairs = matches(old.map(({ key }) => key), now.map(({ key }) => key));
    // 바뀐 낱말 사이에 공백이나 부호만 같으면 이어서 바뀐 것으로 본다.
    const paired = new Set(pairs.map(([i, j]) => `${i},${j}`));
    pairs = pairs.filter(([i, j]) => /[\p{L}\p{N}<]/u.test(old[i].key) || paired.has(`${i - 1},${j - 1}`) || paired.has(`${i + 1},${j + 1}`));

    let open: { source: Element; el: Element }[] = [];
    const add = ({ content, path }: Token, kind?: Kind) => {
      let depth = 0;
      while (depth < open.length && depth < path.length && (open[depth].source === path[depth] || shell(open[depth].source) === shell(path[depth]))) depth++;
      open = open.slice(0, depth);
      for (const source of path.slice(depth)) {
        const el = source.cloneNode(false) as Element;
        (open.at(-1)?.el ?? out).append(el);
        open.push({ source, el });
      }
      let parent = open.at(-1)?.el ?? out;
      if (kind) {
        const last = parent.lastChild as Element | null;
        if (last?.nodeType === 1 && last.getAttribute('data-diff') === kind && /^(INS|DEL|SPAN)$/.test(last.tagName)) parent = last;
        else {
          const wrap = out.ownerDocument.createElement({ insert: 'ins', delete: 'del', format: 'span' }[kind]);
          wrap.setAttribute('data-diff', kind);
          parent.append(wrap);
          parent = wrap;
        }
      }
      parent.append(typeof content === 'string' ? content : content.cloneNode(true));
    };
    let formatting = false;
    for (const { same, before: removed, after: added } of parts(pairs, old.length, now.length)) {
      if (same) {
        const [x, y] = [old[same[0]], now[same[1]]];
        const differs = x.path.map(shell).join() !== y.path.map(shell).join();
        if (differs && !formatting) changes++;
        formatting = differs;
        add(y, differs ? 'format' : undefined);
      } else {
        changes++;
        formatting = false;
        removed.forEach((i) => add(old[i], 'delete'));
        added.forEach((i) => add(now[i], 'insert'));
      }
    }
    if (shell(a) !== shell(b)) mark(out, 'format'); // 정렬이나 제목 종류만 바꿨다
    return out;
  }

  function pair(a: Element, b: Element): Element[] {
    if (TEXT_BLOCK.test(a.tagName) && TEXT_BLOCK.test(b.tagName)) return [inline(a, b)];
    const replaced = () => [whole(a, 'delete'), whole(b, 'insert')];
    if (a.tagName !== b.tagName || !CONTAINER.test(a.tagName)) return replaced();
    if (a.tagName === 'TABLE' && spans(a) !== spans(b)) return replaced();
    const out = b.cloneNode(false) as Element;
    let moved = shell(a) !== shell(b);
    if (a.tagName === 'TR') {
      if (a.children.length !== b.children.length) return replaced();
      out.append(...[...a.children].flatMap((cell, i) => (cell.tagName === b.children[i].tagName ? pair(cell, b.children[i]) : [whole(b.children[i], 'format')])));
    } else {
      const columns = [a, b].map((el) => [...el.children].find((child) => child.tagName === 'COLGROUP'));
      if (columns[1]) out.append(columns[1].cloneNode(true));
      moved ||= columns[0]?.outerHTML !== columns[1]?.outerHTML;
      const rest = (el: Element) => [...el.children].filter((child) => child.tagName !== 'COLGROUP');
      out.append(...blocks(rest(a), rest(b), /^(TD|TH|LI)$/.test(a.tagName)));
    }
    if (moved) mark(out, 'format');
    return [out];
  }

  /** inCell: 셀이나 목록 항목의 안. 문단이 하나씩이면 내용이 달라도 고친 것으로 본다. */
  function blocks(a: Element[], b: Element[], inCell = false): Element[] {
    const key = (el: Element) => (el.matches('nav[data-toc]') ? 'toc' : el.outerHTML); // 목차는 제목을 따라 저절로 바뀐다
    return parts(matches(a.map(key), b.map(key)), a.length, b.length).flatMap(({ same, before: removed, after: added }) => {
      if (same) return [b[same[1]].cloneNode(true) as Element];
      if (inCell && removed.length === 1 && added.length === 1) return pair(a[removed[0]], b[added[0]]);
      const out: Element[] = [];
      let next = 0;
      for (const i of removed) {
        let best = -1;
        let score = SIMILAR;
        // 표의 짜임새는 하나뿐이므로 내용이 달라도 짝짓는다.
        if (/^(TBODY|THEAD|TFOOT)$/.test(a[i].tagName)) best = added.findIndex((j, at) => at >= next && b[j].tagName === a[i].tagName);
        else {
          for (let at = next; at < Math.min(added.length, next + 50); at++) {
            const value = similarity(a[i], b[added[at]]);
            if (value >= score && (best < 0 || value > score)) [best, score] = [at, value];
          }
        }
        if (best < 0) {
          out.push(whole(a[i], 'delete'));
          continue;
        }
        while (next < best) out.push(whole(b[added[next++]], 'insert'));
        out.push(...pair(a[i], b[added[next++]]));
      }
      while (next < added.length) out.push(whole(b[added[next++]], 'insert'));
      return out;
    });
  }

  const box = document.createElement('template');
  box.content.append(...blocks(read(before), read(after)));
  return { html: box.innerHTML, changes };
}
