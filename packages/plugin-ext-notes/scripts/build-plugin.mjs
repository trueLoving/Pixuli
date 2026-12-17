#!/usr/bin/env node
/**
 * 将笔记插件打成外部安装用的单文件 ESM（内含 Crepe，React 走宿主 PixuliReact）。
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
      // 写入 global bag：模块只求值一次，工作区切换 unload 删 style 后需 ensureStyle 再注入
      return {
        contents: `
const css = ${JSON.stringify(css)};
const name = ${name};
const bag = (globalThis.__pixuliExtNotesCssBag =
  globalThis.__pixuliExtNotesCssBag || Object.create(null));
bag[name] = css;
if (typeof document !== 'undefined' && !document.querySelector('style[data-ext-notes-css="' + name + '"]')) {
  const style = document.createElement('style');
  style.setAttribute('data-ext-notes-css', name);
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
  // Crepe 的 package.json sideEffects:false 会丢掉 CSS import
  ignoreAnnotations: true,
  plugins: [cssInlinePlugin],
  alias: {
    react: path.join(root, 'src/shims/react.ts'),
    'react/jsx-runtime': path.join(root, 'src/shims/jsx-runtime.ts'),
    'react/jsx-dev-runtime': path.join(root, 'src/shims/jsx-runtime.ts'),
  },
  banner: {
    js: '/* @pixuli/ext-notes — bundled external plugin; React = globalThis.PixuliReact */',
  },
});

const size = fs.statSync(outfile).size;
console.log(`Built plugin/main.mjs (${(size / 1024).toFixed(1)} KiB)`);
