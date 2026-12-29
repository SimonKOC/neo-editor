import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { ocrFiles } from '../files.mjs';
import { cleanText, isUsable, pickText } from '../src/text';

it('줄 끝의 공백과 거듭된 빈 줄을 정리한다', () => {
  expect(cleanText('\n가나 \r\n다\n\n \n\n라\f')).toBe('가나\n다\n\n라');
});

it('글이 거의 없거나 글자가 깨진 PDF 쪽은 그림으로 읽는다', () => {
  expect(isUsable('회의록 2026년 12월 29일 오후 두 시 본사 회의실')).toBe(true);
  expect(isUsable('- 3 -')).toBe(false);
  expect(isUsable('\uE001\uE002\uE003 가나다라마바사아자차카타파하 가나다라마바사')).toBe(false);
});

it('스캔한 쪽에 찍힌 짧은 글보다 그림에서 많이 읽었으면 그것을 쓴다', () => {
  const stamp = '문서번호 2026-1234 출력자 홍길동 출력일시 2026-12-29 14:03';
  expect(pickText(stamp, `${stamp}\n${'계약 내용입니다. '.repeat(10)}`)).toContain('계약 내용');
  expect(pickText(stamp, '문서번호 2026-l234')).toBe(stamp);
  expect(pickText('- 3 -', '')).toBe('- 3 -');
});

it('브라우저가 내려받을 파일이 모두 있다', () => {
  const files = ocrFiles();
  expect(Object.keys(files)).toEqual(expect.arrayContaining(['worker.min.js', 'kor.traineddata.gz', 'eng.traineddata.gz', 'pdf.worker.min.mjs', 'tesseract-core-simd-lstm.wasm.js']));
  expect(Object.entries(files).filter(([, path]) => !existsSync(path))).toEqual([]);
});
