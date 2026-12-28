import type { CompactAction } from '@/features/inspector/inspectorTypes';
import { getCopyablePublicUrl } from '@/features/library/copyLink';
import { getAssetKind } from '@/features/library/utils/assetKind';
import {
  listKindActionsForAsset,
  listKindActionsForAssets,
} from '@/plugins/kindActionResolve';
import type { AssetItem } from '@pixuli/core/types';
import type { LucideIcon } from 'lucide-react';
import {
  Download,
  Edit,
  Eye,
  FilePenLine,
  FolderInput,
  Link,
  RefreshCw,
  Share2,
  Sparkles,
  SquarePen,
  Trash2,
  Wand2,
} from 'lucide-react';

export const MOBILE_BAR_ACTION_IDS = new Set(['batch-edit', 'batch-move']);

export interface BatchSelectionActionHandlers {
  onBatchEdit?: () => void;
  onBatchMove?: () => void;
  onBatchDownload?: () => void;
  onSync?: () => void;
  onCopyLinks?: () => void;
  /** 打开插件贡献的类型操作（action id） */
  onKindAction?: (actionId: string) => void;
  onBatchDelete: () => void;
}

export interface SingleSelectionActionHandlers {
  onPreview?: () => void;
  onEdit?: () => void;
  onCopy: () => void;
  onShare?: () => void;
  /** 打开插件贡献的类型操作（action id） */
  onKindAction?: (actionId: string) => void;
  onDelete: () => void;
}

function defaultKindActionIcon(panel: 'editor' | 'process'): LucideIcon {
  return panel === 'editor' ? FilePenLine : Wand2;
}

export function buildBatchSelectionActions(
  selectedAssets: AssetItem[],
  t: (key: string) => string,
  handlers: BatchSelectionActionHandlers,
  options?: {
    hasRemoteConnection?: boolean;
    kindActionInLibrary?: boolean;
  },
): { grid: CompactAction[]; danger: CompactAction | null } {
  if (selectedAssets.length === 0) {
    return { grid: [], danger: null };
  }

  const kindActionInLibrary = options?.kindActionInLibrary === true;

  const grid: CompactAction[] = [];

  if (handlers.onBatchEdit) {
    grid.push({
      id: 'batch-edit',
      label: t('image.library.batchEdit'),
      title: t('image.library.batchEdit'),
      icon: SquarePen,
      onClick: handlers.onBatchEdit,
    });
  }

  if (handlers.onBatchMove) {
    grid.push({
      id: 'batch-move',
      label: t('image.library.batchMove'),
      title: t('image.library.batchMoveHint'),
      icon: FolderInput,
      onClick: handlers.onBatchMove,
    });
  }

  if (handlers.onBatchDownload) {
    grid.push({
      id: 'batch-download',
      label: t('image.library.batchDownload'),
      title: t('image.library.batchDownload'),
      icon: Download,
      onClick: handlers.onBatchDownload,
    });
  }

  grid.push({
    id: 'sync',
    label: t('image.inspector.actionSync'),
    title: t('image.toolbar.sync'),
    icon: RefreshCw,
    disabled: !handlers.onSync,
    onClick: () => handlers.onSync?.(),
  });

  if (handlers.onCopyLinks) {
    const canCopyAny = selectedAssets.some(
      item => getCopyablePublicUrl(item) !== null,
    );
    const copyTitle = canCopyAny
      ? t('image.actions.copyUrl')
      : options?.hasRemoteConnection === false
        ? t('image.copyLink.needConnection')
        : t('image.copyLink.needSync');
    grid.push({
      id: 'copy-links',
      label: t('image.inspector.actionCopy'),
      title: copyTitle,
      icon: Share2,
      onClick: handlers.onCopyLinks,
    });
  }

  if (kindActionInLibrary && handlers.onKindAction) {
    for (const action of listKindActionsForAssets(selectedAssets)) {
      grid.push({
        id: `kind-action:${action.id}`,
        label: t(action.labelKey),
        title: t(action.titleKey ?? action.labelKey),
        icon:
          (action.icon as LucideIcon | undefined) ??
          defaultKindActionIcon(action.panel),
        onClick: () => handlers.onKindAction?.(action.id),
      });
    }
  }

  return {
    grid,
    danger: {
      id: 'delete',
      label: t('image.inspector.actionDelete'),
      title: t('image.library.deleteSelected'),
      icon: Trash2,
      onClick: handlers.onBatchDelete,
    },
  };
}

export function buildSingleSelectionActions(
  asset: Pick<AssetItem, 'name' | 'type'>,
  t: (key: string) => string,
  handlers: SingleSelectionActionHandlers,
  options: {
    canEdit: boolean;
    canShare: boolean;
    canDelete: boolean;
    canCopy?: boolean;
    /** 复制禁用时的原因文案（title） */
    copyDisabledTitle?: string;
    /** 本地工作区：渲染插件贡献的类型操作（数量 / 文案 / 图标由插件决定） */
    kindActionInLibrary?: boolean;
  },
): { grid: CompactAction[]; danger: CompactAction | null } {
  const grid: CompactAction[] = [];
  const kind = getAssetKind(asset);
  const kindActionInLibrary = options.kindActionInLibrary === true;

  if (handlers.onPreview) {
    grid.push({
      id: 'preview',
      label: t('image.inspector.actionPreview'),
      title: t('image.inspector.previewHint'),
      icon: Eye,
      onClick: handlers.onPreview,
    });
  }

  if (options.canEdit && handlers.onEdit) {
    grid.push({
      id: 'edit',
      label: t('image.inspector.actionEdit'),
      title: t('image.actions.edit'),
      icon: Edit,
      onClick: handlers.onEdit,
    });
  }

  if (kindActionInLibrary && handlers.onKindAction) {
    for (const action of listKindActionsForAsset(asset)) {
      grid.push({
        id: `kind-action:${action.id}`,
        label: t(action.labelKey),
        title: t(action.titleKey ?? action.labelKey),
        icon:
          (action.icon as LucideIcon | undefined) ??
          defaultKindActionIcon(action.panel),
        onClick: () => handlers.onKindAction?.(action.id),
      });
    }
  }

  const hasPublicUrl = options.canCopy !== false;
  grid.push({
    id: 'copy',
    label: t('image.inspector.actionCopy'),
    title: hasPublicUrl
      ? t('image.actions.copyUrl')
      : (options.copyDisabledTitle ?? t('image.copyLink.needSync')),
    icon: Share2,
    onClick: handlers.onCopy,
  });

  if (options.canShare && handlers.onShare) {
    grid.push({
      id: 'share',
      label: t('image.inspector.actionShare'),
      title: t('image.actions.share'),
      icon: Link,
      onClick: handlers.onShare,
    });
  }

  grid.push({
    id: 'ai',
    label: t('image.inspector.actionAi'),
    title:
      kind !== 'image'
        ? t('image.inspector.toolImageOnly')
        : t('image.inspector.aiNotConnected'),
    icon: Sparkles,
    disabled: true,
    onClick: () => undefined,
  });

  const danger: CompactAction | null = options.canDelete
    ? {
        id: 'delete',
        label: t('image.inspector.actionDelete'),
        title: t('image.actions.delete'),
        icon: Trash2,
        onClick: handlers.onDelete,
      }
    : null;

  return { grid, danger };
}

export function filterActionsForMobileBar(actions: {
  grid: CompactAction[];
  danger: CompactAction | null;
}): { grid: CompactAction[]; danger: CompactAction | null } {
  return {
    grid: actions.grid.filter(action => MOBILE_BAR_ACTION_IDS.has(action.id)),
    danger: actions.danger,
  };
}
