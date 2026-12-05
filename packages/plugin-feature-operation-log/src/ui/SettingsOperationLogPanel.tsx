import { Download, ScrollText, Trash2 } from 'lucide-react';
import React, { useCallback, useEffect } from 'react';
import { opLogLocale } from '../locales/keys';
import { requireOperationLogPluginApp } from '../pluginApp';
import { useLogStore } from '../logStore';

interface SettingsOperationLogPanelProps {
  t: (key: string, params?: Record<string, string | number>) => string;
}

export const SettingsOperationLogPanel: React.FC<
  SettingsOperationLogPanelProps
> = ({ t }) => {
  const {
    statistics,
    loading,
    loadLogs,
    refreshStatistics,
    exportToFile,
    clearLogs,
  } = useLogStore();

  useEffect(() => {
    void loadLogs();
    refreshStatistics();
  }, [loadLogs, refreshStatistics]);

  const handleExport = useCallback(
    async (format: 'json' | 'csv') => {
      const app = requireOperationLogPluginApp();
      try {
        await exportToFile(format);
        app.showSuccess(t(opLogLocale('exportSuccess')));
      } catch (error) {
        console.error('Export failed:', error);
        app.showError(t(opLogLocale('exportFailed')));
      }
    },
    [exportToFile, t],
  );

  const handleClear = useCallback(async () => {
    if (!window.confirm(t(opLogLocale('confirmClear')))) {
      return;
    }
    const app = requireOperationLogPluginApp();
    try {
      await clearLogs();
      app.showSuccess(t(opLogLocale('clearSuccess')));
    } catch (error) {
      console.error('Clear logs failed:', error);
      app.showError(t(opLogLocale('clearFailed')));
    }
  }, [clearLogs, t]);

  const totalLogs = statistics?.total ?? 0;
  const countLabel = t(opLogLocale('count')).replace(
    '{{count}}',
    String(totalLogs),
  );

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-sm font-semibold text-gray-900">
          {t(opLogLocale('title'))}
        </h3>
        <p className="mt-1 text-xs text-gray-500">{t(opLogLocale('hint'))}</p>
      </div>

      <section className="space-y-3 rounded-lg border border-gray-200 px-3 py-3">
        <div className="flex items-start gap-2">
          <ScrollText
            size={16}
            className="mt-0.5 shrink-0 text-gray-500"
            aria-hidden
          />
          <div className="min-w-0">
            <p className="text-xs text-gray-600">{countLabel}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={loading || totalLogs === 0}
            onClick={() => void handleExport('json')}
            className="inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download size={14} aria-hidden />
            {t(opLogLocale('exportJSON'))}
          </button>
          <button
            type="button"
            disabled={loading || totalLogs === 0}
            onClick={() => void handleExport('csv')}
            className="inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download size={14} aria-hidden />
            {t(opLogLocale('exportCSV'))}
          </button>
          <button
            type="button"
            disabled={loading || totalLogs === 0}
            onClick={() => void handleClear()}
            className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 size={14} aria-hidden />
            {t(opLogLocale('clear'))}
          </button>
        </div>
      </section>
    </div>
  );
};
