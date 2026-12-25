import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { sourceConditions } from '../../scripts/conditions.ts';

/** 번들에 실제로 들어간 외부 패키지의 라이선스 전문을 모은다. */
function thirdPartyLicenses(): Plugin {
  return {
    name: 'third-party-licenses',
    generateBundle(_options, bundle) {
      const packages = new Map<string, string>();
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        for (const id of Object.keys(chunk.modules)) {
          const file = id.replace(/^\0/, '').split('?')[0].replaceAll('\\', '/');
          if (!file.includes('/node_modules/')) continue;
          let dir = dirname(file);
          while (!existsSync(join(dir, 'package.json')) || !JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).name) {
            dir = dirname(dir);
          }
          const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
          const name = `${pkg.name}@${pkg.version}`;
          if (packages.has(name)) continue;
          const licenseFile = readdirSync(dir).find((f) => /^licen[cs]e/i.test(f));
          const text = licenseFile ? readFileSync(join(dir, licenseFile), 'utf8').trim() : '(no license file in package)';
          packages.set(name, `${name}\nLicense: ${pkg.license}\n\n${text}`);
        }
      }
      const rule = `\n\n${'='.repeat(72)}\n\n`;
      const list = [...packages].sort(([a], [b]) => a.localeCompare(b)).map(([, text]) => text);
      this.emitFile({ type: 'asset', fileName: 'THIRD-PARTY-LICENSES.txt', source: list.join(rule) + '\n' });
    },
  };
}

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [thirdPartyLicenses()],
  resolve: { conditions: sourceConditions },
  build: {
    emptyOutDir: false,
    lib: { entry: 'src/script.ts', name: 'OfficeEditor', formats: ['iife'], fileName: () => 'office-editor.js' },
    chunkSizeWarningLimit: 700,
    rollupOptions: { output: { banner: '/*! my-editor | MIT | see THIRD-PARTY-LICENSES.txt */' } },
  },
});
