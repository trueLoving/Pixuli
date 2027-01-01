import type { AssetSyncState } from '@pixuli/core/types';

function hasPublishableRemoteUrl(asset: {
  publicUrl?: string;
  githubUrl?: string;
}): boolean {
  const url = asset.publicUrl || asset.githubUrl || '';
  return url.length > 0 && !url.startsWith('blob:');
}

export function isAssetSynced(asset: {
  linkKind?: string;
  publicUrl?: string;
  githubUrl?: string;
  syncState?: AssetSyncState;
}): boolean {
  if (asset.syncState) {
    return asset.syncState === 'synced';
  }
  return asset.linkKind === 'remote-raw' || hasPublishableRemoteUrl(asset);
}
