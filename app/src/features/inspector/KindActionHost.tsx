import React, { useMemo } from 'react';
import type { AssetItem } from '@pixuli/core/types';
import { useSuspendLibraryShortcuts } from '@/features/library/useSuspendLibraryShortcuts';
import { createKindUiHostCapabilities } from '@/plugins/kindHost';
import { getKindAction } from '@/plugins/kindActionResolve';
import type { KindEditorProps, KindProcessProps } from '@/plugins/uiRegistry';
import '@/features/library/AssetLibraryBatchEditModal.css';

/**
 * 类型操作宿主：按插件贡献的 action id 打开对应面板。
 * panel=editor → 单文件原地写回；panel=process → 旁路产物（可多选）。
 */
export function KindActionHost({
  actionId,
  assets,
  open,
  onClose,
  onSaved,
  onApplied,
  t,
}: {
  actionId: string | null;
  assets: AssetItem[];
  open: boolean;
  onClose: () => void;
  onSaved?: (result: { path: string }) => void;
  onApplied?: (result: { paths: string[]; failed?: string[] }) => void;
  t: (key: string) => string;
}) {
  useSuspendLibraryShortcuts(open);
  const workspace = useMemo(() => createKindUiHostCapabilities(), []);

  if (!open || !actionId || assets.length === 0) return null;

  const action = getKindAction(actionId);
  if (!action) return null;

  if (action.panel === 'editor') {
    const asset = assets[0]!;
    const Editor = action.component as React.ComponentType<KindEditorProps>;
    return (
      <Editor
        asset={asset}
        src={asset.url || null}
        localPath={asset.localPath}
        workspace={workspace}
        t={t}
        onClose={onClose}
        onSaved={onSaved}
      />
    );
  }

  const Process = action.component as React.ComponentType<KindProcessProps>;
  return (
    <Process
      assets={assets}
      workspace={workspace}
      t={t}
      onClose={onClose}
      onApplied={onApplied}
    />
  );
}
