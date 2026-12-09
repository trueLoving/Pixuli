import { unpackPluginPackage } from '@/plugins/pluginPackage';
import {
  looksLikePluginTextPath,
  writeMobilePluginBytes,
  writeMobilePluginText,
} from './mobilePluginFileIo';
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

/**
 * Mobile：从 .pixuli-plugin / .zip 安装到 Directory.Data/plugins/<id>/。
 * 大文件（如自带 Crepe 的 main.mjs）分块写入，避免 Android Binder 限制。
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
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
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

      if (looksLikePluginTextPath(relative)) {
        await writeMobilePluginText(
          target,
          new TextDecoder().decode(entry.data),
        );
      } else {
        await writeMobilePluginBytes(target, entry.data);
      }
    }

    createMobilePluginsFs();
    return { ok: true, pluginId: pack.manifest.id };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: message };
  }
}
