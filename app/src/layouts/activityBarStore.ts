import { create } from 'zustand';
import {
  moveActivityBarEntry,
  normalizeActivityBarEntries,
  placeActivityBarEntry,
  reorderActivityBarEntry,
  readActivityBarEntries,
  writeActivityBarEntries,
  type ActivityBarEntry,
  type ActivityBarItemId,
} from './activityBarPrefs';

interface ActivityBarState {
  entries: ActivityBarEntry[];
  setEntries: (entries: unknown) => void;
  move: (id: ActivityBarItemId, direction: -1 | 1) => void;
  reorder: (id: ActivityBarItemId, beforeId: ActivityBarItemId) => void;
  place: (id: ActivityBarItemId, index: number) => void;
  setVisible: (id: ActivityBarItemId, visible: boolean) => void;
}

function commit(
  entries: unknown,
  set: (partial: Pick<ActivityBarState, 'entries'>) => void,
) {
  const next = normalizeActivityBarEntries(entries);
  writeActivityBarEntries(next);
  set({ entries: next });
}

export const useActivityBarStore = create<ActivityBarState>((set, get) => ({
  entries: readActivityBarEntries(),
  setEntries: entries => commit(entries, set),
  move: (id, direction) => {
    commit(moveActivityBarEntry(get().entries, id, direction), set);
  },
  reorder: (id, beforeId) => {
    commit(reorderActivityBarEntry(get().entries, id, beforeId), set);
  },
  place: (id, index) => {
    const next = placeActivityBarEntry(get().entries, id, index);
    if (next === get().entries) return;
    commit(next, set);
  },
  setVisible: (id, visible) => {
    commit(
      get().entries.map(entry =>
        entry.id === id ? { ...entry, visible } : entry,
      ),
      set,
    );
  },
}));
