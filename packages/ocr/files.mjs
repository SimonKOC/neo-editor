#!/usr/bin/env node
/**
 * 브라우저가 글자를 읽을 때 내려받는 파일(엔진, 한국어와 영어 데이터, PDF 글꼴 표)을 한 폴더에 모은다.
 *   npx neo-editor-ocr public/ocr
 */
import { cpSync, existsSync, mkdirSync, readdirSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const folder = (name) => dirname(require.resolve(`${name}/package.json`));

/** 폴더에 놓일 이름과 원래 파일의 경로 */
export function ocrFiles() {
  const [tesseract, core, pdf] = ['tesseract.js', 'tesseract.js-core', 'pdfjs-dist'].map(folder);
  const files = {
    'worker.min.js': join(tesseract, 'dist/worker.min.js'),
    'worker.min.js.LICENSE.txt': join(tesseract, 'dist/worker.min.js.LICENSE.txt'),
    'tesseract-LICENSE.txt': join(core, 'LICENSE'),
    'pdf.worker.min.mjs': join(pdf, 'legacy/build/pdf.worker.min.mjs'),
    'pdf-LICENSE.txt': join(pdf, 'LICENSE'),
  };
  for (const kind of ['', '-simd', '-relaxedsimd']) files[`tesseract-core${kind}-lstm.wasm.js`] = join(core, `tesseract-core${kind}-lstm.wasm.js`);
  for (const language of ['kor', 'eng']) files[`${language}.traineddata.gz`] = join(folder(`@tesseract.js-data/${language}`), '4.0.0_best_int', `${language}.traineddata.gz`);
  for (const dir of ['cmaps', 'standard_fonts', 'wasm']) for (const name of readdirSync(join(pdf, dir))) files[`${dir}/${name}`] = join(pdf, dir, name);
  return files;
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const target = process.argv[2];
  if (!target) {
    console.error('사용법: neo-editor-ocr <복사할 폴더>');
    process.exit(1);
  }
  const files = Object.entries(ocrFiles());
  for (const [name, from] of files) {
    mkdirSync(dirname(join(target, name)), { recursive: true });
    cpSync(from, join(target, name));
  }
  console.log(`${files.length}개 파일을 ${resolve(target)}에 복사했습니다.`);
}
