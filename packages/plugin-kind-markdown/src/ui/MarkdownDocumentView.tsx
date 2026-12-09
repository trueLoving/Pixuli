import React, { useEffect, useState } from 'react';
import { loadDocumentText, type DocumentReadFile } from '../documentText';
import { MarkdownCrepeEditor } from './MarkdownCrepeEditor';
import './MarkdownDocumentView.css';

export type MarkdownDocumentViewProps = {
  src: string | null;
  localPath?: string | null;
  readFile?: DocumentReadFile;
  isLocalAvailable?: () => boolean;
  className?: string;
  variant?: 'modal' | 'inspector';
  emptyLabel?: string;
  loadingLabel?: string;
  errorLabel?: string;
  /** inspector 不渲染正文时的占位说明 */
  inspectorHintLabel?: string;
};

export function MarkdownDocumentView({
  src,
  localPath = null,
  readFile,
  isLocalAvailable,
  className,
  variant = 'modal',
  emptyLabel = '—',
  loadingLabel = '…',
  errorLabel = '—',
  inspectorHintLabel = 'Markdown',
}: MarkdownDocumentViewProps) {
  const [text, setText] = useState<string | null>(null);
  const [viewKey, setViewKey] = useState(0);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    'idle',
  );

  const hasSource = Boolean(localPath?.trim() || src);
  const skipContent = variant === 'inspector';

  useEffect(() => {
    if (skipContent) {
      setText(null);
      setStatus('idle');
      return;
    }

    if (!hasSource) {
      setText(null);
      setStatus('idle');
      return;
    }

    let cancelled = false;
    setStatus('loading');
    setText(null);

    void loadDocumentText(localPath, src, { readFile, isLocalAvailable })
      .then(body => {
        if (cancelled) return;
        setText(body);
        setViewKey(key => key + 1);
        setStatus('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setText(null);
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [skipContent, hasSource, localPath, src, readFile, isLocalAvailable]);

  const rootClass = [
    'markdown-document-view',
    `markdown-document-view--${variant}`,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if (skipContent) {
    return (
      <div className={rootClass}>
        <div className="markdown-document-view-inspector-card">
          <span className="markdown-document-view-inspector-badge">MD</span>
          <p className="markdown-document-view-inspector-hint">
            {inspectorHintLabel}
          </p>
        </div>
      </div>
    );
  }

  if (!hasSource || status === 'idle') {
    return (
      <div className={rootClass} aria-hidden>
        <p className="markdown-document-view-status">{emptyLabel}</p>
      </div>
    );
  }

  if (status === 'loading') {
    return (
      <div className={rootClass} role="status">
        <p className="markdown-document-view-status">{loadingLabel}</p>
      </div>
    );
  }

  if (status === 'error' || text === null) {
    return (
      <div className={rootClass} role="alert">
        <p className="markdown-document-view-status">{errorLabel}</p>
      </div>
    );
  }

  return (
    <div className={rootClass}>
      <MarkdownCrepeEditor
        key={viewKey}
        defaultMarkdown={text}
        surface="preview"
        readonly
        className={`markdown-document-view-crepe markdown-document-view-crepe--${variant}`}
      />
    </div>
  );
}
