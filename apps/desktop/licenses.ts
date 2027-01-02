import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

/**
 * 앱에 들어가는 모든 오픈소스의 저작권 고지를 licenses.txt 하나로 모은다.
 * 여기에 없는 라이선스가 들어오면 빌드를 멈춘다. 소스 공개를 요구하는지(GPL 등) 확인한 뒤에만 더한다.
 */
const ALLOWED = new Set(['MIT', 'MIT-0', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'ISC', 'Zlib', 'Unlicense', 'CC0-1.0', 'Unicode-3.0', 'BSL-1.0', 'MPL-2.0']);
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const read = (path: string) => readFileSync(path, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
const own = (name: string) => read(here(`licenses/${name}.txt`));
const NOTICE = /^(licen[cs]e|unlicense|copying|notice|third[-_]?party)|\.licen[cs]e(\.txt)?$/i;

/** 패키지 안에 미리 합쳐져 있어 저절로 찾을 수 없는 것. 원문은 각 프로젝트의 공식 저장소에서 받았다. */
const EMBEDDED: [name: string, license: string, where: string, text: string][] = [
  ['Leptonica', 'BSD-2-Clause', 'tesseract.js-core', 'leptonica'],
  ['libjpeg (Independent JPEG Group)', 'IJG', 'tesseract.js-core', 'libjpeg'],
  ['libpng', 'libpng-2.0', 'tesseract.js-core', 'libpng'],
  ['LibTIFF', 'libtiff', 'tesseract.js-core', 'libtiff'],
  ['libwebp', 'BSD-3-Clause', 'tesseract.js-core', 'libwebp'],
  ['libwebp patent grant', 'PATENTS', 'tesseract.js-core', 'libwebp-patents'],
  ['GIFLIB', 'MIT', 'tesseract.js-core', 'giflib'],
  ['openlibm', 'MIT, BSD-2-Clause, ISC (LGPL covers only its tests, which are not included)', 'tesseract.js-core', 'openlibm'],
  ['zlib', 'Zlib', 'tesseract.js-core', 'zlib'],
  ['Tesseract language data (tessdata_best: kor, eng)', 'Apache-2.0', 'https://github.com/tesseract-ocr/tessdata_best', 'tessdata'],
  ['Microsoft Edge WebView2 SDK loader', 'BSD-3-Clause', 'https://www.nuget.org/packages/Microsoft.Web.WebView2', 'webview2'],
  ['NSIS (installer)', 'Zlib, bzip2, CPL-1.0 with exception', 'https://nsis.sourceforge.io', 'nsis'],
  ['nsis-tauri-utils (installer)', 'MIT OR Apache-2.0', 'https://github.com/tauri-apps/nsis-tauri-utils', 'nsis-tauri-utils'],
];
/** 패키지에 라이선스 파일이 빠진 것 */
const MISSING: Record<string, string> = { 'webview2-com': 'webview2-rs', 'webview2-com-sys': 'webview2-rs', 'webview2-com-macros': 'webview2-rs', selectors: 'mpl-2.0' };

interface Entry {
  name: string;
  license: string;
  source: string;
  texts: string[];
}

/** 'MIT OR Apache-2.0'이면 하나만, 'MIT AND BSD-3-Clause'면 모두 허용되어야 한다. */
function isAllowed(expression: string): boolean {
  const text = expression.replace(/\//g, ' OR ').replace(/\s+/g, ' ').trim();
  const split = (word: string) => {
    const parts: string[] = [];
    let depth = 0;
    let from = 0;
    for (let i = 0; i < text.length; i++) {
      if (text[i] === '(') depth++;
      else if (text[i] === ')') depth--;
      else if (!depth && text.startsWith(word, i)) {
        parts.push(text.slice(from, i));
        from = i + word.length;
      }
    }
    return [...parts, text.slice(from)];
  };
  const any = split(' OR ');
  if (any.length > 1) return any.some(isAllowed);
  const all = split(' AND ');
  if (all.length > 1) return all.every(isAllowed);
  return text.startsWith('(') && text.endsWith(')') ? isAllowed(text.slice(1, -1)) : ALLOWED.has(text.replace(/ WITH LLVM-exception$/, ''));
}

function noticesIn(folder: string): string[] {
  const files = readdirSync(folder, { withFileTypes: true });
  const found = files.filter((file) => file.isFile() && NOTICE.test(file.name)).map((file) => join(folder, file.name));
  const nested = files.filter((file) => file.isDirectory() && /^(dist|licen[cs]es|wasm|cmaps|standard_fonts)$/i.test(file.name)).flatMap((file) => readdirSync(join(folder, file.name), { withFileTypes: true }).filter((item) => item.isFile() && NOTICE.test(item.name) && !/\.(m?js|map|ts)$/.test(item.name)).map((item) => join(folder, file.name, item.name)));
  return [...found, ...nested].map(read);
}

/** 묶은 결과에 든 패키지와, 그 패키지가 안에 합쳐 넣었을 수 있는 의존성까지 */
function npmPackages(modules: Iterable<string>): Entry[] {
  const entries = new Map<string, Entry>();
  const add = (folder: string) => {
    const pkg = JSON.parse(read(join(folder, 'package.json')));
    const key = `${pkg.name}@${pkg.version}`;
    if (pkg.name.startsWith('@types/') || entries.has(key)) return;
    const license = typeof pkg.license === 'string' ? pkg.license : (pkg.license?.type ?? pkg.licenses?.map((item: { type: string }) => item.type).join(' OR ') ?? '');
    const repository = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url;
    entries.set(key, { name: key, license, source: repository?.includes('://') ? repository : `https://www.npmjs.com/package/${pkg.name}`, texts: noticesIn(folder) });
    const search = createRequire(join(folder, 'package.json')).resolve.paths('x')!;
    for (const name of Object.keys(pkg.dependencies ?? {})) {
      if (name === 'opencollective-postinstall') continue; // 설치할 때만 쓴다
      const at = search.map((path) => join(path, name)).find((path) => existsSync(join(path, 'package.json')));
      if (at) add(at);
    }
  };
  for (const id of modules) {
    const file = id.replace(/^\0/, '').split('?')[0];
    if (!/[\\/]node_modules[\\/]/.test(file)) continue;
    let folder = dirname(file);
    while (!existsSync(join(folder, 'package.json')) || !JSON.parse(read(join(folder, 'package.json'))).name) folder = dirname(folder);
    add(folder);
  }
  return [...entries.values()];
}

function rustPackages(): Entry[] {
  const cargo = process.env.CARGO ?? 'cargo';
  const output = execFileSync(cargo, ['metadata', '--format-version', '1', '--locked', '--filter-platform', 'x86_64-pc-windows-msvc'], { cwd: here('src-tauri'), maxBuffer: 1 << 28, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  const { packages, resolve } = JSON.parse(output);
  const byId = new Map<string, any>(packages.map((pkg: any) => [pkg.id, pkg]));
  const nodes = new Map<string, any>(resolve.nodes.map((node: any) => [node.id, node]));
  const seen = new Set<string>();
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    // 빌드할 때만 쓰는 것은 앱에 들어가지 않는다.
    for (const dep of nodes.get(id).deps) if (dep.dep_kinds.some((item: any) => item.kind === null)) visit(dep.pkg);
  };
  visit(resolve.root);
  seen.delete(resolve.root);
  const entries = [...seen].map((id): Entry => {
    const pkg = byId.get(id);
    const texts = noticesIn(dirname(pkg.manifest_path));
    if (!texts.length && MISSING[pkg.name]) texts.push(own(MISSING[pkg.name]));
    return { name: `${pkg.name} ${pkg.version} (Rust)`, license: pkg.license ?? '', source: pkg.repository ?? `https://crates.io/crates/${pkg.name}`, texts };
  });
  const sibling = entries.find(({ name }) => name.startsWith('alloc-no-stdlib '));
  for (const entry of entries) if (!entry.texts.length && entry.name.startsWith('alloc-stdlib ') && sibling) entry.texts = sibling.texts;
  const root = execFileSync(process.env.RUSTC ?? 'rustc', ['--print', 'sysroot'], { encoding: 'utf8', cwd: here('src-tauri') }).trim();
  const library = read(join(root, 'share/doc/rust/COPYRIGHT-library.html')).replace(/<(style|script)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x?\w+;/g, "'").replace(/&amp;/g, '&').replace(/\n\s*\n\s*\n+/g, '\n\n').trim();
  entries.push({ name: 'Rust standard library', license: 'MIT OR Apache-2.0', source: 'https://github.com/rust-lang/rust', texts: [library] });
  return entries;
}

export function collectLicenses(modules: Iterable<string>): string {
  const packages = [...npmPackages(modules), ...rustPackages()];
  const refused = packages.filter(({ license }) => !isAllowed(license));
  if (refused.length) throw new Error(`확인하지 않은 라이선스: ${refused.map(({ name, license }) => `${name} [${license || '없음'}]`).join(', ')}`);
  const entries = [...packages, ...EMBEDDED.map(([name, license, source, file]): Entry => ({ name, license, source, texts: [own(file)] }))];
  const silent = entries.filter(({ texts }) => !texts.length);
  if (silent.length) throw new Error(`라이선스 파일이 없는 패키지: ${silent.map(({ name }) => name).join(', ')}`);
  // 같은 글은 한 번만 적고 번호로 가리킨다.
  const texts = new Map<string, number>();
  const number = (text: string) => texts.get(text) ?? (texts.set(text, texts.size + 1), texts.size);
  const list = entries
    .sort((a, b) => a.name.localeCompare(b.name, 'en'))
    .map(({ name, license, source, texts: own }) => `${name}\n  License: ${license}\n  Source: ${source.replace(/^git\+/, '').replace(/^git:/, 'https:').replace(/\.git$/, '')}\n  Text: ${[...new Set(own)].map((text) => `#${number(text)}`).join(', ')}`);
  const rule = '='.repeat(72);
  return [
    `Neo Editor\n\n${read(here('../../LICENSE'))}`,
    'THIRD-PARTY SOFTWARE\n\nNeo Editor contains the open source software listed below. Each item names its license and the numbers of the license texts that follow the list.\n\nDOMPurify is used under the Apache License 2.0. Packages under the Mozilla Public License 2.0 are unmodified; their source code is available at the addresses shown.\nThis software is based in part on the work of the Independent JPEG Group.',
    list.join('\n\n'),
    ...[...texts].map(([text, index]) => `#${index}\n\n${text}`),
  ].join(`\n\n${rule}\n\n`) + '\n';
}

export const licensesPlugin: Plugin = {
  name: 'desktop-licenses',
  apply: 'build',
  generateBundle(_options, bundle) {
    const modules = new Set(Object.values(bundle).flatMap((chunk) => (chunk.type === 'chunk' ? Object.keys(chunk.modules) : [])));
    // 글자 읽기 파일은 묶지 않고 그대로 넣으므로 따로 더한다.
    const ocr = createRequire(here('../../packages/ocr/package.json'));
    const core = createRequire(ocr.resolve('tesseract.js/package.json'));
    modules.add(core.resolve('tesseract.js-core/package.json')).add(ocr.resolve('tesseract.js/package.json')).add(ocr.resolve('pdfjs-dist/package.json'));
    this.emitFile({ type: 'asset', fileName: 'licenses.txt', source: collectLicenses(modules) });
  },
};
