export const ACTIVITY_BAR_STORAGE_KEY = 'pixuli.activity-bar.v1';

/** 底栏一排放得下的图标数；超出后末位改为「更多」。 */
export const MOBILE_ACTIVITY_BAR_MAX = 4;

export const ACTIVITY_BAR_CATALOG = [
  { id: 'library', kind: 'view' as const },
  { id: 'sync', kind: 'action' as const },
  { id: 'keyboard', kind: 'utility' as const },
  { id: 'workspaces', kind: 'utility' as const },
  { id: 'settings', kind: 'utility' as const },
];

export type ActivityBarItemId = (typeof ACTIVITY_BAR_CATALOG)[number]['id'];
export type ActivityBarItemKind = (typeof ACTIVITY_BAR_CATALOG)[number]['kind'];

export type ActivityBarEntry = {
  id: ActivityBarItemId;
  visible: boolean;
};

const CATALOG_IDS = new Set<string>(ACTIVITY_BAR_CATALOG.map(item => item.id));

/** 设置是重新配置活动栏的入口，不能从栏上拿掉。 */
const PINNED_VISIBLE_IDS = new Set<ActivityBarItemId>(['settings']);

export function isActivityBarPinned(id: ActivityBarItemId): boolean {
  return PINNED_VISIBLE_IDS.has(id);
}

export function activityBarItemKind(
  id: string,
): ActivityBarItemKind | undefined {
  return ACTIVITY_BAR_CATALOG.find(item => item.id === id)?.kind;
}

export function defaultActivityBarEntries(): ActivityBarEntry[] {
  return ACTIVITY_BAR_CATALOG.map(item => ({ id: item.id, visible: true }));
}

export function normalizeActivityBarEntries(raw: unknown): ActivityBarEntry[] {
  const seen = new Set<string>();
  const entries: ActivityBarEntry[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const id = (item as { id?: unknown }).id;
      if (typeof id !== 'string' || !CATALOG_IDS.has(id) || seen.has(id)) {
        continue;
      }
      seen.add(id);
      entries.push({
        id: id as ActivityBarItemId,
        visible: (item as { visible?: unknown }).visible !== false,
      });
    }
  }
  for (const item of ACTIVITY_BAR_CATALOG) {
    if (!seen.has(item.id)) {
      entries.push({ id: item.id, visible: true });
    }
  }
  return entries.map(entry =>
    PINNED_VISIBLE_IDS.has(entry.id) ? { ...entry, visible: true } : entry,
  );
}

export function reorderActivityBarEntry(
  entries: ActivityBarEntry[],
  id: ActivityBarItemId,
  beforeId: ActivityBarItemId,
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
  id: ActivityBarItemId,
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
  id: ActivityBarItemId,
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
): ActivityBarItemId | null {
  const match = entries.find(
    entry => entry.visible && activityBarItemKind(entry.id) === 'view',
  );
  return match?.id ?? null;
}

function safeStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
