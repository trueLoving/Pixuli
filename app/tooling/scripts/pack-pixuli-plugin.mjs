#!/usr/bin/env node
/**
 * 将插件目录打成 .pixuli-plugin（zip）。
 *
 * 用法：
 *   node app/tooling/scripts/pack-pixuli-plugin.mjs <pluginDir> [outPath]
 *
 * 例：
 *   pnpm pack:plugin packages/plugin-ext-notes/plugin
 *   pnpm -F @pixuli/ext-notes pack:plugin
 */
import { zipSync } from 'fflate';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');

function walkFiles(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(abs, base, out);
      continue;
    }
    if (!entry.isFile()) continue;
    const relative = path.relative(base, abs).split(path.sep).join('/');
    out.push({ relative, abs });
  }
  return out;
}

function readManifest(pluginDir) {
  const manifestPath = path.join(pluginDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`manifest.json not found in ${pluginDir}`);
  }
  const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (!raw || typeof raw !== 'object') {
    throw new Error('manifest must be an object');
  }
  const { id, version, main, capabilities } = raw;
  if (typeof id !== 'string' || !id.trim()) {
    throw new Error('manifest.id must be a non-empty string');
  }
  if (typeof version !== 'string' || !version.trim()) {
    throw new Error('manifest.version must be a non-empty string');
  }
  if (typeof main !== 'string' || !main.trim()) {
    throw new Error('manifest.main must be a non-empty string');
  }
  if (!Array.isArray(capabilities) || capabilities.length === 0) {
    throw new Error('manifest.capabilities must be a non-empty array');
  }
  return {
    id: id.trim(),
    version: version.trim(),
    main: main.trim(),
  };
}

function main() {
  const pluginDirArg = process.argv[2];
  if (!pluginDirArg) {
    console.error('Usage: pnpm pack:plugin <pluginDir> [outPath]');
    process.exit(1);
  }

  try {
    const pluginDir = path.resolve(process.cwd(), pluginDirArg);
    const manifest = readManifest(pluginDir);
    const mainAbs = path.join(pluginDir, manifest.main);
    if (!fs.existsSync(mainAbs) || !fs.statSync(mainAbs).isFile()) {
      throw new Error(`main entry not found: ${manifest.main}`);
    }

    const files = walkFiles(pluginDir);
    const archive = {};
    for (const file of files) {
      archive[file.relative] = new Uint8Array(fs.readFileSync(file.abs));
    }

    const bytes = zipSync(archive, { level: 6 });
    const safeId = manifest.id.replace(/[^a-zA-Z0-9._-]+/g, '-');
    const safeVersion = manifest.version.replace(/[^a-zA-Z0-9._-]+/g, '-');
    const defaultName = `${safeId}-${safeVersion}.pixuli-plugin`;
    const outPath = path.resolve(
      process.cwd(),
      process.argv[3] ?? path.join(pluginDir, '..', 'dist', defaultName),
    );
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, bytes);
    const rel = path.relative(repoRoot, outPath);
    console.log(`Packed ${files.length} files → ${rel || outPath}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    process.exit(1);
  }
}

main();
