import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
const manual = read('doc/06-manual.md');
const ui = read('packages/ui/src/index.ts');
const names = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((match) => match[1]);
const block = (text: string, start: string) => {
  const from = text.indexOf(start);
  expect(from, start).toBeGreaterThan(-1);
  return text.slice(from, text.indexOf('\n}', from));
};
/** 옵션과 메서드 설명 부분에 `이름` 또는 `이름(`으로 적혀 있어야 한다. */
const section = (title: string) => manual.split(`\n## ${title}\n`)[1]?.split('\n## ')[0] ?? '';
const missing = (text: string, all: string[]) => all.filter((name) => !new RegExp(`\`${name}[\`(]`).test(text));

it('매뉴얼에 모든 옵션이 있다', () => {
  const hidden = ['onError', 'transformPaste', 'captionPlaceholder']; // UI가 직접 쓰는 옵션
  const options = [
    ...names(block(ui, 'export interface NeoEditorOptions'), /^  (\w+)\?:/gm),
    ...names(block(read('packages/core/src/index.ts'), 'export interface EditorCoreOptions'), /^  (\w+)\?:/gm),
  ].filter((name) => !hidden.includes(name));
  expect(options.length).toBeGreaterThan(20);
  expect(missing(section('옵션'), options)).toEqual([]);
  const attributes = [...new Set(names(ui, /dataset\.(\w+)/g))].map((name) => `data-${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`);
  expect(missing(section('옵션'), attributes.filter((name) => name !== 'data-view' && name !== 'data-oe-print'))).toEqual([]);
});

it('매뉴얼에 모든 공개 메서드가 있다', () => {
  const methods = names(block(ui, 'export class NeoEditor'), /^  (?:async )?(\w+)\(.*\{$/gm).filter((name) => name !== 'constructor');
  expect(methods).toContain('getHTML');
  expect(missing(section('메서드'), methods)).toEqual([]);
});

it('매뉴얼에 모든 도구 이름이 있다', () => {
  const source = read('packages/ui/src/toolbar.ts');
  const from = source.indexOf('const DEFAULT_TOOLBAR');
  const tools = names(source.slice(from, source.indexOf('];', from)), /'(\w+)'/g);
  expect(tools.length).toBeGreaterThan(30);
  expect(missing(section('옵션'), tools)).toEqual([]);
});

it('매뉴얼 안의 링크가 실제 제목을 가리킨다', () => {
  const headings = names(manual, /^#+ (.+)$/gm).map((title) => title.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s/g, '-'));
  expect(names(manual, /\]\(#([^)]+)\)/g).filter((link) => !headings.includes(link))).toEqual([]);
});
