import path from 'node:path';
import electron from 'vite-plugin-electron/simple';
import renderer from 'vite-plugin-electron-renderer';
import type { PixuliPackageJson } from '../versionInfo';

export interface ElectronPluginOptions {
  pkg: PixuliPackageJson;
  sourcemap: boolean | 'inline' | undefined;
  isBuild: boolean;
}

/**
 * Electron main/preload 的 external 列表。
 * `@pixuli/*` 的 exports 直指 `.ts`，必须打进 bundle，否则 Node 无法加载。
 */
function createElectronExternals(pkg: PixuliPackageJson) {
  const deps = Object.keys(
    'dependencies' in pkg ? (pkg.dependencies ?? {}) : {},
  );
  return (id: string) => {
    if (id === '@pixuli' || id.startsWith('@pixuli/')) return false;
    return deps.some(dep => id === dep || id.startsWith(`${dep}/`));
  };
}

export function createElectronPlugins({
  pkg,
  sourcemap,
  isBuild,
}: ElectronPluginOptions) {
  const external = createElectronExternals(pkg);
  return [
    electron({
      main: {
        entry: 'electron/main/index.ts',
        onstart(args) {
          if (process.env.VSCODE_DEBUG) {
            console.log('[startup] Electron App');
          } else {
            args.startup();
          }
        },
        vite: {
          build: {
            sourcemap,
            minify: isBuild,
            outDir: 'dist-electron/main',
            rollupOptions: {
              external,
            },
          },
        },
      },
      preload: {
        input: 'electron/preload/index.ts',
        vite: {
          resolve: {
            alias: {
              '@': path.join(process.cwd(), 'src'),
            },
          },
          build: {
            target: 'esnext',
            sourcemap: sourcemap ? 'inline' : undefined,
            minify: isBuild,
            outDir: 'dist-electron/preload',
            rollupOptions: {
              external,
              output: {
                format: 'es',
                entryFileNames: 'index.mjs',
                inlineDynamicImports: true,
              },
            },
          },
        },
      },
      renderer: {},
    }),
    renderer(),
  ];
}
