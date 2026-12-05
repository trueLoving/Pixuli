/** 同一工作区内的浏览视图（页签）；不换库、不换远端绑定 */

export const WORKSPACE_VIEWS_SCHEMA_VERSION = 1 as const;

export type WorkspaceViewTab = {
  id: string;
  /** 页签展示名（默认取文件夹末段或库根） */
  title: string;
  /** 浏览位置：相对路径；`''` = 库根 */
  selectedFolderPath: string;
  createdAt: number;
  updatedAt: number;
};

export type WorkspaceViewsBucket = {
  activeViewId: string | null;
  views: WorkspaceViewTab[];
};

export type WorkspaceViewsState = {
  version: typeof WORKSPACE_VIEWS_SCHEMA_VERSION;
  /** key = workspaceId */
  byWorkspaceId: Record<string, WorkspaceViewsBucket>;
};

export function createEmptyWorkspaceViewsState(): WorkspaceViewsState {
  return {
    version: WORKSPACE_VIEWS_SCHEMA_VERSION,
    byWorkspaceId: {},
  };
}

export function createWorkspaceViewId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `view-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function defaultViewTitle(
  selectedFolderPath: string,
  rootLabel: string,
): string {
  const trimmed = selectedFolderPath.replace(/^\/+|\/+$/g, '');
  if (!trimmed) return rootLabel;
  const parts = trimmed.split('/').filter(Boolean);
  return parts[parts.length - 1] || rootLabel;
}

export function createWorkspaceViewTab(input: {
  id?: string;
  title?: string;
  selectedFolderPath?: string;
  rootLabel?: string;
  createdAt?: number;
  updatedAt?: number;
}): WorkspaceViewTab {
  const now = Date.now();
  const selectedFolderPath = input.selectedFolderPath ?? '';
  const rootLabel = input.rootLabel?.trim() || '/';
  return {
    id: input.id?.trim() || createWorkspaceViewId(),
    title:
      input.title?.trim() || defaultViewTitle(selectedFolderPath, rootLabel),
    selectedFolderPath,
    createdAt: input.createdAt ?? now,
    updatedAt: input.updatedAt ?? now,
  };
}

export function ensureWorkspaceViewsBucket(
  state: WorkspaceViewsState,
  workspaceId: string,
  seed?: { selectedFolderPath?: string; rootLabel?: string },
): { state: WorkspaceViewsState; bucket: WorkspaceViewsBucket } {
  const existing = state.byWorkspaceId[workspaceId];
  if (existing?.views.length) {
    const activeStillThere =
      existing.activeViewId &&
      existing.views.some(view => view.id === existing.activeViewId);
    const bucket: WorkspaceViewsBucket = activeStillThere
      ? existing
      : {
          ...existing,
          activeViewId: existing.views[0]?.id ?? null,
        };
    if (bucket === existing) {
      return { state, bucket };
    }
    return {
      state: {
        ...state,
        byWorkspaceId: { ...state.byWorkspaceId, [workspaceId]: bucket },
      },
      bucket,
    };
  }

  const view = createWorkspaceViewTab({
    selectedFolderPath: seed?.selectedFolderPath ?? '',
    rootLabel: seed?.rootLabel,
  });
  const bucket: WorkspaceViewsBucket = {
    activeViewId: view.id,
    views: [view],
  };
  return {
    state: {
      ...state,
      byWorkspaceId: { ...state.byWorkspaceId, [workspaceId]: bucket },
    },
    bucket,
  };
}

export function getActiveWorkspaceView(
  bucket: WorkspaceViewsBucket,
): WorkspaceViewTab | null {
  if (!bucket.activeViewId) return bucket.views[0] ?? null;
  return (
    bucket.views.find(view => view.id === bucket.activeViewId) ??
    bucket.views[0] ??
    null
  );
}

export function setActiveWorkspaceView(
  bucket: WorkspaceViewsBucket,
  viewId: string,
): WorkspaceViewsBucket {
  if (!bucket.views.some(view => view.id === viewId)) return bucket;
  return {
    ...bucket,
    activeViewId: viewId,
    views: bucket.views.map(view =>
      view.id === viewId ? { ...view, updatedAt: Date.now() } : view,
    ),
  };
}

export function addWorkspaceView(
  bucket: WorkspaceViewsBucket,
  input: {
    selectedFolderPath?: string;
    title?: string;
    rootLabel?: string;
  },
): WorkspaceViewsBucket {
  const view = createWorkspaceViewTab({
    selectedFolderPath: input.selectedFolderPath ?? '',
    title: input.title,
    rootLabel: input.rootLabel,
  });
  return {
    activeViewId: view.id,
    views: [...bucket.views, view],
  };
}

export function patchWorkspaceView(
  bucket: WorkspaceViewsBucket,
  viewId: string,
  patch: Partial<Pick<WorkspaceViewTab, 'title' | 'selectedFolderPath'>>,
  rootLabel = '/',
): WorkspaceViewsBucket {
  const index = bucket.views.findIndex(view => view.id === viewId);
  if (index < 0) return bucket;
  const current = bucket.views[index];
  const selectedFolderPath =
    patch.selectedFolderPath !== undefined
      ? patch.selectedFolderPath
      : current.selectedFolderPath;
  const title =
    patch.title !== undefined
      ? patch.title
      : patch.selectedFolderPath !== undefined
        ? defaultViewTitle(selectedFolderPath, rootLabel)
        : current.title;
  const next: WorkspaceViewTab = {
    ...current,
    selectedFolderPath,
    title,
    id: current.id,
    createdAt: current.createdAt,
    updatedAt: Date.now(),
  };
  return {
    ...bucket,
    views: bucket.views.map((view, i) => (i === index ? next : view)),
  };
}

/**
 * 关闭视图。至少保留一个；若关掉活动视图则落到相邻页签。
 */
export function removeWorkspaceView(
  bucket: WorkspaceViewsBucket,
  viewId: string,
): WorkspaceViewsBucket {
  if (bucket.views.length <= 1) return bucket;
  const index = bucket.views.findIndex(view => view.id === viewId);
  if (index < 0) return bucket;
  const views = bucket.views.filter(view => view.id !== viewId);
  if (bucket.activeViewId !== viewId) {
    return { ...bucket, views };
  }
  const fallback = views[Math.min(index, views.length - 1)] ?? views[0];
  return {
    activeViewId: fallback?.id ?? null,
    views,
  };
}

export function parseWorkspaceViewsState(
  raw: unknown,
): WorkspaceViewsState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.version !== WORKSPACE_VIEWS_SCHEMA_VERSION) return null;
  if (!obj.byWorkspaceId || typeof obj.byWorkspaceId !== 'object') return null;

  const byWorkspaceId: Record<string, WorkspaceViewsBucket> = {};
  for (const [workspaceId, bucketRaw] of Object.entries(
    obj.byWorkspaceId as Record<string, unknown>,
  )) {
    if (!workspaceId.trim() || !bucketRaw || typeof bucketRaw !== 'object') {
      continue;
    }
    const bucket = bucketRaw as Record<string, unknown>;
    if (!Array.isArray(bucket.views)) continue;
    const views: WorkspaceViewTab[] = [];
    for (const item of bucket.views) {
      if (!item || typeof item !== 'object') continue;
      const view = item as Record<string, unknown>;
      if (typeof view.id !== 'string' || !view.id.trim()) continue;
      if (typeof view.title !== 'string') continue;
      if (typeof view.selectedFolderPath !== 'string') continue;
      const createdAt =
        typeof view.createdAt === 'number' && Number.isFinite(view.createdAt)
          ? view.createdAt
          : Date.now();
      const updatedAt =
        typeof view.updatedAt === 'number' && Number.isFinite(view.updatedAt)
          ? view.updatedAt
          : createdAt;
      views.push({
        id: view.id.trim(),
        title: view.title,
        selectedFolderPath: view.selectedFolderPath,
        createdAt,
        updatedAt,
      });
    }
    if (views.length === 0) continue;
    const activeViewId =
      typeof bucket.activeViewId === 'string' &&
      views.some(view => view.id === bucket.activeViewId)
        ? bucket.activeViewId
        : views[0].id;
    byWorkspaceId[workspaceId] = { activeViewId, views };
  }

  return { version: WORKSPACE_VIEWS_SCHEMA_VERSION, byWorkspaceId };
}
