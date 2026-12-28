import {
  Archive,
  Copy,
  RefreshCw,
  Share2,
  StopCircle,
  Wifi,
} from 'lucide-react';
import { lanLocale } from '../locales/keys';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { getLanShareController } from '../lanShareServer';
import { requireLanSharePluginApp } from '../pluginApp';
import { useTransferImportStore } from '../transferImportStore';
import type { LanShareStatus } from '../types';
import { LanShareQrCode } from './LanShareQrCode';
import { useLanShareWorkspace } from './useLanShareWorkspace';

interface SettingsLanSharePanelProps {
  t: (key: string, params?: Record<string, string | number>) => string;
}

/** 当前环境提供局域网服务能力，且插件已加载 */
function isLanShareAvailable(): boolean {
  return getLanShareController() !== null;
}

/** Activity 主界面工作台 */
export const SettingsLanSharePanel: React.FC<SettingsLanSharePanelProps> = ({
  t,
}) => {
  const { workspaceLocalActive } = useLanShareWorkspace();
  const available = isLanShareAvailable();
  const openTransferImport = useTransferImportStore(state => state.openImport);
  const [status, setStatus] = useState<LanShareStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [selectedUrl, setSelectedUrl] = useState<string>('');
  const [syncDeepLinks, setSyncDeepLinks] = useState<string[]>([]);
  const [syncItemCount, setSyncItemCount] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    const controller = getLanShareController();
    if (!controller) {
      setStatus(null);
      return;
    }
    setStatus(controller.getStatus());
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const urls = status?.urls ?? [];
    if (urls.length === 0) {
      setSelectedUrl('');
      setSyncDeepLinks([]);
      setSyncItemCount(null);
      return;
    }
    setSelectedUrl(prev => (prev && urls.includes(prev) ? prev : urls[0]));
  }, [status?.urls]);

  const qrUrl = useMemo(
    () => selectedUrl || status?.urls?.[0] || '',
    [selectedUrl, status?.urls],
  );

  const matchedSyncDeepLink = useMemo(() => {
    if (syncDeepLinks.length === 0) return '';
    if (!qrUrl) return syncDeepLinks[0];
    try {
      const shareHost = new URL(qrUrl).hostname;
      const matched = syncDeepLinks.find(
        item =>
          item.includes(`h=${shareHost}`) ||
          item.includes(`h=${encodeURIComponent(shareHost)}`),
      );
      return matched || syncDeepLinks[0];
    } catch {
      return syncDeepLinks[0];
    }
  }, [syncDeepLinks, qrUrl]);

  const handleStart = async () => {
    const controller = getLanShareController();
    if (!controller) return;
    setBusy(true);
    try {
      const result = await controller.start();
      setStatus(result.status);
      if (!result.ok) {
        requireLanSharePluginApp().showError(
          result.error || t(lanLocale('startFailed')),
        );
        return;
      }
      requireLanSharePluginApp().showSuccess(t(lanLocale('started')));
    } finally {
      setBusy(false);
    }
  };

  const handleStop = async () => {
    const controller = getLanShareController();
    if (!controller) return;
    setBusy(true);
    try {
      const result = await controller.stop();
      setStatus(result.status);
      setSyncDeepLinks([]);
      setSyncItemCount(null);
      requireLanSharePluginApp().showSuccess(t(lanLocale('stopped')));
    } catch {
      try {
        setStatus(await controller.getStatus());
      } catch {
        setStatus(null);
      }
      requireLanSharePluginApp().showError(t(lanLocale('stopFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handleRotate = async () => {
    const controller = getLanShareController();
    if (!controller) return;
    setBusy(true);
    try {
      const result = await controller.rotateToken();
      setStatus(result.status);
      if (result.ok) {
        setSyncDeepLinks([]);
        setSyncItemCount(null);
        requireLanSharePluginApp().showSuccess(t(lanLocale('tokenRotated')));
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePrepareLibrarySync = async () => {
    const controller = getLanShareController();
    if (!controller) return;
    setBusy(true);
    try {
      const result = await controller.prepareLibrarySync();
      setStatus(result.status);
      if (!result.ok || !result.deepLinks?.length) {
        requireLanSharePluginApp().showError(
          result.error || t(lanLocale('librarySyncFailed')),
        );
        return;
      }
      setSyncDeepLinks(result.deepLinks);
      setSyncItemCount(result.itemCount ?? null);
      requireLanSharePluginApp().showSuccess(
        t(lanLocale('librarySyncReady'), {
          count: result.itemCount ?? 0,
        }),
      );
    } finally {
      setBusy(false);
    }
  };

  const copyText = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      requireLanSharePluginApp().showSuccess(t(lanLocale('copied')));
    } catch {
      requireLanSharePluginApp().showError(t(lanLocale('copyFailed')));
    }
  };

  if (!available) {
    return (
      <div className="lan-share-activity-inner">
        <header className="lan-share-header">
          <div className="lan-share-title-row">
            <span className="lan-share-title-icon" aria-hidden>
              <Wifi size={18} />
            </span>
            <h2 className="lan-share-title">{t(lanLocale('title'))}</h2>
          </div>
        </header>
        <div className="lan-share-empty" role="status">
          <p>{t(lanLocale('desktopOnly'))}</p>
          <button
            type="button"
            className="pix-btn-secondary min-h-10 px-3"
            onClick={() => openTransferImport()}
          >
            <Archive size={14} aria-hidden />
            {t(lanLocale('importPick'))}
          </button>
        </div>
      </div>
    );
  }

  if (!workspaceLocalActive) {
    return (
      <div className="lan-share-activity-inner">
        <header className="lan-share-header">
          <div className="lan-share-title-row">
            <span className="lan-share-title-icon" aria-hidden>
              <Wifi size={18} />
            </span>
            <h2 className="lan-share-title">{t(lanLocale('title'))}</h2>
          </div>
        </header>
        <div className="lan-share-empty" role="status">
          <p>{t(lanLocale('needsLocal'))}</p>
        </div>
      </div>
    );
  }

  const running = Boolean(status?.running);

  return (
    <div className="lan-share-activity-inner">
      <header className="lan-share-header">
        <div className="lan-share-header-top">
          <div className="lan-share-title-row">
            <span className="lan-share-title-icon" aria-hidden>
              <Wifi size={18} />
            </span>
            <h2 className="lan-share-title">{t(lanLocale('title'))}</h2>
            <span
              className={`lan-share-status ${running ? 'lan-share-status--on' : 'lan-share-status--off'}`}
            >
              {running
                ? `${t(lanLocale('statusRunning'))}${status?.port != null ? ` · :${status.port}` : ''}`
                : t(lanLocale('statusStopped'))}
            </span>
          </div>
        </div>
        <p className="lan-share-lead">{t(lanLocale('hint'))}</p>
        <p className="lan-share-footnote">{t(lanLocale('readOnlyNote'))}</p>
      </header>

      <div className="lan-share-toolbar">
        {running ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleStop()}
            className="pix-btn-secondary min-h-10 px-3 disabled:opacity-60"
          >
            <StopCircle size={14} aria-hidden />
            {t(lanLocale('stop'))}
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleStart()}
            className="pix-btn-primary min-h-10 px-3 disabled:opacity-60"
          >
            <Share2 size={14} aria-hidden />
            {t(lanLocale('start'))}
          </button>
        )}
        <button
          type="button"
          disabled={busy || !running}
          onClick={() => void handleRotate()}
          className="pix-btn-secondary min-h-10 px-3 disabled:opacity-60"
        >
          <RefreshCw size={14} aria-hidden />
          {t(lanLocale('rotateToken'))}
        </button>
        <span className="lan-share-toolbar-spacer" aria-hidden />
        <button
          type="button"
          className="pix-btn-secondary min-h-10 px-3"
          onClick={() => openTransferImport()}
        >
          <Archive size={14} aria-hidden />
          {t(lanLocale('importPick'))}
        </button>
      </div>

      {!running ? (
        <div className="lan-share-idle">
          <p className="lan-share-idle-title">{t(lanLocale('idleTitle'))}</p>
          <p className="lan-share-card-hint">{t(lanLocale('idleHint'))}</p>
        </div>
      ) : status ? (
        <div className="lan-share-grid">
          <section
            className="lan-share-card lan-share-qr-panel"
            aria-label={t(lanLocale('qrTitle'))}
          >
            <h3 className="lan-share-card-title">{t(lanLocale('qrTitle'))}</h3>
            <p className="lan-share-card-hint">{t(lanLocale('qrHint'))}</p>
            {status.urls.length === 0 ? (
              <p className="lan-share-card-hint">
                {t(lanLocale('noLanAddress'))}
              </p>
            ) : (
              <>
                {qrUrl ? (
                  <LanShareQrCode url={qrUrl} label={qrUrl} size={200} />
                ) : null}
                {status.urls.length > 1 ? (
                  <label className="lan-share-select-label">
                    <span>{t(lanLocale('qrSelectUrl'))}</span>
                    <select
                      className="lan-share-select"
                      value={qrUrl}
                      onChange={event => setSelectedUrl(event.target.value)}
                    >
                      {status.urls.map(url => (
                        <option key={url} value={url}>
                          {url}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                {qrUrl ? (
                  <button
                    type="button"
                    className="pix-link inline-flex items-center gap-1"
                    onClick={() => void copyText(qrUrl)}
                  >
                    <Copy size={14} aria-hidden />
                    {t(lanLocale('copy'))}
                  </button>
                ) : null}
              </>
            )}
          </section>

          <div className="lan-share-side">
            <section
              className="lan-share-card"
              aria-label={t(lanLocale('token'))}
            >
              {status.token ? (
                <div className="lan-share-meta-row">
                  <span className="lan-share-meta-label">
                    {t(lanLocale('token'))}
                  </span>
                  <code className="lan-share-token">{status.token}</code>
                  <button
                    type="button"
                    className="pix-link inline-flex items-center gap-1"
                    onClick={() => void copyText(status.token!)}
                  >
                    <Copy size={14} aria-hidden />
                    {t(lanLocale('copy'))}
                  </button>
                </div>
              ) : null}

              {status.urls.length > 0 ? (
                <div className="lan-share-url-block">
                  <h3 className="lan-share-card-title">
                    {t(lanLocale('urls'))}
                  </h3>
                  <ul className="lan-share-url-list">
                    {status.urls.map(url => (
                      <li key={url} className="lan-share-url-item">
                        <span className="lan-share-url-text">{url}</span>
                        <button
                          type="button"
                          className="pix-link inline-flex shrink-0 items-center gap-1"
                          onClick={() => void copyText(url)}
                        >
                          <Copy size={14} aria-hidden />
                          {t(lanLocale('copy'))}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>

            <section
              className="lan-share-card"
              aria-label={t(lanLocale('librarySyncTitle'))}
            >
              <h3 className="lan-share-card-title">
                {t(lanLocale('librarySyncTitle'))}
              </h3>
              <p className="lan-share-card-hint">
                {t(lanLocale('librarySyncHint'))}
              </p>
              <button
                type="button"
                disabled={busy || status.urls.length === 0}
                onClick={() => void handlePrepareLibrarySync()}
                className="pix-btn-primary min-h-10 px-3 disabled:opacity-60"
              >
                <Share2 size={14} aria-hidden />
                {t(lanLocale('librarySyncPrepare'))}
              </button>
              {matchedSyncDeepLink ? (
                <div className="lan-share-sync-ready">
                  {syncItemCount != null ? (
                    <p className="lan-share-card-hint">
                      {t(lanLocale('librarySyncReady'), {
                        count: syncItemCount,
                      })}
                    </p>
                  ) : null}
                  <LanShareQrCode
                    url={matchedSyncDeepLink}
                    label={matchedSyncDeepLink}
                    size={168}
                  />
                  <p className="lan-share-warn">
                    {t(lanLocale('librarySyncWarn'))}
                  </p>
                  <button
                    type="button"
                    className="pix-link inline-flex items-center gap-1"
                    onClick={() => void copyText(matchedSyncDeepLink)}
                  >
                    <Copy size={14} aria-hidden />
                    {t(lanLocale('copy'))}
                  </button>
                </div>
              ) : null}
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
};
