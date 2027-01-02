// 서명한 설치 파일과, 앱이 새 버전을 찾을 때 읽는 latest.json을 release/에 모은다.
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const at = (path) => new URL(path, import.meta.url);
const { version } = JSON.parse(readFileSync(at('package.json'), 'utf8'));
const built = at(`src-tauri/target/release/bundle/nsis/Neo Editor_${version}_x64-setup.exe`);
const name = `NeoEditor_${version}_x64-setup.exe`; // GitHub은 파일 이름의 빈칸을 점으로 바꾼다
const signature = readFileSync(new URL(`${built.href}.sig`), 'utf8').trim();

rmSync(at('release/'), { recursive: true, force: true });
mkdirSync(at('release/'));
copyFileSync(built, at(`release/${name}`));
const url = `https://github.com/SimonKOC/neo-editor/releases/download/desktop-v${version}/${name}`;
writeFileSync(at('release/latest.json'), `${JSON.stringify({ version, pub_date: new Date().toISOString(), platforms: { 'windows-x86_64': { signature, url } } }, null, 2)}\n`);
console.log(`release/${name}`);
