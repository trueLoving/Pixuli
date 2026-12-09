import { notifyWorkspaceSessionSwitched } from '@/features/library/workspaceAssetBridge';
import {
  loadWorkspaceViewsState,
  saveWorkspaceViewsState,
  subscribeWorkspaceViews,
} from '@/features/workspace/workspaceViewPersist';
import {
  addWorkspaceView,
  ensureWorkspaceViewsBucket,
  getActiveWorkspaceView,
  patchWorkspaceView,
  removeWorkspaceView,
  setActiveWorkspaceView,
  type WorkspaceViewTab,
  type WorkspaceViewsBucket,
} from '@/features/workspace/workspaceViews';
import { useUIStore } from '@/stores/uiStore';
import { create } from 'zustand';

type WorkspaceViewStoreState = {
  workspaceId: string | null;
  views: WorkspaceViewTab[];
  activeViewId: string | null;
  rootLabel: string;
  ensureForWorkspace: (
    workspaceId: string,
    options?: { selectedFolderPath?: string; rootLabel?: string },
  ) => void;
  clear: () => void;
  switchTo: (viewId: string) => void;
  openNew: () => void;
  closeView: (viewId: string) => void;
  /** 浏览路径变化时写回活动视图 */
  syncActiveFolderPath: (selectedFolderPath: string) => void;
};

function applyBucketToUi(
  bucket: WorkspaceViewsBucket,
  options?: { notify?: boolean },
): void {
  const active = getActiveWorkspaceView(bucket);
  useUIStore.getState().setSelectedFolderPath(active?.selectedFolderPath ?? '');
  if (options?.notify) {
    notifyWorkspaceSessionSwitched();
  }
}

function writeBucket(workspaceId: string, bucket: WorkspaceViewsBucket): void {
  const state = loadWorkspaceViewsState();
  saveWorkspaceViewsState({
    ...state,
    byWorkspaceId: {
      ...state.byWorkspaceId,
      [workspaceId]: bucket,
    },
  });
}

export const useWorkspaceViewStore = create<WorkspaceViewStoreState>(
  (set, get) => ({
    workspaceId: null,
    views: [],
    activeViewId: null,
    rootLabel: '/',

    ensureForWorkspace: (workspaceId, options) => {
      const rootLabel = options?.rootLabel?.trim() || get().rootLabel || '/';
      const ensured = ensureWorkspaceViewsBucket(
        loadWorkspaceViewsState(),
        workspaceId,
        {
          selectedFolderPath: options?.selectedFolderPath,
          rootLabel,
        },
      );
      saveWorkspaceViewsState(ensured.state);
      set({
        workspaceId,
        rootLabel,
        views: ensured.bucket.views,
        activeViewId: ensured.bucket.activeViewId,
      });
      applyBucketToUi(ensured.bucket, { notify: false });
    },

    clear: () => {
      set({
        workspaceId: null,
        views: [],
        activeViewId: null,
        rootLabel: '/',
      });
    },

    switchTo: viewId => {
      const workspaceId = get().workspaceId;
      if (!workspaceId) return;
      const current: WorkspaceViewsBucket = {
        activeViewId: get().activeViewId,
        views: get().views,
      };
      if (current.activeViewId === viewId) return;
      // 切换前先把当前 UI 路径写回活动视图
      const folderPath = useUIStore.getState().selectedFolderPath;
      const withFolder = current.activeViewId
        ? patchWorkspaceView(
            current,
            current.activeViewId,
            { selectedFolderPath: folderPath },
            get().rootLabel,
          )
        : current;
      const next = setActiveWorkspaceView(withFolder, viewId);
      writeBucket(workspaceId, next);
      set({
        views: next.views,
        activeViewId: next.activeViewId,
      });
      applyBucketToUi(next, { notify: true });
    },

    openNew: () => {
      const workspaceId = get().workspaceId;
      if (!workspaceId) return;
      const current: WorkspaceViewsBucket = {
        activeViewId: get().activeViewId,
        views: get().views,
      };
      // 新页签仍看同一工作区：默认从库根再开一个角度
      const next = addWorkspaceView(current, {
        selectedFolderPath: '',
        rootLabel: get().rootLabel,
      });
      writeBucket(workspaceId, next);
      set({
        views: next.views,
        activeViewId: next.activeViewId,
      });
      applyBucketToUi(next, { notify: true });
    },

    closeView: viewId => {
      const workspaceId = get().workspaceId;
      if (!workspaceId) return;
      const current: WorkspaceViewsBucket = {
        activeViewId: get().activeViewId,
        views: get().views,
      };
      const next = removeWorkspaceView(current, viewId);
      if (next === current) return;
      writeBucket(workspaceId, next);
      const activeChanged = next.activeViewId !== current.activeViewId;
      set({
        views: next.views,
        activeViewId: next.activeViewId,
      });
      if (activeChanged) {
        applyBucketToUi(next, { notify: true });
      }
    },

    syncActiveFolderPath: selectedFolderPath => {
      const workspaceId = get().workspaceId;
      const activeViewId = get().activeViewId;
      if (!workspaceId || !activeViewId) return;
      const active = get().views.find(view => view.id === activeViewId);
      if (!active || active.selectedFolderPath === selectedFolderPath) return;
      const next = patchWorkspaceView(
        { activeViewId, views: get().views },
        activeViewId,
        { selectedFolderPath },
        get().rootLabel,
      );
      writeBucket(workspaceId, next);
      set({ views: next.views, activeViewId: next.activeViewId });
    },
  }),
);

subscribeWorkspaceViews(() => {
  const workspaceId = useWorkspaceViewStore.getState().workspaceId;
  if (!workspaceId) return;
  const bucket = loadWorkspaceViewsState().byWorkspaceId[workspaceId];
  if (!bucket) return;
  useWorkspaceViewStore.setState({
    views: bucket.views,
    activeViewId: bucket.activeViewId,
  });
});
