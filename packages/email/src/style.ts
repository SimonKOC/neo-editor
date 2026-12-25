/** 브라우저마다 다른 CSSOM 대신, style 속성 문자열을 직접 다룬다. */
export function parseStyle(text: string | null): Map<string, string> {
  const out = new Map<string, string>();
  for (const decl of (text ?? '').match(/(?:[^;"'(]|"[^"]*"|'[^']*'|\([^)]*\))+/g) ?? []) {
    const colon = decl.indexOf(':');
    if (colon < 0) continue;
    const name = decl.slice(0, colon).trim().toLowerCase();
    const value = decl.slice(colon + 1).trim();
    if (name && value) out.set(name, value);
  }
  return out;
}

export function writeStyle(el: Element, style: Map<string, string>): void {
  if (!style.size) el.removeAttribute('style');
  else el.setAttribute('style', [...style].map(([k, v]) => `${k}:${toHex(v)}`).join(';'));
}

/** defaults는 없을 때만 넣고, forced는 항상 덮어쓴다. */
export function addStyle(el: Element, defaults: Record<string, string>, forced: Record<string, string> = {}): void {
  const style = new Map([...Object.entries(defaults), ...parseStyle(el.getAttribute('style'))]);
  for (const [k, v] of Object.entries(forced)) style.set(k, v);
  writeStyle(el, style);
}

/** 구형 Outlook을 위해 rgb()/rgba()를 #rrggbb로 바꾼다. 반투명은 흰 배경에 합성한다. */
export function toHex(value: string): string {
  return value.replace(
    /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+)(%?))?\s*\)/gi,
    (_all, r, g, b, a, pct) => {
      const alpha = a === undefined ? 1 : Math.min(1, Number(a) / (pct ? 100 : 1));
      return (
        '#' +
        [r, g, b]
          .map((c) => Math.round(Number(c) * alpha + 255 * (1 - alpha)))
          .map((c) => Math.min(255, c).toString(16).padStart(2, '0'))
          .join('')
      );
    },
  );
}

/**
 * border-width/style/color로 합쳐진 테두리를 변마다 풀어 쓴다.
 * 브라우저는 저장할 때 네 변을 합치지만, 구형 Outlook은 변마다 다른 값을 제대로 읽지 못한다.
 */
export function expandBorders(style: Map<string, string>): void {
  const names = ['border-width', 'border-style', 'border-color'];
  if (!style.has('border-style')) return;
  const [width, line, color] = names.map((name) => {
    const v = toHex(style.get(name) ?? '').split(/\s+/).filter(Boolean);
    return [v[0], v[1] ?? v[0], v[2] ?? v[0], v[3] ?? v[1] ?? v[0]];
  });
  for (const name of [...names, 'border-image']) style.delete(name);
  ['top', 'right', 'bottom', 'left'].forEach((side, i) => {
    const none = !line[i] || line[i] === 'none' || line[i] === 'hidden';
    style.set(`border-${side}`, none ? 'none' : `${width[i] ?? '1px'} ${line[i]} ${color[i] ?? '#000000'}`);
  });
}
