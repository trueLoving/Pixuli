import type { AssetItem } from '@pixuli/core/types';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { loadDocumentText } from '../documentText';
import { mdLocale } from '../locales/keys';
import { MarkdownCrepeEditor } from './MarkdownCrepeEditor';
import './MarkdownEditorPanel.css';

export type MarkdownEditorWorkspace = {
  readFile: (path: string) => Promise<Uint8Array>;
  writeFile: (path: string, data: Uint8Array) => Promise<void>;
  isLocalAvailable: () => boolean;
};

export type MarkdownEditorPanelProps = {
  asset: AssetItem;
  src: string | null;
  localPath?: string | null;
  workspace: MarkdownEditorWorkspace;
  t: (key: string) => string;
  onClose: () => void;
  onSaved?: (result: { path: string }) => void;
};

export function MarkdownEditorPanel({
  asset,
  src,
  localPath = null,
  workspace,
  t,
  onClose,
  onSaved,
}: MarkdownEditorPanelProps) {
  const [draft, setDraft] = useState('');
  const [baseline, setBaseline] = useState('');
  const [editorKey, setEditorKey] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  /** 窄屏：保存进顶栏，避免底栏只剩一颗按钮 */
  const [narrowChrome, setNarrowChrome] = useState(false);
  const editorBootstrapped = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setNarrowChrome(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const path = localPath?.trim() || '';
  const canWrite = Boolean(path && workspace.isLocalAvailable());
  const dirty = draft !== baseline;

  const handleMarkdownChange = useCallback((markdown: string) => {
    setDraft(markdown);
    // Crepe 序列化可能与磁盘原文略有差异；首次回写视为基准，避免误标未保存
    if (!editorBootstrapped.current) {
      editorBootstrapped.current = true;
      setBaseline(markdown);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setSaveError(null);
    void loadDocumentText(localPath, src, {
      readFile: workspace.readFile,
      isLocalAvailable: workspace.isLocalAvailable,
    })
      .then(body => {
        if (cancelled) return;
        setDraft(body);
        setBaseline(body);
        editorBootstrapped.current = false;
        setEditorKey(key => key + 1);
        setStatus('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setDraft('');
        setBaseline('');
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [localPath, src, workspace.readFile, workspace.isLocalAvailable]);

  const requestClose = useCallback(() => {
    if (busy) return;
    if (dirty && !window.confirm(t(mdLocale('discardConfirm')))) {
      return;
    }
    onClose();
  }, [busy, dirty, onClose, t]);

  const handleSave = useCallback(async () => {
    if (!canWrite || !path || busy || status !== 'ready' || !dirty) return;
    setBusy(true);
    setSaveError(null);
    try {
      await workspace.writeFile(path, new TextEncoder().encode(draft));
      setBaseline(draft);
      onSaved?.({ path });
      // 保存后留在编辑会话，便于继续改列表/勾选
    } catch {
      setSaveError(t(mdLocale('saveFailed')));
    } finally {
      setBusy(false);
    }
  }, [busy, canWrite, dirty, draft, onSaved, path, status, t, workspace]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (fullscreen) {
          setFullscreen(false);
          return;
        }
        requestClose();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void handleSave();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen, handleSave, requestClose]);

  return (
    <div
      className={`markdown-editor-overlay${fullscreen ? ' is-fullscreen' : ''}`}
      role="presentation"
    >
      <div
        className={`markdown-editor-panel${fullscreen ? ' is-fullscreen' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="markdown-editor-title"
      >
        <header className="markdown-editor-header">
          <div className="markdown-editor-heading">
            <h2 id="markdown-editor-title" className="markdown-editor-title">
              {t(mdLocale('editorTitle'))}
            </h2>
            <p className="markdown-editor-filename" title={asset.name}>
              {asset.name}
              {dirty ? (
                <span className="markdown-editor-dirty">
                  {' '}
                  · {t(mdLocale('unsaved'))}
                </span>
              ) : null}
            </p>
          </div>
          <div className="markdown-editor-header-actions">
            {narrowChrome ? (
              <button
                type="button"
                className="markdown-editor-btn markdown-editor-btn--primary markdown-editor-header-save"
                onClick={() => void handleSave()}
                disabled={busy || !dirty || !canWrite || status !== 'ready'}
              >
                {busy ? t(mdLocale('saving')) : t('common.save')}
              </button>
            ) : null}
            {!narrowChrome ? (
              <button
                type="button"
                className="markdown-editor-icon-btn markdown-editor-fullscreen-btn"
                onClick={() => setFullscreen(value => !value)}
                aria-pressed={fullscreen}
                aria-label={
                  fullscreen
                    ? t(mdLocale('exitFullscreen'))
                    : t(mdLocale('enterFullscreen'))
                }
                title={
                  fullscreen
                    ? t(mdLocale('exitFullscreen'))
                    : t(mdLocale('enterFullscreen'))
                }
              >
                {fullscreen ? (
                  <svg
                    className="markdown-editor-icon"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      fill="currentColor"
                      d="M7 14H5v5h5v-2H7v-3zm12 0h-2v3h-3v2h5v-5zM7 5h3V3H5v5h2V5zm10 0v3h2V3h-5v2h3z"
                    />
                  </svg>
                ) : (
                  <svg
                    className="markdown-editor-icon"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      fill="currentColor"
                      d="M5 5h5v2H7v3H5V5zm14 0v5h-2V7h-3V5h5zM5 19v-5h2v3h3v2H5zm14 0h-5v-2h3v-3h2v5z"
                    />
                  </svg>
                )}
              </button>
            ) : null}
            <button
              type="button"
              className="markdown-editor-icon-btn"
              onClick={requestClose}
              disabled={busy}
              aria-label={t('common.cancel')}
              title={t('common.cancel')}
            >
              <svg
                className="markdown-editor-icon"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  fill="currentColor"
                  d="M18.3 5.71 12 12l6.3 6.29-1.41 1.42L10.59 13.4 4.3 19.71 2.89 18.3 9.17 12 2.89 5.71 4.3 4.29l6.29 6.3 6.29-6.3z"
                />
              </svg>
            </button>
          </div>
        </header>

        <div className="markdown-editor-body markdown-editor-body--live">
          {status === 'loading' ? (
            <p className="markdown-editor-status" role="status">
              {t(mdLocale('loading'))}
            </p>
          ) : null}
          {status === 'error' ? (
            <p className="markdown-editor-status" role="alert">
              {t(mdLocale('loadFailed'))}
            </p>
          ) : null}
          {status === 'ready' ? (
            <MarkdownCrepeEditor
              key={editorKey}
              defaultMarkdown={draft}
              onMarkdownChange={handleMarkdownChange}
              readonly={busy || !canWrite}
              placeholder={t(mdLocale('previewEmpty'))}
            />
          ) : null}
        </div>

        {saveError ? (
          <p className="markdown-editor-error" role="alert">
            {saveError}
          </p>
        ) : null}
        {!canWrite && status === 'ready' ? (
          <p className="markdown-editor-hint" role="status">
            {t(mdLocale('localOnly'))}
          </p>
        ) : null}

        {!narrowChrome ? (
          <footer className="markdown-editor-footer">
            <button
              type="button"
              className="markdown-editor-btn markdown-editor-btn--ghost markdown-editor-cancel-btn"
              onClick={requestClose}
              disabled={busy}
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className="markdown-editor-btn markdown-editor-btn--primary"
              onClick={() => void handleSave()}
              disabled={busy || !dirty || !canWrite || status !== 'ready'}
            >
              {busy ? t(mdLocale('saving')) : t('common.save')}
            </button>
          </footer>
        ) : null}
      </div>
    </div>
  );
}
