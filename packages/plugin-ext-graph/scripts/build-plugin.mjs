#!/usr/bin/env node
/**
 * 将图谱插件打成外部安装用的单文件 ESM（React 走宿主 PixuliReact）。
 */
import * as esbuild from 'esbuild';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outfile = path.join(root, 'plugin/main.mjs');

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
const bag = (globalThis.__pixuliExtGraphCssBag =
  globalThis.__pixuliExtGraphCssBag || Object.create(null));
bag[name] = css;
if (typeof document !== 'undefined' && !document.querySelector('style[data-ext-graph-css="' + name + '"]')) {
  const style = document.createElement('style');
  style.setAttribute('data-ext-graph-css', name);
  style.textContent = css;
  document.head.appendChild(style);
}
`,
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
  plugins: [cssInlinePlugin],
  alias: {
    react: path.join(root, 'src/shims/react.ts'),
    'react/jsx-runtime': path.join(root, 'src/shims/jsx-runtime.ts'),
    'react/jsx-dev-runtime': path.join(root, 'src/shims/jsx-runtime.ts'),
  },
  banner: {
    js: '/* @pixuli/ext-graph — bundled external plugin; React = globalThis.PixuliReact */',
  },
});

const size = fs.statSync(outfile).size;
console.log(`Built plugin/main.mjs (${(size / 1024).toFixed(1)} KiB)`);
