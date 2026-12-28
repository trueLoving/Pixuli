#!/usr/bin/env node
/**
 * 将阅读插件打成外部安装用的单文件 ESM（内含 pdfjs，React 走宿主 PixuliReact）。
 */
import * as esbuild from 'esbuild';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outfile = path.join(root, 'plugin/main.mjs');
const require = createRequire(import.meta.url);

const cssInlinePlugin = {
  name: 'css-inline',
  setup(build) {
    build.onLoad({ filter: /\.css$/ }, async args => {
      const css = await fs.promises.readFile(args.path, 'utf8');
      const name = JSON.stringify(path.basename(args.path));
      return {
        contents: `
const css = ${JSON.stringify(css)};
const name = ${name};
const bag = (globalThis.__pixuliExtReaderCssBag =
  globalThis.__pixuliExtReaderCssBag || Object.create(null));
bag[name] = css;
if (typeof document !== 'undefined' && !document.querySelector('style[data-ext-reader-css="' + name + '"]')) {
  const style = document.createElement('style');
  style.setAttribute('data-ext-reader-css', name);
  style.textContent = css;
  document.head.appendChild(style);
}
`,
        loader: 'js',
      };
    });
  },
};

const pdfWorkerSourcePlugin = {
  name: 'pdf-worker-source',
  setup(build) {
    build.onLoad({ filter: /pdfWorkerSource\.ts$/ }, async () => {
      const workerPath = require.resolve('pdfjs-dist/build/pdf.worker.min.mjs');
      const source = await fs.promises.readFile(workerPath, 'utf8');
      return {
        contents: `export default ${JSON.stringify(source)};`,
        loader: 'js',
      };
    });
  },
};

await esbuild.build({
  absWorkingDir: root,
  entryPoints: [path.join(root, 'src/runtimePlugin.ts')],
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['es2022'],
  jsx: 'automatic',
  sourcemap: false,
  logLevel: 'info',
  ignoreAnnotations: true,
  plugins: [cssInlinePlugin, pdfWorkerSourcePlugin],
  alias: {
    react: path.join(root, 'src/shims/react.ts'),
    'react/jsx-runtime': path.join(root, 'src/shims/jsx-runtime.ts'),
    'react/jsx-dev-runtime': path.join(root, 'src/shims/jsx-runtime.ts'),
  },
  banner: {
    js: '/* @pixuli/ext-reader — bundled external plugin; React = globalThis.PixuliReact */',
  },
});

const size = fs.statSync(outfile).size;
console.log(`Built plugin/main.mjs (${(size / 1024).toFixed(1)} KiB)`);
