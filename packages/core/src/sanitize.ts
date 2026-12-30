import DOMPurify from 'dompurify';
import { isVideoFrame } from './video';

/** 스크립트, 이벤트 속성, 위험한 URL을 제거한다. 저장 서버에서도 별도 검증이 필요하다. */
export function sanitizeHTML(html: string): string {
  const clean = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    ADD_TAGS: ['iframe'],
    ADD_ATTR: ['colwidth', 'target', 'allow', 'allowfullscreen', 'referrerpolicy'],
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select'],
  });
  if (!/<iframe/i.test(clean)) return clean;
  // 아는 동영상 사이트의 재생기만 남긴다.
  const template = document.createElement('template');
  template.innerHTML = clean;
  for (const frame of template.content.querySelectorAll('iframe')) if (!isVideoFrame(frame.getAttribute('src'))) frame.remove();
  return template.innerHTML;
}

const TAG_ALIAS: Record<string, string> = { b: 'strong', i: 'em', strike: 's', del: 's' };
// 편집기가 구조를 다시 만들면서 자연스럽게 사라지는 태그
const STRUCTURAL = new Set(['thead', 'tbody', 'tfoot', 'colgroup', 'col', 'br', 'span']);

function inventory(html: string): Set<string> {
  const template = document.createElement('template');
  template.innerHTML = html;
  const found = new Set<string>();
  for (const el of template.content.querySelectorAll('*')) {
    const raw = el.tagName.toLowerCase();
    const tag = TAG_ALIAS[raw] ?? raw;
    if (!STRUCTURAL.has(tag)) found.add(`<${tag}>`);
    for (const attr of el.attributes) {
      if (attr.name === 'style') {
        for (const prop of (el as HTMLElement).style) found.add(`style: ${prop}`);
      } else {
        found.add(`${tag}[${attr.name}]`);
      }
    }
  }
  return found;
}

/** 입력 HTML에는 있었지만 편집기를 거치며 사라진 태그, 속성, 스타일 목록 */
export function findRemoved(input: string, output: string): string[] {
  const kept = inventory(output);
  const removed = [...inventory(input)].filter((item) => !kept.has(item));
  const lostTags = removed.filter((r) => r.startsWith('<')).map((r) => r.slice(1, -1));
  // 태그 자체가 사라졌으면 그 태그의 속성은 따로 알리지 않는다
  // 서식은 다른 태그로 옮기고 남은 <span>은 뜻이 없으므로 알리지 않는다
  return removed.filter((r) => r !== '<span>' && !lostTags.some((t) => r.startsWith(`${t}[`)));
}
