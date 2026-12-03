import type { AssetItem } from '@pixuli/core/types';
import React, { useCallback, useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { loadDocumentText } from '../documentText';
import './MarkdownDocumentView.css';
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

type EditorMode = 'source' | 'preview' | 'split';

const MODE_TABS = [
  ['source', 'image.markdown.modeSource'],
  ['preview', 'image.markdown.modePreview'],
  ['split', 'image.markdown.modeSplit'],
] as const;

export function MarkdownEditorPanel({
  asset,
  src,
  localPath = null,
  workspace,
  t,
  onClose,
  onSaved,
}: MarkdownEditorPanelProps) {
  const [mode, setMode] = useState<EditorMode>('split');
  const [draft, setDraft] = useState('');
  const [baseline, setBaseline] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const path = localPath?.trim() || '';
  const canWrite = Boolean(path && workspace.isLocalAvailable());
  const dirty = draft !== baseline;
  const showSource = mode === 'source' || mode === 'split';
  const showPreview = mode === 'preview' || mode === 'split';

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
    if (dirty && !window.confirm(t('image.markdown.discardConfirm'))) {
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
    } catch {
      setSaveError(t('image.markdown.saveFailed'));
    } finally {
      setBusy(false);
    }
  }, [busy, canWrite, dirty, draft, onSaved, path, status, t, workspace]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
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
  }, [handleSave, requestClose]);

  return (
    <div className="markdown-editor-overlay" role="presentation">
      <div
        className="markdown-editor-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="markdown-editor-title"
      >
        <header className="markdown-editor-header">
          <div className="markdown-editor-heading">
            <h2 id="markdown-editor-title" className="markdown-editor-title">
              {t('image.markdown.editorTitle')}
            </h2>
            <p className="markdown-editor-filename" title={asset.name}>
              {asset.name}
              {dirty ? (
                <span className="markdown-editor-dirty">
                  {' '}
                  · {t('image.markdown.unsaved')}
                </span>
              ) : null}
            </p>
          </div>
          <button
            type="button"
            className="markdown-editor-close"
            onClick={requestClose}
            disabled={busy}
            aria-label={t('common.cancel')}
          >
            ×
          </button>
        </header>

        <div className="markdown-editor-modes" role="tablist">
          {MODE_TABS.map(([id, labelKey]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              className={`markdown-editor-mode${mode === id ? ' is-active' : ''}`}
              onClick={() => setMode(id)}
              disabled={busy || status !== 'ready'}
            >
              {t(labelKey)}
            </button>
          ))}
        </div>

        <div className={`markdown-editor-body markdown-editor-body--${mode}`}>
          {status === 'loading' ? (
            <p className="markdown-editor-status" role="status">
              {t('image.markdown.loading')}
            </p>
          ) : null}
          {status === 'error' ? (
            <p className="markdown-editor-status" role="alert">
              {t('image.markdown.loadFailed')}
            </p>
          ) : null}
          {status === 'ready' && showSource ? (
            <label className="markdown-editor-source">
              <span className="markdown-editor-sr-only">
                {t('image.markdown.modeSource')}
              </span>
              <textarea
                className="markdown-editor-textarea"
                value={draft}
                onChange={event => setDraft(event.target.value)}
                spellCheck={false}
                disabled={busy || !canWrite}
              />
            </label>
          ) : null}
          {status === 'ready' && showPreview ? (
            <div className="markdown-editor-preview markdown-document-view">
              <article className="markdown-document-view-body">
                {draft.trim() ? (
                  <ReactMarkdown>{draft}</ReactMarkdown>
                ) : (
                  <p className="markdown-editor-status">
                    {t('image.markdown.previewEmpty')}
                  </p>
                )}
              </article>
            </div>
          ) : null}
        </div>

        {saveError ? (
          <p className="markdown-editor-error" role="alert">
            {saveError}
          </p>
        ) : null}
        {!canWrite && status === 'ready' ? (
          <p className="markdown-editor-hint" role="status">
            {t('image.markdown.localOnly')}
          </p>
        ) : null}

        <footer className="markdown-editor-footer">
          <button
            type="button"
            className="markdown-editor-btn markdown-editor-btn--ghost"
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
            {busy ? t('image.markdown.saving') : t('common.save')}
          </button>
        </footer>
      </div>
    </div>
  );
}
