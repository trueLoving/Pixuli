import React from 'react';
import { EmptyState } from '@/features/library/empty-state';
import { uiRegistry } from '@/plugins/uiRegistry';
import { listStoragePluginManifests } from '@/storage/registry';
import { useUIStore } from '@/stores/uiStore';

type Props = {
  t: (key: string, options?: Record<string, unknown>) => string;
};

/** 尚未配置任何存储源时的引导空态 */
export function LibraryNoConfigState({ t }: Props): React.ReactElement {
  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4">
      <EmptyState
        providers={listStoragePluginManifests()
          .filter(m => uiRegistry.resolveConnectionFields(m.id))
          .map(m => ({
            pluginId: m.id,
            name: m.name,
            onAdd: () =>
              useUIStore.getState().openSettingsModalForAddSource(m.id),
          }))}
        t={t}
      />
    </div>
  );
}
