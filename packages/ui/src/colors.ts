export interface EditorColors {
  /** 아이콘의 강조, 선택 표시, 적용 버튼 */
  accent?: string;
  /** 툴바의 바탕. 글자, 아이콘, 구분선은 읽을 수 있는 색으로 자동으로 정해진다 */
  toolbar?: string;
  /** 아래 막대의 바탕 */
  footer?: string;
  /** 바깥 테두리와 구분선 */
  border?: string;
}

type Rgb = readonly [number, number, number];

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];
const DARK: Rgb = [27, 31, 39];

const css = (color: Rgb) => `rgb(${color.map(Math.round).join(' ')})`;
const mix = (from: Rgb, to: Rgb, amount: number) => from.map((value, i) => value + (to[i] - value) * amount) as unknown as Rgb;

function luminance(color: Rgb): number {
  const [r, g, b] = color.map((value) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: Rgb, b: Rgb): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

/** 이 바탕에서 잘 읽히는 글자색 */
function inkOn(back: Rgb): Rgb {
  const best = (dark: Rgb) => (contrast(WHITE, back) >= contrast(dark, back) ? WHITE : dark);
  const ink = best(DARK);
  return contrast(ink, back) >= 4.5 ? ink : best(BLACK);
}

/** 어느 바탕에서나 읽힐 때까지 글자색 쪽으로 옮긴다 */
function readable(color: Rgb, ink: Rgb, backs: Rgb[]): Rgb {
  for (let amount = 0; amount < 1; amount += 0.05) {
    const next = mix(color, ink, amount);
    if (backs.every((back) => contrast(next, back) >= 4.6)) return next;
  }
  return ink;
}

/** CSS 색을 숫자로 바꾼다. 색 이름과 var()도 되고, 알 수 없는 값이면 null */
export function readColor(value: string, root: HTMLElement): Rgb | null {
  const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(value.trim())?.[1];
  if (hex) return (hex.length === 3 ? [...hex].map((c) => c + c) : hex.match(/../g)!).map((c) => parseInt(c, 16)) as unknown as Rgb;
  const probe = document.createElement('span');
  probe.style.color = value;
  if (!probe.style.color) return null;
  // 값이 없는 var()는 글자색을 물려받으므로 투명으로 구별한다.
  const holder = document.createElement('span');
  holder.style.cssText = 'display:none;color:transparent';
  holder.append(probe);
  root.append(holder);
  const computed = getComputedStyle(probe).color;
  holder.remove();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context || !computed) return null;
  context.fillStyle = computed;
  context.fillRect(0, 0, 1, 1);
  const [r, g, b, alpha] = context.getImageData(0, 0, 1, 1).data;
  return alpha ? mix(WHITE, [r, g, b], alpha / 255) : null;
}

function shades(bar: Rgb, accent: Rgb | null): Record<string, Rgb> {
  const ink = inkOn(bar);
  // 누른 버튼과 입력 칸은 글자색의 반대쪽으로 옮겨 더 잘 읽히게 한다. 이미 아주 밝거나 어두우면 그쪽으로는 티가 나지 않는다.
  const extreme = contrast(ink, bar) > 9;
  const shift = (amount: number) => (extreme ? mix(bar, ink, amount * 0.6) : mix(bar, ink === WHITE ? BLACK : WHITE, amount));
  const plate = shift(0.15);
  const soft = shift(0.3);
  const backs = [bar, plate, soft];
  return {
    bar, ink, plate, soft,
    accent: readable(accent ?? ink, ink, backs),
    danger: readable([198, 61, 61], ink, backs),
    muted: readable(mix(ink, bar, 0.35), ink, backs),
    line: mix(bar, ink, 0.2),
    field: mix(bar, ink, 0.35),
    strong: mix(bar, ink, 0.6),
  };
}

const NAMES = ['bar', 'ink', 'plate', 'soft', 'accent', 'danger', 'muted', 'line', 'field', 'strong'];

function tint(element: HTMLElement | null, color: string | undefined, root: HTMLElement): void {
  if (!element) return;
  const bar = color ? readColor(color, root) : null;
  element.classList.toggle('oe-tint', !!bar);
  const colors = bar && shades(bar, readColor('var(--oe-a)', root));
  for (const name of NAMES) {
    if (colors) element.style.setProperty(`--oe-t-${name}`, css(colors[name]));
    else element.style.removeProperty(`--oe-t-${name}`);
  }
}

/** 정한 색을 입힌다. 정하지 않은 색은 디자인의 색으로 돌아간다. 강조색이 디자인과 theme에 따라 달라지므로 그때마다 다시 부른다. */
export function paint(root: HTMLElement, colors: EditorColors): void {
  const set = (name: string, value: Rgb | null) => (value ? root.style.setProperty(name, css(value)) : root.style.removeProperty(name));
  const accent = colors.accent ? readColor(colors.accent, root) : null;
  set('--oe-accent', accent);
  set('--oe-on-accent', accent && inkOn(accent));
  const border = colors.border ? readColor(colors.border, root) : null;
  for (const name of ['--oe-line', '--oe-sep', '--oe-stroke']) set(name, border);
  tint(root.querySelector(':scope > .oe-toolbar'), colors.toolbar, root);
  tint(root.querySelector(':scope > .oe-footer'), colors.footer, root);
}
