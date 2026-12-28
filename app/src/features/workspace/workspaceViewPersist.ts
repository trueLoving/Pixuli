import {
  createEmptyWorkspaceViewsState,
  parseWorkspaceViewsState,
  type WorkspaceViewsState,
} from '@/features/workspace/workspaceViews';
import {
  getCachedWorkspaceViews,
  isWorkspaceViewsFileLoaded,
  persistWorkspaceViewsFile,
  readWorkspaceViewsFile,
  setCachedWorkspaceViews,
  shouldWriteLegacyWorkspaceViews,
  writeMigratedWorkspaceViewsFile,
} from '@/features/workspace/workspaceViewsPersistence';

/** 旧的同库多视图；仅在新文件不存在时作为迁移来源 */
const WORKSPACE_VIEWS_KEY = 'pixuli.workspace-views.v1';

type ViewsListener = () => void;
const viewsListeners = new Set<ViewsListener>();

export function subscribeWorkspaceViews(listener: ViewsListener): () => void {
  viewsListeners.add(listener);
  return () => {
    viewsListeners.delete(listener);
  };
}

function emitViewsChanged(): void {
  for (const listener of [...viewsListeners]) {
    try {
      listener();
    } catch {
      // ignore
    }
  }
}

function loadLegacyWorkspaceViewsState(): WorkspaceViewsState {
  try {
    const raw = localStorage.getItem(WORKSPACE_VIEWS_KEY);
    if (!raw) return createEmptyWorkspaceViewsState();
    const parsed = parseWorkspaceViewsState(JSON.parse(raw) as unknown);
    return parsed ?? createEmptyWorkspaceViewsState();
  } catch {
    return createEmptyWorkspaceViewsState();
  }
}

/** 加载视图：文件载入后以内存为准；否则读旧 localStorage */
export function loadWorkspaceViewsState(): WorkspaceViewsState {
  if (isWorkspaceViewsFileLoaded()) {
    return getCachedWorkspaceViews() ?? createEmptyWorkspaceViewsState();
  }
  return loadLegacyWorkspaceViewsState();
}

/**
 * 启动时载入 workspace-views.json。
 * 文件不存在时，从 pixuli.workspace-views.v1 迁入。
 */
export async function hydrateWorkspaceViews(): Promise<void> {
  const result = await readWorkspaceViewsFile();
  if (result.state) {
    setCachedWorkspaceViews(result.state);
  } else {
    const migrated = loadLegacyWorkspaceViewsState();
    setCachedWorkspaceViews(migrated);
    if (result.missing) {
      await writeMigratedWorkspaceViewsFile(migrated);
    }
  }
  emitViewsChanged();
}

export function saveWorkspaceViewsState(state: WorkspaceViewsState): void {
  setCachedWorkspaceViews(state);
  persistWorkspaceViewsFile(state);
  if (shouldWriteLegacyWorkspaceViews()) {
    try {
      localStorage.setItem(WORKSPACE_VIEWS_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }
  emitViewsChanged();
}
