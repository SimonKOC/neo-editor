import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { MESSAGES } from '../src/i18n';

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
  const hidden = ['onError', 'transformPaste', 'convertPastedText', 'captionPlaceholder', 'tocPlaceholder']; // UI가 직접 쓰는 옵션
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

it('매뉴얼에 탭의 모든 옵션과 메서드가 있다', () => {
  const tabs = read('packages/ui/src/tabs.ts');
  const all = [
    ...names(block(tabs, 'export interface EditorTabsOptions'), /^  (\w+)\?:/gm),
    ...names(block(tabs, 'export class EditorTabs'), /^  (?:async )?(\w+)\(.*\{$/gm).filter((name) => !['constructor', 'markLoaded'].includes(name)),
  ];
  expect(all).toEqual(expect.arrayContaining(['key', 'open', 'markSaved']));
  expect(missing(section('탭 만들기'), all)).toEqual([]);
});

it('매뉴얼에 모든 도구 이름이 있다', () => {
  const source = read('packages/ui/src/toolbar.ts');
  const from = source.indexOf('const DEFAULT_TOOLBAR');
  const tools = names(source.slice(from, source.indexOf('];', from)), /'(\w+)'/g);
  expect(tools.length).toBeGreaterThan(30);
  expect(missing(section('옵션'), tools)).toEqual([]);
});

it.each(['doc/06-manual.md', 'doc/07-user-guide.md'])('문서 안의 링크가 실제 제목을 가리킨다: %s', (path) => {
  const text = read(path);
  const headings = names(text, /^#+ (.+)$/gm).map((title) => title.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s/g, '-'));
  expect(names(text, /\]\(#([^)]+)\)/g).filter((link) => !headings.includes(link))).toEqual([]);
});

it('사용 매뉴얼의 그림과 버튼 이름이 실제와 같다', () => {
  const guide = read('doc/07-user-guide.md');
  const images = names(guide, /images\/guide\/([\w-]+\.png)/g);
  expect([...new Set(images)].sort()).toEqual(readdirSync('doc/images/guide').sort());
  // `이름`으로 적은 버튼은 화면에 있는 이름이어야 한다.
  const other = ['HTML', '파일 열기', 'Word 저장', 'PDF로 저장', 'Esc', 'Enter', 'Shift+Enter', 'Backspace', '.docx', '.md', '## 제목', '**굵게**', '-', 'Alt+F10', 'Alt+Shift+화살표', 'Alt+Shift+좌우 화살표', 'Tab', 'Shift+Tab', 'Home', 'End', 'F2', 'Delete', '.html', 'F12', 'Alt'];
  // Windows 프로그램의 메뉴. '저장(&S)\tCtrl+S'에서 이름만 읽는다.
  const menus = names(read('apps/desktop/src-tauri/src/menu.rs'), /"([^"(]+)\(&/g);
  const shown = Object.values(MESSAGES.ko).flatMap((text) => [text.replace(/ \([^)]*\)$/, ''), ...text.split(',')]).concat(menus);
  const used = names(guide, /`([^`]+)`/g).filter((name) => !other.includes(name) && !name.startsWith('Ctrl+'));
  expect(used.filter((name) => !shown.includes(name))).toEqual([]);
});
