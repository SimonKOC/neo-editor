import { expect, it } from 'vitest';
import { eraseLines } from '../src/lines';

/** 흰 바탕에 사각형을 그린다. [왼쪽, 위, 너비, 높이, 밝기] */
function draw(...boxes: [number, number, number, number, number][]) {
  const data = new Uint8ClampedArray(200 * 100 * 4).fill(255);
  for (const [left, top, width, height, value] of boxes)
    for (let y = top; y < top + height; y++) for (let x = left; x < left + width; x++) data.fill(value, (y * 200 + x) * 4, (y * 200 + x) * 4 + 3);
  eraseLines(data, 200, 100);
  return (x: number, y: number) => data[(y * 200 + x) * 4];
}

it('길고 가는 선은 옅은 회색이어도 지운다', () => {
  const at = draw([10, 20, 180, 2, 0], [50, 0, 1, 100, 180], [0, 99, 200, 1, 0]);
  expect([at(100, 20), at(100, 21), at(50, 60), at(100, 99)]).toEqual([255, 255, 255, 255]);
});

it('글자의 획처럼 짧거나, 배경처럼 두꺼운 것은 남긴다', () => {
  const at = draw([10, 20, 50, 3, 0], [80, 30, 100, 40, 50]);
  expect([at(30, 21), at(120, 50), at(120, 30)]).toEqual([0, 50, 50]);
});
