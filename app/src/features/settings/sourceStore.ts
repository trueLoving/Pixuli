import {
  createStoredSourceEntry,
  mergeStoredSourceUpdate,
  type CreateStoredSourceInput,
  type StoredSourceEntry,
} from '@pixuli/core/sources';
import {
  getActiveWorkspaceSession,
  patchWorkspaceSession,
} from '@pixuli/core/workspace-session';
import {
  loadWorkspaceSessionsState,
  saveWorkspaceSessionsState,
} from '@/features/workspace/workspacePersist';
import {
  bindSourceToActiveSession,
  unbindSourceFromAllSessions,
} from '@/features/workspace/workspaceSessionBindings';
import {
  loadLegacySelectedSourceId,
  loadLegacySources,
  loadSourcesFile,
  persistSources,
} from '@/features/settings/sourcesPersistence';
import { create } from 'zustand';

export type SourceConfig = StoredSourceEntry;
export type AddSourceInput = CreateStoredSourceInput;
export type UpdateSourceInput = Partial<{
  label: string;
  pluginId: string;
  config: StoredSourceEntry['config'];
}>;

type SourceState = {
  sources: SourceConfig[];
  selectedSourceId: string | null;
  addSource: (input: AddSourceInput) => SourceConfig;
  updateSource: (id: string, input: UpdateSourceInput) => void;
  removeSource: (id: string) => void;
  getSourceById: (id: string) => SourceConfig | undefined;
  setSelectedSourceId: (id: string | null) => void;
  /** 仅恢复运行时选中，不回写会话记忆 */
  hydrateSelectedSourceId: (id: string | null) => void;
  replaceSources: (
    sources: SourceConfig[],
    selectedSourceId: string | null,
  ) => void;
};

function persistCurrent(): void {
  const { sources, selectedSourceId } = useSourceStore.getState();
  persistSources(sources, selectedSourceId);
}

export const useSourceStore = create<SourceState>((set, get) => {
  // 文件异步读取完成前，先用旧 localStorage 作为初始值
  const initial = loadLegacySources();
  const initialSelectedId = loadLegacySelectedSourceId();

  return {
    sources: initial,
    selectedSourceId: initialSelectedId,
    addSource: input => {
      const source = createStoredSourceEntry(input);
      const next = [...get().sources, source];
      set({ sources: next });
      persistCurrent();
      bindSourceToActiveSession(source.id);
      return source;
    },
    updateSource: (id, input) => {
      const next = get().sources.map(s =>
        s.id === id ? mergeStoredSourceUpdate(s, input) : s,
      );
      set({ sources: next });
      persistCurrent();
    },
    removeSource: id => {
      const next = get().sources.filter(s => s.id !== id);
      set({ sources: next });
      persistCurrent();
      unbindSourceFromAllSessions(id);
    },
    getSourceById: id => get().sources.find(s => s.id === id),
    setSelectedSourceId: id => {
      set({ selectedSourceId: id });
      persistCurrent();
      const state = loadWorkspaceSessionsState();
      const active = getActiveWorkspaceSession(state);
      if (!active) return;
      saveWorkspaceSessionsState(
        patchWorkspaceSession(state, active.id, {
          selectedSourceId: id,
        }),
      );
    },
    hydrateSelectedSourceId: id => {
      set({ selectedSourceId: id });
      persistCurrent();
    },
    replaceSources: (sources, selectedSourceId) => {
      const selected =
        selectedSourceId &&
        sources.some(source => source.id === selectedSourceId)
          ? selectedSourceId
          : (sources[0]?.id ?? null);
      set({ sources, selectedSourceId: selected });
      persistCurrent();
    },
  };
});

/** 启动时从 sources.json 载入连接簿；文件缺失时迁移旧 localStorage */
export async function hydrateSourceStore(): Promise<void> {
  const file = await loadSourcesFile();
  useSourceStore.setState({
    sources: file.items,
    selectedSourceId: file.selectedSourceId,
  });
}
