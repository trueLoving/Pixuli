import { Copy, Image, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collectImageHostCopyText,
  isCopyableImageHostItem,
  loadImageHostItems,
  resolveImageHostCopyFailure,
  type ImageHostCopyFormat,
  type ImageHostItem,
  type ImageHostLinkState,
} from '../imageHostItems';
import { imageHostLocale } from '../locales/keys';
import { getImageHostPluginApp, requireImageHostPluginApp } from '../pluginApp';
import './ImageHostActivity.css';

function interpolate(
  template: string,
  params: Record<string, string | number>,
): string {
  return Object.entries(params).reduce(
    (text, [key, value]) => text.split(`{{${key}}}`).join(String(value)),
    template,
  );
}

function stateLabelKey(state: ImageHostLinkState): string {
  if (state === 'ready') return 'stateReady';
  if (state === 'need-connection') return 'stateNeedConnection';
  if (state === 'need-sync') return 'stateNeedSync';
  return 'stateUnavailable';
}

export function ImageHostActivityView({
  t,
}: {
  t: (key: string, params?: Record<string, string | number>) => string;
}) {
  const [items, setItems] = useState<ImageHostItem[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [hasWorkspace, setHasWorkspace] = useState(
    () =>
      getImageHostPluginApp()?.getWorkspaceSnapshot().workspaceLocalActive ??
      false,
  );

  const reload = useCallback(async () => {
    const app = requireImageHostPluginApp();
    const snapshot = app.getWorkspaceSnapshot();
    setHasWorkspace(snapshot.workspaceLocalActive);
    if (!snapshot.workspaceLocalActive) {
      setItems([]);
      setSelected(new Set());
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const next = await loadImageHostItems(app);
      setItems(next);
      setSelected(prev => {
        const keep = new Set<string>();
        for (const item of next) {
          if (prev.has(item.relativePath)) keep.add(item.relativePath);
        }
        return keep;
      });
    } catch (error) {
      console.error('Image host load failed:', error);
      app.showError(t(imageHostLocale('loadFailed')));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void reload();
    const app = requireImageHostPluginApp();
    return app.subscribeWorkspace(() => {
      void reload();
    });
  }, [reload]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(item =>
      `${item.name} ${item.relativePath}`.toLowerCase().includes(q),
    );
  }, [items, query]);

  const selectedItems = useMemo(
    () => items.filter(item => selected.has(item.relativePath)),
    [items, selected],
  );
  const readyCount = items.filter(isCopyableImageHostItem).length;

  const copyItems = useCallback(
    async (targets: ImageHostItem[], format: ImageHostCopyFormat) => {
      const app = requireImageHostPluginApp();
      const remote = app.getRemoteLinkSnapshot();
      const failure = resolveImageHostCopyFailure(targets, remote);
      if (failure !== 'ready') {
        const key =
          failure === 'need-select'
            ? 'needSelect'
            : failure === 'need-connection'
              ? 'needConnection'
              : failure === 'need-sync'
                ? 'needSync'
                : 'unavailable';
        app.showError(t(imageHostLocale(key)));
        return;
      }
      const lines = collectImageHostCopyText(targets, format);
      try {
        await app.copyText(lines.join('\n'));
        const successKey =
          format === 'markdown' ? 'copiedMarkdown' : 'copiedUrls';
        const base = interpolate(t(imageHostLocale(successKey)), {
          count: lines.length,
        });
        app.showSuccess(
          remote.privateRepo
            ? `${base} ${t(imageHostLocale('privateRepoNote'))}`
            : base,
        );
      } catch (error) {
        console.error('Image host copy failed:', error);
        app.showError(t(imageHostLocale('copyFailed')));
      }
    },
    [t],
  );

  const toggle = (relativePath: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(relativePath)) next.delete(relativePath);
      else next.add(relativePath);
      return next;
    });
  };

  return (
    <div className="image-host-activity">
      <div className="image-host-activity-inner">
        <header className="image-host-header">
          <div className="image-host-title-row">
            <span className="image-host-title-icon" aria-hidden>
              <Image size={18} />
            </span>
            <h2 className="image-host-title">{t(imageHostLocale('title'))}</h2>
          </div>
          <p className="image-host-lead">{t(imageHostLocale('hint'))}</p>
        </header>

        <section className="image-host-card">
          {!hasWorkspace ? (
            <p className="image-host-empty">
              {t(imageHostLocale('needsWorkspace'))}
            </p>
          ) : (
            <>
              <div className="image-host-toolbar">
                <input
                  className="image-host-search"
                  value={query}
                  onChange={event => setQuery(event.target.value)}
                  placeholder={t(imageHostLocale('search'))}
                  aria-label={t(imageHostLocale('search'))}
                />
                <button
                  type="button"
                  className="pix-btn-secondary min-h-10 px-3"
                  onClick={() => void reload()}
                  disabled={loading}
                >
                  <RefreshCw size={14} aria-hidden />
                  {t(imageHostLocale('refresh'))}
                </button>
                <button
                  type="button"
                  className="pix-btn-secondary min-h-10 px-3"
                  onClick={() =>
                    setSelected(
                      new Set(
                        items
                          .filter(isCopyableImageHostItem)
                          .map(item => item.relativePath),
                      ),
                    )
                  }
                  disabled={readyCount === 0}
                >
                  {t(imageHostLocale('selectAllReady'))}
                </button>
                <button
                  type="button"
                  className="pix-btn-secondary min-h-10 px-3"
                  onClick={() => setSelected(new Set())}
                  disabled={selected.size === 0}
                >
                  {t(imageHostLocale('clearSelection'))}
                </button>
                <button
                  type="button"
                  className="pix-btn-primary min-h-10 px-3"
                  onClick={() => void copyItems(selectedItems, 'url')}
                >
                  <Copy size={14} aria-hidden />
                  {t(imageHostLocale('copyUrls'))}
                </button>
                <button
                  type="button"
                  className="pix-btn-secondary min-h-10 px-3"
                  onClick={() => void copyItems(selectedItems, 'markdown')}
                >
                  <Copy size={14} aria-hidden />
                  {t(imageHostLocale('copyMarkdown'))}
                </button>
              </div>

              <p className="image-host-meta">
                {interpolate(t(imageHostLocale('count')), {
                  total: items.length,
                  ready: readyCount,
                })}
                {selected.size > 0
                  ? ` · ${interpolate(t(imageHostLocale('selected')), {
                      count: selected.size,
                    })}`
                  : ''}
              </p>

              {items.length === 0 && !loading ? (
                <p className="image-host-empty">
                  {t(imageHostLocale('empty'))}
                </p>
              ) : (
                <ul className="image-host-list">
                  {filtered.map(item => {
                    const copyable = isCopyableImageHostItem(item);
                    return (
                      <li key={item.relativePath} className="image-host-row">
                        <label className="image-host-row-main">
                          <input
                            type="checkbox"
                            checked={selected.has(item.relativePath)}
                            onChange={() => toggle(item.relativePath)}
                          />
                          <span className="image-host-row-text">
                            <p className="image-host-row-name">{item.name}</p>
                            <p className="image-host-row-path">
                              {item.relativePath}
                            </p>
                          </span>
                        </label>
                        <span
                          className={`image-host-badge image-host-badge--${item.linkState}`}
                        >
                          {t(imageHostLocale(stateLabelKey(item.linkState)))}
                        </span>
                        <div className="image-host-row-actions">
                          <button
                            type="button"
                            className="pix-btn-secondary min-h-10 px-3"
                            disabled={!copyable}
                            onClick={() => void copyItems([item], 'url')}
                          >
                            {t(imageHostLocale('copyUrlOne'))}
                          </button>
                          <button
                            type="button"
                            className="pix-btn-secondary min-h-10 px-3"
                            disabled={!copyable}
                            onClick={() => void copyItems([item], 'markdown')}
                          >
                            {t(imageHostLocale('copyMarkdownOne'))}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
