import {
  emptyUserSettings,
  getSetting as readMergedSetting,
  mergeSettingsLayers,
  patchSettingsFile,
  type SettingsFile,
} from '@pixuli/core/settings';
import {
  readWorkspaceSettings,
  writeWorkspaceSettings,
  type WorkspaceAdapter,
} from '@pixuli/core/vault';
import { getWorkspaceVault } from '@/features/workspace/workspaceRuntime';
import { getCachedUserSettingsFile } from '@/features/settings/userShellSettings';

/**
 * 分层设置加载器：默认尚未注入 schema，合并为 用户 < 工作区。
 * 换库时 vault adapter 会先于 store.rootPath 切换；必须钉住当前 key 对应的
 * adapter，并在 reset vault 前 pause，避免读到错误根目录的 settings.json。
 */

let activeKey: string | null = null;
let pinnedAdapter: WorkspaceAdapter | null = null;
let workspaceFile: SettingsFile = emptyUserSettings();
let merged: Record<string, unknown> = {};
let generation = 0;
let queue: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      /* ignore */
    }
  }
}

function recomputeMerged(): void {
  merged = mergeSettingsLayers({
    user: getCachedUserSettingsFile(),
    workspace: activeKey == null ? null : workspaceFile,
  });
  notify();
}

async function loadWorkspaceLayer(): Promise<void> {
  const key = activeKey;
  const adapter = pinnedAdapter;
  const gen = ++generation;
  let next = emptyUserSettings();
  if (key != null && adapter) {
    try {
      next = await readWorkspaceSettings(adapter);
    } catch (error) {
      console.warn('[settings] read workspace settings failed:', error);
    }
  }
  if (gen !== generation || key !== activeKey) return;
  workspaceFile = next;
  recomputeMerged();
}

function scheduleLoad(): Promise<void> {
  queue = queue.then(loadWorkspaceLayer, loadWorkspaceLayer);
  return queue;
}

/** 用户层缓存变化后重算合并（切库不走这里） */
export function recomputeLayeredSettings(): void {
  recomputeMerged();
}

/** 活动工作区变化（`null` = 无工作区）；同一 key 重复调用不触发 */
export function setActiveWorkspaceForLayeredSettings(key: string | null): void {
  if (key === activeKey) return;
  activeKey = key;
  pinnedAdapter = key == null ? null : getWorkspaceVault().adapter;
  if (key == null) {
    generation += 1;
    workspaceFile = emptyUserSettings();
    recomputeMerged();
  }
  void scheduleLoad();
}

/**
 * 换库 / 卸库前调用：丢掉工作区层并松开 adapter。
 * 必须在 `resetWorkspaceRuntime()` 之前。
 */
export async function pauseLayeredSettings(): Promise<void> {
  setActiveWorkspaceForLayeredSettings(null);
  await whenLayeredSettingsIdle();
}

export function whenLayeredSettingsIdle(): Promise<void> {
  return queue;
}

/** 工作区 settings.json 被其它写入路径改过之后，重读并重算合并 */
export function reloadLayeredWorkspaceSettings(): Promise<void> {
  return scheduleLoad();
}

export function getMergedSettings(): Record<string, unknown> {
  return merged;
}

export function getSetting(key: string): unknown {
  return readMergedSetting(merged, key);
}

export function getWorkspaceSettingsFile(): SettingsFile {
  return workspaceFile;
}

export function hasActiveWorkspaceForSettings(): boolean {
  return activeKey != null;
}

export function subscribeLayeredSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 写入工作区层允许的键并落盘；无活动工作区则抛错 */
export async function patchWorkspaceSettings(
  patch: Record<string, unknown>,
): Promise<void> {
  await whenLayeredSettingsIdle();
  const adapter = pinnedAdapter;
  const key = activeKey;
  if (!adapter || key == null) {
    throw new Error('No active workspace');
  }
  // 以盘面为准读改写，避免加载未完成时用空缓存覆盖已有键
  const current = await readWorkspaceSettings(adapter);
  if (key !== activeKey) return;
  const next = patchSettingsFile(current, patch, 'workspace');
  const written = await writeWorkspaceSettings(adapter, next);
  if (key !== activeKey) return;
  workspaceFile = written;
  recomputeMerged();
}

/** 测试用：重置加载器状态 */
export function resetLayeredSettingsForTest(): void {
  activeKey = null;
  pinnedAdapter = null;
  workspaceFile = emptyUserSettings();
  merged = {};
  generation = 0;
  queue = Promise.resolve();
  listeners.clear();
  recomputeMerged();
}
