import {
  isManifestAvailableOnPlatform,
  isWorkspaceScopedPlugin,
  resolvePluginTier,
  type PluginStateRecord,
  type PluginTier,
  type RuntimePluginManifest,
} from '@pixuli/core/plugin-runtime';
import { getPlatform, isDesktop, isNativeMobile } from '@/platforms/platform';
import { installMobilePluginFromFiles } from '@/platforms/mobile/installMobilePluginFromFiles';
import { installMobilePluginFromPackage } from '@/platforms/mobile/installMobilePluginFromPackage';
import { uninstallMobilePlugin } from '@/platforms/mobile/uninstallMobilePlugin';
import { loadExternalPlugins } from './loadExternalPlugins';
import { pluginRuntime } from './runtime';
import {
  isThirdPartyEnabledInWorkspace,
  refreshWorkspacePlugins,
  setThirdPartyEnabledInWorkspace,
} from './workspacePlugins';

export type ManagedPluginRow = PluginStateRecord & {
  name: string;
  capabilities: RuntimePluginManifest['capabilities'];
  loaded: boolean;
  tier: PluginTier;
};

export type OfflineInstallResult = {
  ok: boolean;
  canceled?: boolean;
  pluginId?: string;
  error?: string;
};

export type OfflineUninstallResult = {
  ok: boolean;
  pluginId?: string;
  error?: string;
};

function hasDesktopOfflineInstallApi(): boolean {
  return (
    typeof window !== 'undefined' &&
    (typeof window.pluginsAPI?.installFromDirectory === 'function' ||
      typeof window.pluginsAPI?.installFromPackage === 'function')
  );
}

/** Web 仅管理 builtin；Desktop（pluginsAPI）/ Mobile 可离线安装 */
export function canInstallOfflinePlugins(): boolean {
  if (isNativeMobile()) return true;
  return isDesktop() && hasDesktopOfflineInstallApi();
}

/** 与离线安装同平台；Desktop 另需 uninstall IPC */
export function canUninstallOfflinePlugins(): boolean {
  if (isNativeMobile()) return true;
  return (
    isDesktop() &&
    typeof window !== 'undefined' &&
    typeof window.pluginsAPI?.uninstall === 'function'
  );
}
export function listManagedPlugins(): ManagedPluginRow[] {
  const loaded = new Set(pluginRuntime.getLoadedIds());
  return pluginRuntime.listStates().map(state => {
    const manifest = pluginRuntime.getManifest(state.id);
    const tier = resolvePluginTier(manifest ?? state);
    return {
      ...state,
      // core 恒启用；工作区作用域（第三方 / 官方可选）按当前库
      enabled:
        tier === 'core'
          ? true
          : manifest && isWorkspaceScopedPlugin(manifest)
            ? isThirdPartyEnabledInWorkspace(state.id)
            : state.enabled,
      name: manifest?.name ?? state.id,
      capabilities: manifest?.capabilities ?? [],
      loaded: loaded.has(state.id),
      tier,
    };
  });
}

const TIER_DISPLAY_ORDER: Record<PluginTier, number> = {
  core: 0,
  optional: 1,
  'third-party': 2,
};

/** 展示顺序：核心插件、官方可选插件、第三方插件。同一层级保留原有相对顺序。 */
export function sortManagedPluginsByTier(
  rows: ManagedPluginRow[],
): ManagedPluginRow[] {
  return rows
    .map((row, index) => ({ row, index }))
    .sort((left, right) => {
      const tier =
        TIER_DISPLAY_ORDER[left.row.tier] - TIER_DISPLAY_ORDER[right.row.tier];
      return tier !== 0 ? tier : left.index - right.index;
    })
    .map(item => item.row);
}

export function listManagedPluginsForPlatform(): ManagedPluginRow[] {
  const platform = getPlatform();
  const rows = listManagedPlugins().filter(row => {
    const manifest = pluginRuntime.getManifest(row.id);
    return isManifestAvailableOnPlatform(manifest ?? {}, platform);
  });
  // D2.9：Web 不管理 external；Desktop / Mobile 展示全部
  const visible =
    isDesktop() || isNativeMobile()
      ? rows
      : rows.filter(row => row.origin === 'builtin');
  return sortManagedPluginsByTier(visible);
}

export async function setPluginEnabled(
  id: string,
  enabled: boolean,
): Promise<void> {
  const manifest = pluginRuntime.getManifest(id);
  if (manifest && isWorkspaceScopedPlugin(manifest)) {
    await setThirdPartyEnabledInWorkspace(id, enabled);
    return;
  }
  await pluginRuntime.setEnabled(id, enabled);
}

/**
 * Desktop：系统目录选择器或插件包选择器；Mobile：文件夹 File 列表或单个插件包 File。
 * 安装后重新扫描 external 并注册；新装插件默认关闭（D2.14），由调用方询问是否启用。
 */
export async function installOfflinePlugin(options?: {
  source?: 'folder' | 'package';
  mobileFiles?: File[];
  packageFile?: File;
}): Promise<OfflineInstallResult> {
  if (!canInstallOfflinePlugins()) {
    return { ok: false, error: 'offline install is not available on Web' };
  }

  const source = options?.source ?? 'folder';
  let result: OfflineInstallResult;

  if (source === 'package') {
    if (isNativeMobile()) {
      result = await installMobilePluginFromPackage(options?.packageFile);
    } else if (isDesktop() && window.pluginsAPI?.installFromPackage) {
      result = await window.pluginsAPI.installFromPackage();
    } else {
      return {
        ok: false,
        error: 'plugin package install is not available on this platform',
      };
    }
  } else if (isNativeMobile()) {
    result = await installMobilePluginFromFiles(options?.mobileFiles ?? []);
  } else if (isDesktop() && window.pluginsAPI?.installFromDirectory) {
    result = await window.pluginsAPI.installFromDirectory();
  } else {
    return {
      ok: false,
      error: 'offline install is not available on this platform',
    };
  }

  if (!result.ok || !result.pluginId) {
    return result;
  }

  if (pluginRuntime.listStates().some(s => s.id === result.pluginId)) {
    // 已注册：文件已覆盖，启用态不变（代码热替换需重启）
    return result;
  }

  const loadResults = await loadExternalPlugins(pluginRuntime);
  const loaded = loadResults.find(item => item.id === result.pluginId);
  if (loaded && !loaded.ok) {
    return {
      ok: false,
      pluginId: result.pluginId,
      error: loaded.error ?? 'failed to load installed plugin',
    };
  }
  if (!pluginRuntime.listStates().some(s => s.id === result.pluginId)) {
    return {
      ok: false,
      pluginId: result.pluginId,
      error: 'plugin files installed but not discovered; check manifest.main',
    };
  }

  // 本工作区若已启用该 id（如曾缺失），装好即加载
  await refreshWorkspacePlugins();
  return result;
}

/**
 * 卸载第三方插件：先删本机目录，再 Runtime.unregisterExternal。
 * builtin 不可卸载。
 */
export async function uninstallOfflinePlugin(
  pluginId: string,
): Promise<OfflineUninstallResult> {
  if (!canUninstallOfflinePlugins()) {
    return { ok: false, error: 'offline uninstall is not available on Web' };
  }

  const state = pluginRuntime.listStates().find(item => item.id === pluginId);
  if (!state) {
    return { ok: false, pluginId, error: `Unknown plugin: ${pluginId}` };
  }
  if (state.origin !== 'external') {
    return {
      ok: false,
      pluginId,
      error: `Cannot uninstall builtin plugin: ${pluginId}`,
    };
  }

  let disk: OfflineUninstallResult;
  if (isNativeMobile()) {
    disk = await uninstallMobilePlugin(pluginId);
  } else if (isDesktop() && window.pluginsAPI?.uninstall) {
    disk = await window.pluginsAPI.uninstall(pluginId);
  } else {
    return {
      ok: false,
      pluginId,
      error: 'offline uninstall is not available on this platform',
    };
  }

  if (!disk.ok) {
    return disk;
  }

  try {
    await pluginRuntime.unregisterExternal(pluginId);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      pluginId,
      error: `files removed but runtime unregister failed: ${message}`,
    };
  }

  await refreshWorkspacePlugins();
  return { ok: true, pluginId };
}

export function isPluginEnabled(pluginId: string): boolean {
  return Boolean(
    listManagedPlugins().find(row => row.id === pluginId)?.enabled,
  );
}

const TIER_LABEL_KEYS: Record<PluginTier, string> = {
  core: 'settings.plugins.tierCore',
  optional: 'settings.plugins.tierOptional',
  'third-party': 'settings.plugins.tierThirdParty',
};

export function tierLabelKey(tier: PluginTier): string {
  return TIER_LABEL_KEYS[tier];
}
