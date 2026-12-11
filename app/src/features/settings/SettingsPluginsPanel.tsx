import {
  Ban,
  FileArchive,
  FolderInput,
  Package,
  Power,
  Puzzle,
  Trash2,
} from 'lucide-react';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { showError, showSuccess } from '@/ui/feedback/toast';
import { isNativeMobile } from '@/platforms/platform';
import {
  canInstallOfflinePlugins,
  canUninstallOfflinePlugins,
  installOfflinePlugin,
  isPluginEnabled,
  listManagedPluginsForPlatform,
  setPluginEnabled,
  tierLabelKey,
  uninstallOfflinePlugin,
  type ManagedPluginRow,
} from '@/plugins/pluginManagement';
import {
  hasActiveWorkspaceForPlugins,
  listMissingWorkspacePlugins,
  subscribeWorkspacePlugins,
} from '@/plugins/workspacePlugins';

type PluginsTab = 'all' | 'enabled' | 'disabled' | 'install';

export function SettingsPluginsPanel({ t }: { t: (key: string) => string }) {
  const [rows, setRows] = useState<ManagedPluginRow[]>(() =>
    listManagedPluginsForPlatform(),
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [installing, setInstalling] = useState(false);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const packageInputRef = useRef<HTMLInputElement>(null);
  const allowInstall = canInstallOfflinePlugins();
  const allowUninstall = canUninstallOfflinePlugins();
  const [activeTab, setActiveTab] = useState<PluginsTab>('all');
  const useDesktopFolderPicker = useMemo(
    () =>
      typeof window !== 'undefined' &&
      typeof window.pluginsAPI?.installFromDirectory === 'function',
    [],
  );
  const useDesktopPackagePicker = useMemo(
    () =>
      typeof window !== 'undefined' &&
      typeof window.pluginsAPI?.installFromPackage === 'function',
    [],
  );

  const [hasWorkspace, setHasWorkspace] = useState(() =>
    hasActiveWorkspaceForPlugins(),
  );
  const [missingIds, setMissingIds] = useState<string[]>(() =>
    allowInstall ? listMissingWorkspacePlugins() : [],
  );

  const refresh = useCallback(() => {
    setRows(listManagedPluginsForPlatform());
    setHasWorkspace(hasActiveWorkspaceForPlugins());
    setMissingIds(allowInstall ? listMissingWorkspacePlugins() : []);
  }, [allowInstall]);

  useEffect(() => subscribeWorkspacePlugins(refresh), [refresh]);

  const filteredRows = useMemo(() => {
    if (activeTab === 'enabled') return rows.filter(row => row.enabled);
    if (activeTab === 'disabled') return rows.filter(row => !row.enabled);
    return rows;
  }, [activeTab, rows]);

  const handleToggle = async (row: ManagedPluginRow, enabled: boolean) => {
    setBusyId(row.id);
    try {
      await setPluginEnabled(row.id, enabled);
      refresh();
      showSuccess(
        enabled
          ? t('settings.plugins.enabledToast').replace('{name}', row.name)
          : t('settings.plugins.disabledToast').replace('{name}', row.name),
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      showError(t('settings.plugins.toggleFailed').replace('{error}', message));
    } finally {
      setBusyId(null);
    }
  };

  const runInstall = async (options?: {
    source?: 'folder' | 'package';
    mobileFiles?: File[];
    packageFile?: File;
  }) => {
    setInstalling(true);
    try {
      const result = await installOfflinePlugin(options);
      if (result.canceled) return;
      if (!result.ok) {
        showError(
          t('settings.plugins.installFailed').replace(
            '{error}',
            result.error ?? 'unknown',
          ),
        );
        return;
      }
      refresh();
      setActiveTab('all');
      const pluginId = result.pluginId ?? '';
      showSuccess(
        t('settings.plugins.installSuccess').replace('{id}', pluginId),
      );
      if (
        pluginId &&
        hasActiveWorkspaceForPlugins() &&
        !isPluginEnabled(pluginId) &&
        window.confirm(
          t('settings.plugins.enableAfterInstallConfirm').replace(
            '{id}',
            pluginId,
          ),
        )
      ) {
        try {
          await setPluginEnabled(pluginId, true);
          refresh();
        } catch (error) {
          const message =
            error instanceof Error ? error.message : String(error);
          showError(
            t('settings.plugins.toggleFailed').replace('{error}', message),
          );
        }
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleUninstall = async (row: ManagedPluginRow) => {
    if (row.origin !== 'external') return;
    const confirmed = window.confirm(
      t('settings.plugins.uninstallConfirm').replace('{name}', row.name),
    );
    if (!confirmed) return;

    setBusyId(row.id);
    try {
      const result = await uninstallOfflinePlugin(row.id);
      if (!result.ok) {
        showError(
          t('settings.plugins.uninstallFailed').replace(
            '{error}',
            result.error ?? 'unknown',
          ),
        );
        return;
      }
      refresh();
      showSuccess(
        t('settings.plugins.uninstallSuccess').replace('{name}', row.name),
      );
    } finally {
      setBusyId(null);
    }
  };

  const enabledCount = rows.filter(row => row.enabled).length;
  const disabledCount = rows.length - enabledCount;
  const showList = activeTab !== 'install';

  const tabClass = (id: PluginsTab) =>
    `inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
      activeTab === id ? 'pix-badge-brand' : 'text-gray-600 hover:bg-gray-100'
    }`;

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-sm font-semibold text-gray-900">
          {t('settings.plugins.title')}
        </h3>
        <p className="mt-1 text-xs text-gray-400">
          {t('settings.plugins.count')
            .replace('{{total}}', String(rows.length))
            .replace('{{enabled}}', String(enabledCount))
            .replace('{{disabled}}', String(disabledCount))}
        </p>
        <p className="mt-1 text-xs text-gray-500">
          {allowInstall
            ? t('settings.plugins.hintDesktopMobile')
            : t('settings.plugins.hintWeb')}
        </p>
        {allowInstall && !hasWorkspace ? (
          <p className="mt-1 text-xs text-amber-600">
            {t('settings.plugins.noWorkspaceHint')}
          </p>
        ) : null}
        {missingIds.length > 0 ? (
          <p className="mt-1 text-xs text-amber-600">
            {t('settings.plugins.missingInWorkspace').replace(
              '{ids}',
              missingIds.join(', '),
            )}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('all')}
          className={tabClass('all')}
        >
          <Puzzle size={14} aria-hidden />
          {t('settings.plugins.tabs.all')}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('enabled')}
          className={tabClass('enabled')}
        >
          <Power size={14} aria-hidden />
          {t('settings.plugins.tabs.enabled')}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('disabled')}
          className={tabClass('disabled')}
        >
          <Ban size={14} aria-hidden />
          {t('settings.plugins.tabs.disabled')}
        </button>
        {allowInstall ? (
          <button
            type="button"
            onClick={() => setActiveTab('install')}
            className={tabClass('install')}
          >
            <FolderInput size={14} aria-hidden />
            {t('settings.plugins.tabs.install')}
          </button>
        ) : null}
      </div>

      {showList ? (
        <div className="space-y-2">
          {filteredRows.length === 0 ? (
            <div className="rounded-lg border border-dashed border-gray-200 px-3 py-6 text-center text-xs text-gray-500">
              {rows.length === 0
                ? t('settings.plugins.empty')
                : t('settings.plugins.emptyFilter')}
            </div>
          ) : (
            filteredRows.map(row => (
              <div
                key={row.id}
                className="rounded-lg border border-gray-200 px-3 py-2.5"
              >
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-gray-50 text-gray-500">
                    <Package size={16} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-gray-900">
                          {row.name}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-xs text-gray-500">
                          {row.id}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {allowUninstall && row.origin === 'external' ? (
                          <button
                            type="button"
                            disabled={busyId === row.id || installing}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-60"
                            onClick={() => {
                              void handleUninstall(row);
                            }}
                          >
                            <Trash2 size={14} aria-hidden />
                            {t('settings.plugins.uninstall')}
                          </button>
                        ) : null}
                        {row.tier === 'core' ? (
                          <span className="text-xs text-gray-400">
                            {t('settings.plugins.alwaysOn')}
                          </span>
                        ) : (
                          <label className="inline-flex cursor-pointer items-center gap-2">
                            <span className="sr-only">
                              {t('settings.plugins.toggleLabel').replace(
                                '{name}',
                                row.name,
                              )}
                            </span>
                            <input
                              type="checkbox"
                              className="h-4 w-4 rounded border-gray-300 text-[color:var(--pix-violet)] focus:ring-[color:var(--pix-violet)]"
                              checked={row.enabled}
                              disabled={
                                busyId === row.id ||
                                (row.tier === 'third-party' && !hasWorkspace)
                              }
                              onChange={event => {
                                void handleToggle(row, event.target.checked);
                              }}
                            />
                          </label>
                        )}
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <span className="rounded-md bg-gray-50 px-2 py-0.5 text-xs text-gray-600">
                        v{row.version}
                      </span>
                      <span className="rounded-md bg-gray-50 px-2 py-0.5 text-xs text-gray-600">
                        {t(tierLabelKey(row.tier))}
                      </span>
                      {row.capabilities.map(capability => (
                        <span
                          key={capability}
                          className="rounded-md bg-gray-50 px-2 py-0.5 text-xs text-gray-600"
                        >
                          {capability}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      ) : null}

      {allowInstall && activeTab === 'install' ? (
        <div className="space-y-3">
          <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-xs text-gray-500">
              <FileArchive size={14} aria-hidden />
              {t('settings.plugins.installHint')}
            </div>
            <p className="mt-1 text-sm text-gray-800">
              {t('settings.plugins.installDetail')}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {t('settings.plugins.packageHowTo')}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={installing}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0"
              onClick={() => {
                if (useDesktopPackagePicker) {
                  void runInstall({ source: 'package' });
                  return;
                }
                packageInputRef.current?.click();
              }}
            >
              <FileArchive size={14} aria-hidden />
              {installing
                ? t('settings.plugins.installing')
                : t('settings.plugins.installFromPackage')}
            </button>
            <button
              type="button"
              disabled={installing}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0"
              onClick={() => {
                if (useDesktopFolderPicker) {
                  void runInstall({ source: 'folder' });
                  return;
                }
                folderInputRef.current?.click();
              }}
            >
              <FolderInput size={14} aria-hidden />
              {t('settings.plugins.installFromFolder')}
            </button>
          </div>
          {!useDesktopFolderPicker ? (
            <input
              ref={folderInputRef}
              type="file"
              className="hidden"
              multiple
              {...{ webkitdirectory: '', directory: '' }}
              onChange={event => {
                const list = event.target.files
                  ? Array.from(event.target.files)
                  : [];
                event.target.value = '';
                void runInstall({ source: 'folder', mobileFiles: list });
              }}
            />
          ) : null}
          {!useDesktopPackagePicker ? (
            <input
              ref={packageInputRef}
              type="file"
              className="hidden"
              // Android WebView 对自定义扩展名过滤很严，移动端放宽后在解包阶段校验
              accept={
                isNativeMobile() ? '*/*' : '.pixuli-plugin,.zip,application/zip'
              }
              onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = '';
                void runInstall({ source: 'package', packageFile: file });
              }}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
