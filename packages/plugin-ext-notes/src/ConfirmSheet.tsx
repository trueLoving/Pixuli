import { useEffect, useId, type ReactElement } from 'react';
import { textKey } from './helpers';

export type ConfirmSheetProps = {
  open: boolean;
  narrow: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  busy?: boolean;
  danger?: boolean;
  t: (key: string) => string;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
};

export function ConfirmSheet({
  open,
  narrow,
  title,
  message,
  confirmLabel,
  busy = false,
  danger = false,
  t,
  onClose,
  onConfirm,
}: ConfirmSheetProps): ReactElement | null {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!busy) onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  return (
    <div
      className={[
        'ext-notes-sheet-overlay',
        narrow ? 'ext-notes-sheet-overlay--narrow' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      role="presentation"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        className={[
          'ext-notes-sheet',
          'ext-notes-sheet--compact',
          narrow ? 'ext-notes-sheet--narrow' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={event => event.stopPropagation()}
      >
        {narrow ? (
          <div className="ext-notes-sheet-handle" aria-hidden="true" />
        ) : null}
        <div className="ext-notes-sheet-header">
          <h2 id={titleId} className="ext-notes-sheet-title">
            {title}
          </h2>
        </div>
        <p className="ext-notes-sheet-hint ext-notes-sheet-message">
          {message}
        </p>
        <div className="ext-notes-sheet-actions">
          <button
            type="button"
            className="ext-notes-action"
            disabled={busy}
            onClick={onClose}
          >
            {t(textKey('cancel'))}
          </button>
          <button
            type="button"
            className={[
              'ext-notes-action',
              danger ? 'ext-notes-action--danger' : 'ext-notes-action--primary',
            ].join(' ')}
            disabled={busy}
            onClick={() => void onConfirm()}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
