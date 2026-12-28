import React, { useCallback, useEffect, useState } from 'react';
import type { SyncPullMode } from '@pixuli/core/vault';
import {
  loadSyncPullModeDefault,
  saveSyncPullModeDefault,
} from '@/features/workspace/syncPullModeUi';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { showError, showSuccess } from '@/ui/feedback/toast';

interface SettingsSyncPullModeSectionProps {
  t: (key: string) => string;
}

export const SettingsSyncPullModeSection: React.FC<
  SettingsSyncPullModeSectionProps
> = ({ t }) => {
  const isLocalActive = useWorkspaceStore(state => state.isLocalActive);
  const rootPath = useWorkspaceStore(state => state.rootPath);
  const localActive = isLocalActive();
  const [mode, setMode] = useState<SyncPullMode>('lazy');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadMode = useCallback(async () => {
    if (!localActive) {
      setMode('lazy');
      return;
    }
    setLoading(true);
    try {
      setMode(await loadSyncPullModeDefault());
    } catch {
      setMode('lazy');
    } finally {
      setLoading(false);
    }
  }, [localActive, rootPath]);

  useEffect(() => {
    void loadMode();
  }, [loadMode]);

  const persist = async (next: SyncPullMode) => {
    if (!localActive || next === mode) return;
    setSaving(true);
    try {
      const saved = await saveSyncPullModeDefault(next);
      setMode(saved);
      showSuccess(t('settings.syncPullMode.saved'));
    } catch (error) {
      showError(
        error instanceof Error
          ? error.message
          : t('settings.syncPullMode.saveFailed'),
      );
    } finally {
      setSaving(false);
    }
  };

  if (!localActive) {
    return (
      <section className="rounded-lg border border-dashed border-gray-200 bg-gray-50 px-4 py-5">
        <h3 className="text-sm font-semibold text-gray-900">
          {t('settings.syncPullMode.title')}
        </h3>
        <p className="mt-1 text-xs text-gray-500">
          {t('settings.syncPullMode.needWorkspace')}
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-semibold text-gray-900">
          {t('settings.syncPullMode.title')}
        </h3>
        <p className="text-xs text-gray-500">
          {t('settings.syncPullMode.hint')}
        </p>
      </div>

      <fieldset className="mt-3 space-y-2" disabled={loading || saving}>
        <legend className="sr-only">{t('settings.syncPullMode.title')}</legend>
        <label className="flex cursor-pointer items-start gap-2 rounded-md px-1 py-1 hover:bg-gray-50">
          <input
            type="radio"
            name="settings-sync-pull-mode"
            className="mt-1"
            checked={mode === 'lazy'}
            onChange={() => void persist('lazy')}
          />
          <span>
            <span className="block text-sm text-gray-900">
              {t('workspace.syncPullModeLazy')}
            </span>
            <span className="mt-0.5 block text-xs text-gray-500">
              {t('workspace.syncPullModeLazyHint')}
            </span>
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-2 rounded-md px-1 py-1 hover:bg-gray-50">
          <input
            type="radio"
            name="settings-sync-pull-mode"
            className="mt-1"
            checked={mode === 'all-dirty'}
            onChange={() => void persist('all-dirty')}
          />
          <span>
            <span className="block text-sm text-gray-900">
              {t('workspace.syncPullModeAll')}
            </span>
            <span className="mt-0.5 block text-xs text-gray-500">
              {t('workspace.syncPullModeAllHint')}
            </span>
          </span>
        </label>
      </fieldset>
    </section>
  );
};
