import React, { useMemo } from 'react';
import type { AssetItem } from '@pixuli/core/types';
import { useSuspendLibraryShortcuts } from '@/features/library/useSuspendLibraryShortcuts';
import { createKindUiHostCapabilities } from '@/plugins/kindHost';
import { resolveKindEditor } from '@/plugins/kindActionResolve';

/**
 * 内容编辑宿主：有 kind.editor 贡献且 open 时挂载插件编辑器。
 * editor = 原地改原文件内容（writeFile / vault.writeContent）；不产旁路新文件。
 * 面板自带弹层 chrome；宿主只负责 resolve + 快捷键挂起。
 */
export function KindEditorHost({
  asset,
  src,
  open,
  onClose,
  onSaved,
  t,
}: {
  asset: AssetItem | null;
  src: string | null;
  open: boolean;
  onClose: () => void;
  onSaved?: (result: { path: string }) => void;
  t: (key: string) => string;
}) {
  useSuspendLibraryShortcuts(open);
  const workspace = useMemo(() => createKindUiHostCapabilities(), []);

  if (!open || !asset) return null;

  const contribution = resolveKindEditor(asset);
  if (!contribution) return null;

  const Editor = contribution.component;

  return (
    <Editor
      asset={asset}
      src={src}
      localPath={asset.localPath}
      workspace={workspace}
      t={t}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}
