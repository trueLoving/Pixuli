import { X } from 'lucide-react';
import React, { useEffect, useId, useRef, useState } from 'react';
import './FolderNameDialog.css';

export function sanitizeFolderName(name: string): string {
  return name.trim().replace(/[/\\]/g, '_');
}

export type FolderNameDialogProps = {
  open: boolean;
  title: string;
  initialValue?: string;
  confirmLabel: string;
  cancelLabel: string;
  inputLabel: string;
  onClose: () => void;
  onSubmit: (name: string) => void | Promise<void>;
};

/** Electron / 部分 WebView 不支持 window.prompt，用应用内对话框替代。 */
export const FolderNameDialog: React.FC<FolderNameDialogProps> = ({
  open,
  title,
  initialValue = '',
  confirmLabel,
  cancelLabel,
  inputLabel,
  onClose,
  onSubmit,
}) => {
  const inputId = useId();
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(initialValue);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setValue(initialValue);
    setBusy(false);
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, initialValue]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const trimmed = sanitizeFolderName(value);
  const canSubmit = Boolean(trimmed) && !busy;

  return (
    <div className="folder-name-dialog-overlay" role="presentation">
      <div
        className="folder-name-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="folder-name-dialog-header">
          <h2 id={titleId} className="folder-name-dialog-title">
            {title}
          </h2>
          <button
            type="button"
            className="folder-name-dialog-close"
            onClick={onClose}
            aria-label={cancelLabel}
          >
            <X size={18} />
          </button>
        </div>
        <form
          className="folder-name-dialog-form"
          onSubmit={event => {
            event.preventDefault();
            if (!canSubmit) return;
            setBusy(true);
            void Promise.resolve(onSubmit(trimmed)).finally(() => {
              setBusy(false);
            });
          }}
        >
          <div className="folder-name-dialog-field">
            <label htmlFor={inputId}>{inputLabel}</label>
            <input
              ref={inputRef}
              id={inputId}
              type="text"
              value={value}
              autoComplete="off"
              onChange={event => setValue(event.target.value)}
            />
          </div>
          <div className="folder-name-dialog-actions">
            <button type="button" onClick={onClose} disabled={busy}>
              {cancelLabel}
            </button>
            <button type="submit" disabled={!canSubmit}>
              {confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
