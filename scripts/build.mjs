/** 패키지마다 dist에 ESM과 타입 선언을, ui에는 <script>용 단일 파일도 만든다. */
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const packages = readdirSync(join(root, 'packages')).filter((name) => existsSync(join(root, 'packages', name, 'package.json')));
const only = process.argv[2];

async function buildPackage(name) {
  const dir = join(root, 'packages', name);
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const external = Object.keys({ ...pkg.dependencies, ...pkg.peerDependencies });
  const entries = { index: join(dir, 'src/index.ts') };
  if (existsSync(join(dir, 'src/transport.ts'))) entries.transport = join(dir, 'src/transport.ts');
  await build({
    root: dir,
    configFile: false,
    logLevel: 'warn',
    build: {
      target: 'es2022',
      minify: false,
      lib: { entry: entries, formats: ['es'], fileName: (_format, entry) => `${entry}.js` },
      rollupOptions: { external: (id) => id.startsWith('node:') || external.some((dep) => id === dep || id.startsWith(`${dep}/`)) },
    },
  });
}

async function buildTypes() {
  const out = join(root, 'node_modules/.types');
  rmSync(out, { recursive: true, force: true });
  await run(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.types.json', '--outDir', out]);
  for (const name of packages) copyTypes(join(out, name, 'src'), join(root, 'packages', name, 'dist'));
}

/** Node 방식의 모듈 해석에서도 읽히도록 상대 경로에 .js를 붙인다. */
function copyTypes(from, to) {
  if (!existsSync(from)) return;
  for (const file of readdirSync(from).filter((f) => f.endsWith('.d.ts'))) {
    const text = readFileSync(join(from, file), 'utf8').replace(/((?:from|import)\s*\(?\s*['"])(\.\.?\/[\w./-]+?)(['"])/g, '$1$2.js$3');
    writeFileSync(join(to, file), text);
  }
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    spawn(command, args, { cwd: root, stdio: 'inherit' }).on('exit', (code) => (code ? reject(new Error(`exit ${code}`)) : resolve()));
  });
}

if (only !== 'script') await Promise.all(packages.map(buildPackage)).then(buildTypes);
// ESM 빌드가 dist를 비우므로 단일 파일은 그다음에 만든다.
await build({ root: join(root, 'packages/ui'), configFile: join(root, 'packages/ui/vite.config.ts'), logLevel: 'warn' });
copyFileSync(join(root, 'packages/ui/src/content.css'), join(root, 'packages/ui/dist/content.css'));
