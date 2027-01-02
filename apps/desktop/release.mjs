// 서명한 설치 파일과, 앱이 새 버전을 찾을 때 읽는 latest.json을 release/에 모은다.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const at = (path) => new URL(path, import.meta.url);
const read = (path) => readFileSync(path, 'utf8').trim();
const { version } = JSON.parse(read(at('package.json')));

/** GitHub에서는 로그를 열지 않아도 이유가 보이게 알린다. */
function stop(reason) {
  console.error(process.env.GITHUB_ACTIONS ? `::error::${reason}` : reason);
  process.exit(1);
}

// 붙여넣을 때 섞인 줄바꿈이 있으면 서명하지 못한다.
const env = { ...process.env, CI: 'true', TAURI_SIGNING_PRIVATE_KEY: (process.env.TAURI_SIGNING_PRIVATE_KEY ?? '').replace(/\s/g, ''), TAURI_SIGNING_PRIVATE_KEY_PASSWORD: '' };
const tauri = (args, options) => spawnSync(process.execPath, [fileURLToPath(at('node_modules/@tauri-apps/cli/tauri.js')), ...args], { cwd: fileURLToPath(at('.')), env, encoding: 'utf8', ...options });

/** 서명과 공개 키에 든 키 번호. 둘이 다르면 설치한 앱이 업데이트를 거부한다. */
const keyId = (text) => Buffer.from(Buffer.from(text, 'base64').toString().split('\n')[1] ?? '', 'base64').subarray(2, 10).toString('hex');

// 오래 걸리는 빌드보다 먼저 키를 확인한다.
if (!env.TAURI_SIGNING_PRIVATE_KEY) stop('TAURI_SIGNING_PRIVATE_KEY가 비어 있습니다.');
const folder = mkdtempSync(join(tmpdir(), 'neo-editor-'));
try {
  const sample = join(folder, 'sample');
  writeFileSync(sample, 'sample');
  if (tauri(['signer', 'sign', sample]).status !== 0) stop('TAURI_SIGNING_PRIVATE_KEY로 서명할 수 없습니다. neo-editor.key의 내용 전체가 맞는지 확인하세요 (.pub 파일이 아닙니다).');
  const { pubkey } = JSON.parse(read(at('src-tauri/tauri.conf.json'))).plugins.updater;
  if (keyId(read(`${sample}.sig`)) !== keyId(pubkey)) stop('TAURI_SIGNING_PRIVATE_KEY가 tauri.conf.json의 공개 키와 짝이 아닙니다.');
} finally {
  rmSync(folder, { recursive: true, force: true });
}
console.log('서명 키 확인');
if (process.argv.includes('--check-key')) process.exit(0);

if (tauri(['build', '--config', 'src-tauri/tauri.release.json'], { stdio: 'inherit' }).status !== 0) stop('서명 키는 맞지만 설치 파일을 만들지 못했습니다.');

const built = at(`src-tauri/target/release/bundle/nsis/Neo Editor_${version}_x64-setup.exe`);
const name = `NeoEditor_${version}_x64-setup.exe`; // GitHub은 파일 이름의 빈칸을 점으로 바꾼다
const signature = read(new URL(`${built.href}.sig`));
rmSync(at('release/'), { recursive: true, force: true });
mkdirSync(at('release/'));
copyFileSync(built, at(`release/${name}`));
const url = `https://github.com/SimonKOC/neo-editor/releases/download/desktop-v${version}/${name}`;
writeFileSync(at('release/latest.json'), `${JSON.stringify({ version, pub_date: new Date().toISOString(), platforms: { 'windows-x86_64': { signature, url } } }, null, 2)}\n`);
console.log(`release/${name}`);
