import {
  createEmptyWorkspaceViewsState,
  parseWorkspaceViewsState,
  type WorkspaceViewsState,
} from '@/features/workspace/workspaceViews';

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

export function loadWorkspaceViewsState(): WorkspaceViewsState {
  try {
    const raw = localStorage.getItem(WORKSPACE_VIEWS_KEY);
    if (!raw) return createEmptyWorkspaceViewsState();
    const parsed = parseWorkspaceViewsState(JSON.parse(raw) as unknown);
    return parsed ?? createEmptyWorkspaceViewsState();
  } catch {
    return createEmptyWorkspaceViewsState();
  }
}

export function saveWorkspaceViewsState(state: WorkspaceViewsState): void {
  try {
    localStorage.setItem(WORKSPACE_VIEWS_KEY, JSON.stringify(state));
    emitViewsChanged();
  } catch {
    // ignore
  }
}
