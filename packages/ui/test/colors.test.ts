import { expect, it } from 'vitest';
import { contrast, paint, readColor } from '../src/colors';

const make = () => {
  const root = document.createElement('div');
  root.innerHTML = '<div class="oe-toolbar"></div><div class="oe-footer"></div>';
  document.body.append(root);
  return root;
};
const value = (element: Element, name: string) =>
  (element as HTMLElement).style.getPropertyValue(`--oe-t-${name}`).match(/\d+/g)!.map(Number) as unknown as [number, number, number];

it('툴바에 어떤 색을 줘도 글자와 아이콘을 읽을 수 있다', () => {
  const root = make();
  const bar = root.firstElementChild!;
  const steps = ['00', '33', '66', '99', 'cc', 'ff'];
  for (const r of steps) for (const g of steps) for (const b of steps) {
    const color = `#${r}${g}${b}`;
    paint(root, { toolbar: color });
    for (const name of ['ink', 'accent', 'danger', 'muted'])
      for (const back of ['bar', 'plate', 'soft']) expect(contrast(value(bar, name), value(bar, back)), `${color} ${name}/${back}`).toBeGreaterThan(4.4);
  }
});

it('정하지 않은 색은 디자인으로 돌아가고, 모르는 색은 무시한다', () => {
  const root = make();
  const [bar, footer] = root.children;
  paint(root, { toolbar: '#123456', border: '#abc', accent: '#ffe100' });
  expect(bar.classList.contains('oe-tint')).toBe(true);
  expect(footer.classList.contains('oe-tint')).toBe(false);
  expect(root.style.getPropertyValue('--oe-line')).toBe('rgb(170 187 204)');
  expect(root.style.getPropertyValue('--oe-on-accent')).toBe('rgb(27 31 39)');
  paint(root, {});
  expect(bar.classList.contains('oe-tint')).toBe(false);
  expect(root.getAttribute('style') || '').toBe('');
  expect(bar.getAttribute('style') || '').toBe('');
  expect(readColor('이상한 색', root)).toBeNull();
});
