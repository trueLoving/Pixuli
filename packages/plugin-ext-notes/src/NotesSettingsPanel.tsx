import { useEffect, useMemo, useState, type ReactElement } from 'react';
import type { PluginApi } from '@pixuli/core/plugin-runtime';
import {
  WORKSPACE_ROOT_LABEL,
  formatRootInput,
  normalizeRoot,
  textKey,
} from './helpers';
import {
  applyNotesRoot,
  listNotesRootFolders,
  resolveNotesWorkspaceRoot,
} from './notesRoot';
import { ensureStyle } from './NotesView';

export function NotesSettingsPanel({
  t,
  api,
}: {
  t: (key: string) => string;
  api: PluginApi;
}): ReactElement {
  const [root, setRoot] = useState('');
  const [draft, setDraft] = useState(WORKSPACE_ROOT_LABEL);
  const [folders, setFolders] = useState<string[]>(['']);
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
          setDraft(WORKSPACE_ROOT_LABEL);
          setFolders(['']);
          setMessage(t(textKey('unavailable')));
        }
        return;
      }
      try {
        const nextRoot = await resolveNotesWorkspaceRoot(api.app);
        const nextFolders = await listNotesRootFolders(api.app, nextRoot);
        if (cancelled) return;
        setRoot(nextRoot);
        setDraft(formatRootInput(nextRoot));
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
    () => [
      ...new Set([
        WORKSPACE_ROOT_LABEL,
        draft,
        ...folders.map(formatRootInput),
      ]),
    ],
    [draft, folders],
  );

  async function onApply() {
    const next = normalizeRoot(draft);
    setBusy(true);
    setMessage('');
    try {
      const applied = await applyNotesRoot(api.app, next);
      const nextFolders = await listNotesRootFolders(api.app, applied);
      setRoot(applied);
      setDraft(formatRootInput(applied));
      setFolders(nextFolders);
      api.app.showSuccess(t(textKey('rootSaved')));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ext-notes-settings">
      <h3 className="ext-notes-settings-title">{t(textKey('folder'))}</h3>
      <p className="ext-notes-settings-hint">{t(textKey('folderHint'))}</p>
      {!workspaceReady ? (
        <p className="ext-notes-muted">{t(textKey('unavailable'))}</p>
      ) : (
        <>
          <div
            className="ext-notes-settings-list"
            role="radiogroup"
            aria-label={t(textKey('folder'))}
          >
            {folders.map(path => {
              const active = path === normalizeRoot(draft);
              return (
                <button
                  key={path || '/'}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={[
                    'ext-notes-sheet-option',
                    active ? 'ext-notes-sheet-option--active' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  disabled={busy}
                  onClick={() => setDraft(formatRootInput(path))}
                >
                  <span className="ext-notes-sheet-option-label">
                    {formatRootInput(path)}
                  </span>
                </button>
              );
            })}
          </div>
          <label className="ext-notes-settings-label" htmlFor="ext-notes-root">
            {t(textKey('folderCustom'))}
          </label>
          <div className="ext-notes-folder-row">
            <input
              id="ext-notes-root"
              list="ext-notes-settings-folder-options"
              value={draft}
              disabled={busy}
              placeholder={WORKSPACE_ROOT_LABEL}
              onChange={event => setDraft(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void onApply();
                }
              }}
            />
            <datalist id="ext-notes-settings-folder-options">
              {options.map(folder => (
                <option key={folder} value={folder} />
              ))}
            </datalist>
            <button
              type="button"
              className="ext-notes-action ext-notes-action--primary"
              disabled={busy || normalizeRoot(draft) === root}
              onClick={() => void onApply()}
            >
              {t(textKey('folderApply'))}
            </button>
          </div>
        </>
      )}
      {message ? <p className="ext-notes-settings-message">{message}</p> : null}
    </div>
  );
}
