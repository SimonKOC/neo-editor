/** 배포할 때와 똑같이 묶은 파일을 임시 프로젝트에 설치해, 타입 검사, 번들, 서버에서의 import를 확인한다. */
import { execFileSync, execSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'neo-editor-check-'));
const sh = (command, cwd = dir) => execSync(command, { cwd, stdio: 'pipe', encoding: 'utf8' });
const own = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).devDependencies;
try {
  const names = readdirSync(join(root, 'packages'));
  const tarballs = {};
  for (const name of names) {
    sh(`corepack pnpm pack --pack-destination "${dir}"`, join(root, 'packages', name));
    const file = readdirSync(dir).find((f) => f.startsWith(`neo-editor-${name}-`));
    tarballs[`@neo-editor/${name}`] = `file:./${file}`;
  }
  const versions = { react: '^19.3.1', 'react-dom': '^19.3.1', '@types/react': '^19.3.4', '@types/react-dom': '^19.0.0', vue: '^3.5.48', '@types/node': own['@types/node'], '@types/nodemailer': '^8.0.2' };
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'check', private: true, type: 'module', dependencies: { ...tarballs, ...versions, vite: own.vite, typescript: own.typescript }, overrides: tarballs }));
  sh('npm install --no-audit --no-fund');

  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src/main.tsx'), `
import { NeoEditor } from '@neo-editor/react';
import { NeoEditor as VueEditor } from '@neo-editor/vue';
import { NeoEditor as Plain, type ToolbarItem } from '@neo-editor/ui';
import '@neo-editor/ui/content.css';
const toolbar: ToolbarItem[] = ['bold', '|', 'table'];
export const a = <NeoEditor value="" toolbar={toolbar} onChange={(html) => html.length} ref={(e) => { e?.getHTML(); }} />;
export const b = VueEditor;
Plain.create('#app', { toolbar }).on('change', () => {});
// @ts-expect-error 잘못된 도구 이름은 타입 오류여야 한다
Plain.create('#app', { toolbar: ['bolt'] });
`);
  writeFileSync(join(dir, 'src/server.ts'), `
import { createMailServer } from '@neo-editor/mail-server';
export const mail = createMailServer({ transport: 'smtp://localhost', from: 'a@example.com', authorize: () => null });
`);
  writeFileSync(join(dir, 'index.html'), '<div id="app"></div><script type="module" src="/src/main.tsx"></script>');
  for (const mode of ['bundler', 'nodenext']) {
    const config = { compilerOptions: { target: 'ES2022', module: mode === 'bundler' ? 'ESNext' : 'NodeNext', moduleResolution: mode, jsx: 'react-jsx', strict: true, noEmit: true, skipLibCheck: false, types: ['node', 'vite/client'], lib: ['ES2022', 'DOM', 'DOM.Iterable'] }, include: ['src'] };
    if (mode === 'nodenext') config.compilerOptions.skipLibCheck = true;
    writeFileSync(join(dir, `tsconfig.${mode}.json`), JSON.stringify(config));
    sh(`npx tsc -p tsconfig.${mode}.json`);
    console.log(`타입 검사(${mode}) 통과`);
  }
  sh('npx vite build --logLevel error');
  console.log('번들 통과');
  // Next.js, Nuxt처럼 서버에서 먼저 읽어도 오류가 나지 않아야 한다.
  execFileSync(process.execPath, ['--input-type=module', '-e', names.map((n) => `await import('@neo-editor/${n}');`).join('')], { cwd: dir, stdio: 'pipe' });
  console.log('서버에서 import 통과');
  sh('npx neo-editor-ocr public/ocr');
  if (!existsSync(join(dir, 'public/ocr/worker.min.js'))) throw new Error('OCR 파일을 복사하지 못했습니다');
  console.log('OCR 파일 복사 통과');
} catch (error) {
  console.error(error.stdout || '', error.stderr || error.message);
  process.exitCode = 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
