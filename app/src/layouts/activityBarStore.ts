import { create } from 'zustand';
import { setAppActivityBar } from '@/features/settings/userShellSettings';
import {
  defaultActivityBarEntries,
  moveActivityBarEntry,
  normalizeActivityBarEntries,
  placeActivityBarEntry,
  reconcileActivityBarEntries,
  reorderActivityBarEntry,
  type ActivityBarEntry,
} from './activityBarPrefs';

interface ActivityBarState {
  entries: ActivityBarEntry[];
  /** 当前已注册的插件视图 id。卸掉后从 entries 去掉。 */
  pluginViewIds: string[];
  setEntries: (entries: unknown) => void;
  retainPluginViews: (ids: readonly string[]) => void;
  move: (id: string, direction: -1 | 1) => void;
  reorder: (id: string, beforeId: string) => void;
  place: (id: string, index: number) => void;
  setVisible: (id: string, visible: boolean) => void;
  /** 启动 hydrate：只改内存，不再次写盘 */
  hydrateEntries: (entries: unknown) => void;
}

function sameIds(left: readonly string[], right: readonly string[]): boolean {
  return (
    left.length === right.length &&
    left.every((id, index) => id === right[index])
  );
}

function sameEntries(
  left: readonly ActivityBarEntry[],
  right: readonly ActivityBarEntry[],
): boolean {
  return (
    left.length === right.length &&
    left.every(
      (entry, index) =>
        entry.id === right[index]?.id &&
        entry.visible === right[index]?.visible,
    )
  );
}

export const useActivityBarStore = create<ActivityBarState>((set, get) => {
  const commit = (entries: unknown, persist: boolean) => {
    const known = get().pluginViewIds;
    const next = reconcileActivityBarEntries(
      normalizeActivityBarEntries(entries),
      known,
      known,
    );
    if (sameEntries(get().entries, next)) return;
    if (persist) {
      setAppActivityBar(next);
    }
    set({ entries: next });
  };

  return {
    entries: defaultActivityBarEntries(),
    pluginViewIds: [],
    setEntries: entries => commit(entries, true),
    hydrateEntries: entries => commit(entries, false),
    retainPluginViews: ids => {
      const pluginViewIds = [
        ...new Set(ids.map(id => id.trim()).filter(Boolean)),
      ];
      const previousKnown = get().pluginViewIds;
      const next = reconcileActivityBarEntries(
        get().entries,
        pluginViewIds,
        previousKnown,
      );
      if (
        sameIds(previousKnown, pluginViewIds) &&
        sameEntries(get().entries, next)
      ) {
        return;
      }
      setAppActivityBar(next);
      set({ pluginViewIds, entries: next });
    },
    move: (id, direction) => {
      commit(moveActivityBarEntry(get().entries, id, direction), true);
    },
    reorder: (id, beforeId) => {
      commit(reorderActivityBarEntry(get().entries, id, beforeId), true);
    },
    place: (id, index) => {
      const next = placeActivityBarEntry(get().entries, id, index);
      if (next === get().entries) return;
      commit(next, true);
    },
    setVisible: (id, visible) => {
      commit(
        get().entries.map(entry =>
          entry.id === id ? { ...entry, visible } : entry,
        ),
        true,
      );
    },
  };
});
