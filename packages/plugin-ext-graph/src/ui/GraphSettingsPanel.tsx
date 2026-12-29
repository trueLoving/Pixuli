import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { graphLocale } from '../locales/keys';
import { normalizeGraphRoot } from '../graphRoot';
import { requireGraphPluginApi } from '../pluginApp';
import { ensureStyle } from '../styles';
import {
  applyGraphRoot,
  listGraphRootFolders,
  resolveGraphWorkspaceRoot,
} from '../graphWorkspaceRoot';

export function GraphSettingsPanel({
  t,
}: {
  t: (key: string) => string;
}): ReactElement {
  const api = requireGraphPluginApi();
  const [root, setRoot] = useState('');
  const [draft, setDraft] = useState('');
  const [folders, setFolders] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const workspaceReady = Boolean(
    api.app.getWorkspaceSnapshot?.()?.workspaceRootPath,
  );

  useEffect(() => {
    ensureStyle();
    let cancelled = false;
    const load = async () => {
      if (!api.app.getWorkspaceSnapshot?.()?.workspaceRootPath) {
        if (!cancelled) {
          setRoot('');
          setDraft('');
          setFolders([]);
          setMessage(t(graphLocale('unavailable')));
        }
        return;
      }
      try {
        const nextRoot = await resolveGraphWorkspaceRoot(api);
        const nextFolders = await listGraphRootFolders(api.app, nextRoot);
        if (cancelled) return;
        setRoot(nextRoot);
        setDraft(nextRoot);
        setFolders(nextFolders);
        setMessage('');
      } catch (err) {
        if (!cancelled) {
          setMessage(err instanceof Error ? err.message : String(err));
        }
      }
    };
    void load();
    const unsub = api.app.subscribeWorkspace?.(() => {
      void load();
    });
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [api, t]);

  const options = useMemo(
    () => [...new Set([draft, ...folders].filter(Boolean))],
    [draft, folders],
  );

  async function onApply() {
    const next = normalizeGraphRoot(draft);
    setBusy(true);
    setMessage('');
    try {
      const applied = await applyGraphRoot(api, next);
      const nextFolders = await listGraphRootFolders(api.app, applied);
      setRoot(applied);
      setDraft(applied);
      setFolders(nextFolders);
      api.app.showSuccess(t(graphLocale('rootSaved')));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="graph-settings">
      <h3 className="graph-settings-title">{t(graphLocale('root'))}</h3>
      <p className="graph-settings-hint">{t(graphLocale('rootHint'))}</p>
      {!workspaceReady ? (
        <p className="graph-activity-status">{t(graphLocale('unavailable'))}</p>
      ) : (
        <>
          <div
            className="graph-settings-list"
            role="radiogroup"
            aria-label={t(graphLocale('root'))}
          >
            {folders.map(path => {
              const active = path === normalizeGraphRoot(draft);
              return (
                <button
                  key={path}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={active ? 'is-active' : undefined}
                  disabled={busy}
                  onClick={() => setDraft(path)}
                >
                  {path}
                </button>
              );
            })}
          </div>
          <label className="graph-settings-label" htmlFor="ext-graph-root">
            {t(graphLocale('rootCustom'))}
          </label>
          <div className="graph-settings-row">
            <input
              id="ext-graph-root"
              list="ext-graph-settings-folder-options"
              value={draft}
              disabled={busy}
              placeholder={root}
              onChange={event => setDraft(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void onApply();
                }
              }}
            />
            <datalist id="ext-graph-settings-folder-options">
              {options.map(folder => (
                <option key={folder} value={folder} />
              ))}
            </datalist>
            <button
              type="button"
              disabled={busy || normalizeGraphRoot(draft) === root}
              onClick={() => void onApply()}
            >
              {t(graphLocale('rootApply'))}
            </button>
          </div>
        </>
      )}
      {message ? <p className="graph-settings-message">{message}</p> : null}
    </div>
  );
}
