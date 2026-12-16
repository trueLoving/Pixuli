export const ACTIVITY_BAR_STORAGE_KEY = 'pixuli.activity-bar.v1';

/** 底栏一排放得下的图标数；超出后末位改为「更多」。 */
export const MOBILE_ACTIVITY_BAR_MAX = 4;

export const ACTIVITY_BAR_CATALOG = [
  { id: 'library', kind: 'view' as const },
  { id: 'sync', kind: 'view' as const },
  { id: 'workspaces', kind: 'utility' as const },
  { id: 'settings', kind: 'view' as const },
];

/** 已从活动栏迁走的内置项，读存储时丢弃以免残留。 */
const REMOVED_ACTIVITY_BAR_IDS = new Set(['keyboard']);

export type ActivityBarItemId = (typeof ACTIVITY_BAR_CATALOG)[number]['id'];
export type ActivityBarItemKind = (typeof ACTIVITY_BAR_CATALOG)[number]['kind'];

export type ActivityBarEntry = {
  id: string;
  visible: boolean;
};

const CATALOG_IDS = new Set<string>(ACTIVITY_BAR_CATALOG.map(item => item.id));

/** 设置是重新配置活动栏的入口，不能从栏上拿掉。 */
const PINNED_VISIBLE_IDS = new Set<string>(['settings']);

export function isBuiltinActivityBarId(id: string): id is ActivityBarItemId {
  return CATALOG_IDS.has(id);
}

export function isActivityBarPinned(id: string): boolean {
  return PINNED_VISIBLE_IDS.has(id);
}

export function activityBarItemKind(
  id: string,
  pluginViewIds: readonly string[] = [],
): ActivityBarItemKind | undefined {
  const builtin = ACTIVITY_BAR_CATALOG.find(item => item.id === id)?.kind;
  if (builtin) return builtin;
  if (pluginViewIds.includes(id)) return 'view';
  return undefined;
}

export function defaultActivityBarEntries(): ActivityBarEntry[] {
  return ACTIVITY_BAR_CATALOG.map(item => ({ id: item.id, visible: true }));
}

function entryId(item: unknown): string | null {
  if (!item || typeof item !== 'object') return null;
  const id = (item as { id?: unknown }).id;
  if (typeof id !== 'string') return null;
  const key = id.trim();
  return key ? key : null;
}

function pinActivityBarEntries(
  entries: ActivityBarEntry[],
): ActivityBarEntry[] {
  return entries.map(entry =>
    PINNED_VISIBLE_IDS.has(entry.id) ? { ...entry, visible: true } : entry,
  );
}

/** 保留已保存的未知 id（插件视图），并补齐内置项。 */
export function normalizeActivityBarEntries(raw: unknown): ActivityBarEntry[] {
  const seen = new Set<string>();
  const entries: ActivityBarEntry[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const id = entryId(item);
      if (!id || seen.has(id) || REMOVED_ACTIVITY_BAR_IDS.has(id)) continue;
      seen.add(id);
      entries.push({
        id,
        visible: (item as { visible?: unknown }).visible !== false,
      });
    }
  }
  for (const item of ACTIVITY_BAR_CATALOG) {
    if (!seen.has(item.id)) {
      entries.push({ id: item.id, visible: true });
    }
  }
  return pinActivityBarEntries(entries);
}

function collectPluginViewIds(ids: readonly string[]): Set<string> {
  const live = new Set<string>();
  for (const id of ids) {
    const key = id.trim();
    if (!key || CATALOG_IDS.has(key)) continue;
    live.add(key);
  }
  return live;
}

/**
 * 展示用：只留下内置项和当前已注册的插件视图。
 * 未注册的 id 从栏上消失；新注册的视图追加在末尾。
 */
export function resolveActivityBarEntries(
  entries: readonly ActivityBarEntry[],
  pluginViewIds: readonly string[],
): ActivityBarEntry[] {
  const live = collectPluginViewIds(pluginViewIds);
  const kept = normalizeActivityBarEntries(entries).filter(
    entry => CATALOG_IDS.has(entry.id) || live.has(entry.id),
  );
  const seen = new Set(kept.map(entry => entry.id));
  const next = kept.slice();
  for (const id of live) {
    if (seen.has(id)) continue;
    seen.add(id);
    next.push({ id, visible: true });
  }
  return pinActivityBarEntries(next);
}

/**
 * 持久化用：合并当前已注册插件视图，并保留「本会话尚未加载」的已保存插件位。
 * 避免启动时先 retain([]) 把笔记等外部视图顺序写丢，之后再追加到末尾。
 * 仅当某插件 id 曾在本会话注册过、现在又不在 live 里时才移除（卸载）。
 */
export function reconcileActivityBarEntries(
  entries: readonly ActivityBarEntry[],
  livePluginViewIds: readonly string[],
  previouslyKnownPluginViewIds: readonly string[] = [],
): ActivityBarEntry[] {
  const live = collectPluginViewIds(livePluginViewIds);
  const previouslyKnown = collectPluginViewIds(previouslyKnownPluginViewIds);
  const kept = normalizeActivityBarEntries(entries).filter(entry => {
    if (CATALOG_IDS.has(entry.id)) return true;
    if (live.has(entry.id)) return true;
    // 尚未在本会话出现过：当作「还没加载完」，保留存储位
    return !previouslyKnown.has(entry.id);
  });
  const seen = new Set(kept.map(entry => entry.id));
  const next = kept.slice();
  for (const id of live) {
    if (seen.has(id)) continue;
    seen.add(id);
    next.push({ id, visible: true });
  }
  return pinActivityBarEntries(next);
}

export function reorderActivityBarEntry(
  entries: ActivityBarEntry[],
  id: string,
  beforeId: string,
): ActivityBarEntry[] {
  if (id === beforeId) return entries;
  const from = entries.findIndex(entry => entry.id === id);
  if (from < 0 || !entries.some(entry => entry.id === beforeId)) return entries;
  const next = entries.slice();
  const [item] = next.splice(from, 1);
  if (!item) return entries;
  const insertAt = next.findIndex(entry => entry.id === beforeId);
  next.splice(insertAt, 0, item);
  return next;
}

export function placeActivityBarEntry(
  entries: ActivityBarEntry[],
  id: string,
  toIndex: number,
): ActivityBarEntry[] {
  const from = entries.findIndex(entry => entry.id === id);
  if (
    from < 0 ||
    toIndex < 0 ||
    toIndex >= entries.length ||
    from === toIndex
  ) {
    return entries;
  }
  const next = entries.slice();
  const [item] = next.splice(from, 1);
  if (!item) return entries;
  next.splice(toIndex, 0, item);
  return next;
}

export function moveActivityBarEntry(
  entries: ActivityBarEntry[],
  id: string,
  direction: -1 | 1,
): ActivityBarEntry[] {
  const index = entries.findIndex(entry => entry.id === id);
  const nextIndex = index + direction;
  if (index < 0 || nextIndex < 0 || nextIndex >= entries.length) return entries;
  const next = entries.slice();
  const [item] = next.splice(index, 1);
  if (!item) return entries;
  next.splice(nextIndex, 0, item);
  return next;
}

export function readActivityBarEntries(
  storage: Pick<Storage, 'getItem'> | null = safeStorage(),
): ActivityBarEntry[] {
  if (!storage) return defaultActivityBarEntries();
  try {
    const raw = storage.getItem(ACTIVITY_BAR_STORAGE_KEY);
    if (!raw) return defaultActivityBarEntries();
    return normalizeActivityBarEntries(JSON.parse(raw));
  } catch {
    return defaultActivityBarEntries();
  }
}

export function writeActivityBarEntries(
  entries: ActivityBarEntry[],
  storage: Pick<Storage, 'setItem'> | null = safeStorage(),
) {
  if (!storage) return;
  try {
    storage.setItem(ACTIVITY_BAR_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    /* private mode or blocked storage */
  }
}

export function firstVisibleActivityView(
  entries: ActivityBarEntry[],
  pluginViewIds: readonly string[] = [],
): string | null {
  const match = entries.find(
    entry =>
      entry.visible && activityBarItemKind(entry.id, pluginViewIds) === 'view',
  );
  return match?.id ?? null;
}

/**
 * 启动落点：按**已保存顺序**找第一个可见 view。
 * - 内置 view / 已注册插件 view → `{ kind: 'view', id }`
 * - 保存了插件位但尚未注册 → `{ kind: 'pending', id }`（应继续等待加载）
 * - 没有可选 view → `null`
 */
export function resolveStartupActivityTarget(
  storedEntries: readonly ActivityBarEntry[],
  pluginViewIds: readonly string[] = [],
): { kind: 'view'; id: string } | { kind: 'pending'; id: string } | null {
  const live = collectPluginViewIds(pluginViewIds);
  for (const entry of storedEntries) {
    if (!entry.visible) continue;
    if (isBuiltinActivityBarId(entry.id)) {
      if (activityBarItemKind(entry.id, pluginViewIds) === 'view') {
        return { kind: 'view', id: entry.id };
      }
      continue;
    }
    if (live.has(entry.id)) {
      return { kind: 'view', id: entry.id };
    }
    return { kind: 'pending', id: entry.id };
  }
  return null;
}

/**
 * 当前 view 是否仍可作为活动栏主界面：
 * 必须是已知 view，且在活动栏配置里可见。
 */
export function isActiveActivityViewAllowed(
  currentView: string,
  entries: readonly ActivityBarEntry[],
  pluginViewIds: readonly string[] = [],
): boolean {
  if (activityBarItemKind(currentView, pluginViewIds) !== 'view') {
    return false;
  }
  return entries.some(entry => entry.id === currentView && entry.visible);
}

/**
 * 需要切换主界面时返回目标 id；当前已合法则返回 null。
 * 启动落点 / 隐藏当前项 / 插件卸载后的兜底都走这里。
 */
export function resolveActiveActivityView(options: {
  currentView: string;
  entries: readonly ActivityBarEntry[];
  pluginViewIds?: readonly string[];
}): string | null {
  const pluginViewIds = options.pluginViewIds ?? [];
  if (
    isActiveActivityViewAllowed(
      options.currentView,
      options.entries,
      pluginViewIds,
    )
  ) {
    return null;
  }
  return firstVisibleActivityView(options.entries, pluginViewIds);
}

function safeStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
