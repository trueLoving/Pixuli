import { unpackPluginPackage } from '@/plugins/pluginPackage';
import {
  createMobilePluginsFs,
  ensureMobilePluginsRoot,
  MOBILE_PLUGINS_DIR,
} from './mobilePluginsFs';

export type MobilePluginPackageInstallResult = {
  ok: boolean;
  canceled?: boolean;
  pluginId?: string;
  error?: string;
};

function pluginDirName(id: string): string {
  return id.replace(/[^a-zA-Z0-9._-]+/g, '-');
}

function looksLikeTextPath(relativePath: string): boolean {
  return /\.(json|mjs|js|cjs|ts|tsx|css|md|txt|html|svg)$/i.test(relativePath);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Mobile：从 .pixuli-plugin / .zip 安装到 Directory.Data/plugins/<id>/。
 */
export async function installMobilePluginFromPackage(
  file: File | null | undefined,
): Promise<MobilePluginPackageInstallResult> {
  if (!file) {
    return { ok: false, canceled: true };
  }

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const pack = unpackPluginPackage(bytes);
    await ensureMobilePluginsRoot();
    const { Filesystem, Directory, Encoding } = await import(
      '@capacitor/filesystem'
    );
    const destRoot = `${MOBILE_PLUGINS_DIR}/${pluginDirName(pack.manifest.id)}`;

    try {
      await Filesystem.rmdir({
        path: destRoot,
        directory: Directory.Data,
        recursive: true,
      });
    } catch {
      // 目标不存在时忽略
    }

    await Filesystem.mkdir({
      path: destRoot,
      directory: Directory.Data,
      recursive: true,
    });

    for (const entry of pack.files) {
      const relative = entry.relativePath
        .replace(/^[/\\]+/, '')
        .replace(/\\/g, '/');
      const target = `${destRoot}/${relative}`;
      const parent = target.slice(0, target.lastIndexOf('/'));
      if (parent && parent !== destRoot) {
        try {
          await Filesystem.mkdir({
            path: parent,
            directory: Directory.Data,
            recursive: true,
          });
        } catch {
          // already exists
        }
      }

      if (looksLikeTextPath(relative)) {
        await Filesystem.writeFile({
          path: target,
          directory: Directory.Data,
          data: new TextDecoder().decode(entry.data),
          encoding: Encoding.UTF8,
        });
      } else {
        await Filesystem.writeFile({
          path: target,
          directory: Directory.Data,
          data: bytesToBase64(entry.data),
        });
      }
    }

    createMobilePluginsFs();
    return { ok: true, pluginId: pack.manifest.id };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: message };
  }
}
