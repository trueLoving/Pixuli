import type {
  PluginAppApi,
  PluginRemoteLinkSnapshot,
} from '@pixuli/core/plugin-runtime';
import { isRasterImagePath } from '@pixuli/core/utils';
import type {
  LocalAssetIndexEntry,
  LocalAssetSyncState,
} from '@pixuli/core/vault';

export type ImageHostLinkState =
  | 'ready'
  | 'need-connection'
  | 'need-sync'
  | 'unavailable';

export type ImageHostCopyFormat = 'url' | 'markdown';

export interface ImageHostItem {
  relativePath: string;
  name: string;
  mimeType: string;
  syncState?: LocalAssetSyncState;
  publicUrl: string | null;
  linkState: ImageHostLinkState;
}

export function isImageHostEntry(
  entry: Pick<LocalAssetIndexEntry, 'mimeType' | 'relativePath' | 'deletedAt'>,
): boolean {
  if (entry.deletedAt) return false;
  if (entry.mimeType.startsWith('image/')) return true;
  return isRasterImagePath(entry.relativePath);
}

export function classifyImageHostLink(options: {
  connected: boolean;
  synced: boolean;
  publicUrl: string | null;
}): ImageHostLinkState {
  if (options.synced && options.publicUrl) return 'ready';
  if (!options.connected) return 'need-connection';
  if (!options.synced) return 'need-sync';
  return 'unavailable';
}

export function isCopyableImageHostItem(item: ImageHostItem): boolean {
  return item.linkState === 'ready' && Boolean(item.publicUrl);
}

export function toMarkdownImage(name: string, url: string): string {
  const alt = name.replace(/[[\]]/g, '');
  return `![${alt}](${url})`;
}

function isSyncedEntry(entry: LocalAssetIndexEntry): boolean {
  return entry.syncState === 'synced' && Boolean(entry.remotePath);
}

export async function loadImageHostItems(
  app: PluginAppApi,
): Promise<ImageHostItem[]> {
  const snapshot = app.getWorkspaceSnapshot();
  if (!snapshot.workspaceLocalActive) return [];

  const remote = app.getRemoteLinkSnapshot();
  let entries: LocalAssetIndexEntry[] = [];
  try {
    entries = await app.getVault().list();
  } catch {
    return [];
  }

  const items: ImageHostItem[] = [];
  for (const entry of entries) {
    if (!isImageHostEntry(entry)) continue;
    const synced = isSyncedEntry(entry);
    let publicUrl: string | null = null;
    if (synced) {
      try {
        publicUrl = await app.resolvePublicUrl(entry.relativePath);
      } catch {
        publicUrl = null;
      }
    }
    items.push({
      relativePath: entry.relativePath,
      name: entry.name,
      mimeType: entry.mimeType,
      syncState: entry.syncState,
      publicUrl,
      linkState: classifyImageHostLink({
        connected: remote.connected,
        synced,
        publicUrl,
      }),
    });
  }
  return items;
}

export function collectImageHostCopyText(
  items: ImageHostItem[],
  format: ImageHostCopyFormat,
): string[] {
  const lines: string[] = [];
  for (const item of items) {
    if (!isCopyableImageHostItem(item) || !item.publicUrl) continue;
    lines.push(
      format === 'markdown'
        ? toMarkdownImage(item.name, item.publicUrl)
        : item.publicUrl,
    );
  }
  return lines;
}

export function resolveImageHostCopyFailure(
  selected: ImageHostItem[],
  remote: PluginRemoteLinkSnapshot,
): ImageHostLinkState | 'need-select' {
  if (selected.length === 0) return 'need-select';
  if (selected.some(isCopyableImageHostItem)) return 'ready';
  if (!remote.connected) return 'need-connection';
  if (selected.some(item => item.linkState === 'need-sync')) return 'need-sync';
  return 'unavailable';
}
