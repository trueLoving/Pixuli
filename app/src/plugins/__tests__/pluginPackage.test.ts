/** @vitest-environment node */
import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import {
  isPluginPackageFileName,
  resolvePluginPackageFromEntries,
  suggestedPluginPackageFileName,
  unpackPluginPackage,
} from '../pluginPackage';

function entries(map: Record<string, string>): Record<string, Uint8Array> {
  return Object.fromEntries(
    Object.entries(map).map(([path, text]) => [path, strToU8(text)]),
  );
}

const manifestJson = JSON.stringify({
  id: 'ext.notes',
  name: '笔记',
  version: '0.1.0',
  main: 'main.mjs',
  capabilities: ['feature'],
  platforms: ['desktop', 'mobile'],
});

describe('pluginPackage', () => {
  it('resolves a flat package', () => {
    const pack = resolvePluginPackageFromEntries(
      entries({
        'manifest.json': manifestJson,
        'main.mjs': 'export function createRuntimePlugin() { return {}; }',
      }),
    );
    expect(pack.manifest.id).toBe('ext.notes');
    expect(pack.files.map(file => file.relativePath).sort()).toEqual([
      'main.mjs',
      'manifest.json',
    ]);
  });

  it('strips a single top-level folder', () => {
    const pack = resolvePluginPackageFromEntries(
      entries({
        'plugin/manifest.json': manifestJson,
        'plugin/main.mjs': 'export const x = 1;',
      }),
    );
    expect(pack.files.map(file => file.relativePath).sort()).toEqual([
      'main.mjs',
      'manifest.json',
    ]);
  });

  it('rejects missing main and skips unsafe paths', () => {
    expect(() =>
      resolvePluginPackageFromEntries(
        entries({ 'manifest.json': manifestJson }),
      ),
    ).toThrow(/main entry/);
    const pack = resolvePluginPackageFromEntries(
      entries({
        'manifest.json': manifestJson,
        '../evil.mjs': 'x',
        'main.mjs': 'export const ok = 1;',
      }),
    );
    expect(pack.files.map(file => file.relativePath).sort()).toEqual([
      'main.mjs',
      'manifest.json',
    ]);
  });

  it('unpacks a zip archive', () => {
    const bytes = zipSync({
      'manifest.json': strToU8(manifestJson),
      'main.mjs': strToU8('export function createRuntimePlugin() {}'),
    });
    const pack = unpackPluginPackage(bytes);
    expect(pack.manifest.id).toBe('ext.notes');
    expect(suggestedPluginPackageFileName(pack.manifest)).toBe(
      'ext.notes-0.1.0.pixuli-plugin',
    );
    expect(isPluginPackageFileName('ext.notes-0.1.0.pixuli-plugin')).toBe(true);
    expect(isPluginPackageFileName('notes.zip')).toBe(true);
    expect(isPluginPackageFileName('notes.txt')).toBe(false);
  });
});
