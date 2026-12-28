import { Download, ScrollText, Trash2 } from 'lucide-react';
import { useCallback, useEffect } from 'react';
import { opLogLocale } from '../locales/keys';
import { useLogStore } from '../logStore';
import { requireOperationLogPluginApp } from '../pluginApp';
import './OperationLogActivity.css';

export function OperationLogActivityView({
  t,
}: {
  t: (key: string, params?: Record<string, string | number>) => string;
}) {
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
        const destination = await exportToFile(format);
        const successKey =
          destination === 'downloads'
            ? 'exportSuccessDownloads'
            : destination === 'documents'
              ? 'exportSuccessDocuments'
              : 'exportSuccess';
        app.showSuccess(t(opLogLocale(successKey)));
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
    <div className="op-log-activity">
      <div className="op-log-activity-inner">
        <header className="op-log-header">
          <div className="op-log-title-row">
            <span className="op-log-title-icon" aria-hidden>
              <ScrollText size={18} />
            </span>
            <h2 className="op-log-title">{t(opLogLocale('title'))}</h2>
          </div>
          <p className="op-log-lead">{t(opLogLocale('hint'))}</p>
        </header>

        <section className="op-log-card">
          <p className="op-log-count">{countLabel}</p>
          <div className="op-log-actions">
            <button
              type="button"
              disabled={loading || totalLogs === 0}
              onClick={() => void handleExport('json')}
              className="pix-btn-secondary min-h-10 px-3 disabled:opacity-50"
            >
              <Download size={14} aria-hidden />
              {t(opLogLocale('exportJSON'))}
            </button>
            <button
              type="button"
              disabled={loading || totalLogs === 0}
              onClick={() => void handleExport('csv')}
              className="pix-btn-secondary min-h-10 px-3 disabled:opacity-50"
            >
              <Download size={14} aria-hidden />
              {t(opLogLocale('exportCSV'))}
            </button>
            <button
              type="button"
              disabled={loading || totalLogs === 0}
              onClick={() => void handleClear()}
              className="op-log-btn-danger"
            >
              <Trash2 size={14} aria-hidden />
              {t(opLogLocale('clear'))}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
