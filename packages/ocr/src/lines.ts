/**
 * 표의 테두리처럼 길고 곧은 선을 흰색으로 지운다. 선이 남아 있으면 엔진이 표를 그림으로 보고 글자를 거의 읽지 못한다.
 * 글자의 획은 선보다 짧거나 두꺼우므로 남는다. 기준이 짧으면 큰 글자의 ㅡ와 ㅣ가 지워진다. data는 RGBA이며 그 자리에서 바꾼다.
 */
export function eraseLines(data: Uint8ClampedArray, width: number, height: number): void {
  const minimum = Math.max(60, Math.min(300, Math.round(Math.max(width, height) / 12)));
  const light = (i: number) => data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11;
  const dark = new Uint8Array(width * height);
  // 옅은 회색 선도 찾도록 양옆이나 위아래로 조금 떨어진 곳보다 어두운지를 본다.
  const REACH = 8;
  const values = new Uint8Array(width * height);
  for (let i = 0; i < values.length; i++) values[i] = light(i);
  const mark = (count: number, length: number, at: (line: number, i: number) => number, step: number) => {
    for (let line = 0; line < count; line++) {
      let from = -1;
      for (let i = 0; i <= length; i++) {
        const pos = at(line, i);
        const isLine =
          i < length &&
          (line < REACH || values[pos] + 24 < values[pos - REACH * step]) &&
          (line >= count - REACH || values[pos] + 24 < values[pos + REACH * step]);
        if (isLine && from < 0) from = i;
        if (isLine || from < 0) continue;
        if (i - from >= minimum) for (let n = from; n < i; n++) dark[at(line, n)] = 1;
        from = -1;
      }
    }
  };
  mark(height, width, (y, x) => y * width + x, width);
  mark(width, height, (x, y) => y * width + x, 1);
  // 번진 가장자리까지 지운다.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!dark[y * width + x]) continue;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const [px, py] = [x + dx, y + dy];
          if (px < 0 || py < 0 || px >= width || py >= height) continue;
          data.fill(255, (py * width + px) * 4, (py * width + px) * 4 + 4);
        }
      }
    }
  }
}
