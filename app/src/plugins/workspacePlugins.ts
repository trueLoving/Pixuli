import {
  readWorkspacePlugins,
  writeWorkspacePlugins,
  type WorkspaceAdapter,
} from '@pixuli/core/vault';
import { isWorkspaceScopedPlugin } from '@pixuli/core/plugin-runtime';
import { getWorkspaceVault } from '@/features/workspace/workspaceRuntime';
import { pauseLayeredSettings } from '@/features/settings/layeredSettings';
import { readLegacyEnabledExternalPlugins } from './legacyExternalPlugins';
import { externalPluginsRegistered, pluginRuntime } from './runtime';

/**
 * 工作区作用域插件启停（D2.14+）：
 * - 第三方 external
 * - 官方可选（Feature 如 LAN Share、Storage 如 Gitee）
 * 启用列表在各库 `.pixuli/plugins.json`（彼此独立）；挂载 / 切换时加载差集、卸载多余。
 *
 * 换库时 vault adapter 会先于 store.rootPath 切换；必须钉住「当前插件 key 对应的
 * adapter」，并在 reset vault 前 pause，避免把 A 的启停写进 B 的 plugins.json。
 */

let activeKey: string | null = null;
/** 与 activeKey 同时钉扎；勿在换库窗口读 getWorkspaceVault().adapter */
let pinnedAdapter: WorkspaceAdapter | null = null;
let enabled: Set<string> | null = null;
let queue: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

function activeAdapter(): WorkspaceAdapter | null {
  if (activeKey == null) return null;
  return pinnedAdapter;
}

function notify(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      /* ignore */
    }
  }
}

function workspaceScopedIds(): string[] {
  return pluginRuntime
    .listStates()
    .map(state => state.id)
    .filter(id => {
      const manifest = pluginRuntime.getManifest(id);
      return manifest != null && isWorkspaceScopedPlugin(manifest);
    });
}

async function readEnabledForActiveWorkspace(): Promise<Set<string> | null> {
  const adapter = activeAdapter();
  if (!adapter) return null;
  let ids = await readWorkspacePlugins(adapter);
  if (ids == null) {
    ids = readLegacyEnabledExternalPlugins();
    if (ids.length > 0) await writeWorkspacePlugins(adapter, ids);
  }
  return new Set(ids);
}

async function reconcile(): Promise<void> {
  const key = activeKey;
  let next: Set<string> | null = null;
  try {
    next = await readEnabledForActiveWorkspace();
  } catch (error) {
    console.warn('[plugins] read workspace plugins failed:', error);
  }
  if (key !== activeKey) return;
  enabled = next;

  await externalPluginsRegistered;
  if (key !== activeKey) return;

  const loaded = new Set(pluginRuntime.getLoadedIds());
  for (const id of workspaceScopedIds()) {
    const want = enabled?.has(id) ?? false;
    if (want && !loaded.has(id)) {
      const result = await pluginRuntime.load(id);
      if (!result.ok) {
        console.warn(`[plugins] load ${id} failed:`, result.error);
      }
    } else if (!want && loaded.has(id)) {
      await pluginRuntime.unload(id);
    }
  }
  notify();
}

function schedule(): Promise<void> {
  queue = queue.then(reconcile, reconcile);
  return queue;
}

/** 等待当前工作区作用域插件启停队列跑完（含正在进行的 reconcile） */
export function whenWorkspacePluginsIdle(): Promise<void> {
  return queue;
}

/** 活动工作区变化（`null` = 无工作区）；同一 key 重复调用不触发 */
export function setActiveWorkspaceForPlugins(key: string | null): void {
  if (key === activeKey) return;
  activeKey = key;
  pinnedAdapter = key == null ? null : getWorkspaceVault().adapter;
  void schedule();
}

/**
 * 换库 / 卸库前调用：卸掉工作区作用域插件并松开 adapter。
 * 必须在 `resetWorkspaceRuntime()` 之前，否则启停会落到错误根目录。
 * 同时卸下分层设置的工作区层（同样钉扎 adapter）。
 */
export async function pauseWorkspacePlugins(): Promise<void> {
  setActiveWorkspaceForPlugins(null);
  await Promise.all([whenWorkspacePluginsIdle(), pauseLayeredSettings()]);
}

/** 新插件注册后（如离线安装）重新对齐 */
export function refreshWorkspacePlugins(): Promise<void> {
  return schedule();
}

export function hasActiveWorkspaceForPlugins(): boolean {
  return activeKey != null && enabled != null;
}

export function isThirdPartyEnabledInWorkspace(pluginId: string): boolean {
  return enabled?.has(pluginId) ?? false;
}

/** 本工作区启用了、但本机未安装的第三方插件 */
export function listMissingWorkspacePlugins(): string[] {
  if (!enabled) return [];
  const registered = new Set(pluginRuntime.listStates().map(state => state.id));
  return [...enabled].filter(id => !registered.has(id)).sort();
}

export async function setThirdPartyEnabledInWorkspace(
  pluginId: string,
  on: boolean,
): Promise<void> {
  const adapter = activeAdapter();
  if (!adapter || !enabled) {
    throw new Error('No active workspace');
  }
  const next = new Set(enabled);
  if (on) next.add(pluginId);
  else next.delete(pluginId);
  await writeWorkspacePlugins(adapter, next);
  enabled = next;
  await schedule();
  if (on && !pluginRuntime.getLoadedIds().includes(pluginId)) {
    throw new Error(`Plugin failed to load: ${pluginId}`);
  }
}

export function subscribeWorkspacePlugins(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 测试用：重置协调器状态 */
export function resetWorkspacePluginsForTest(): void {
  activeKey = null;
  pinnedAdapter = null;
  enabled = null;
  queue = Promise.resolve();
  listeners.clear();
}
