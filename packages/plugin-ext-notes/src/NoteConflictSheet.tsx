import { useEffect, useId, useMemo, useRef, type ReactElement } from 'react';
import { textKey } from './helpers';
import { diffNoteLines } from './notesDiff';

export type NoteConflictComparison = {
  originalPath: string;
  copyPath: string;
  original: string | null;
  copy: string;
};

export function NoteConflictSheet({
  comparison,
  narrow,
  t,
  onClose,
  onOpenOriginal,
  onOpenCopy,
}: {
  comparison: NoteConflictComparison;
  narrow: boolean;
  t: (key: string) => string;
  onClose: () => void;
  onOpenOriginal: () => void;
  onOpenCopy: () => void;
}): ReactElement {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const lines = useMemo(
    () => diffNoteLines(comparison.original ?? '', comparison.copy),
    [comparison],
  );

  useEffect(() => {
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  return (
    <div
      className={[
        'ext-notes-sheet-overlay',
        narrow ? 'ext-notes-sheet-overlay--narrow' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      role="presentation"
      onClick={onClose}
    >
      <div
        className={[
          'ext-notes-sheet',
          'ext-notes-conflict-sheet',
          narrow ? 'ext-notes-sheet--narrow' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={event => event.stopPropagation()}
      >
        <div className="ext-notes-sheet-header">
          <h2 id={titleId} className="ext-notes-sheet-title">
            {t(textKey('compareConflict'))}
          </h2>
        </div>
        <div className="ext-notes-conflict-legend">
          <span className="ext-notes-diff--removed">
            − {t(textKey('conflictOriginal'))}: {comparison.originalPath}
          </span>
          <span className="ext-notes-diff--added">
            + {t(textKey('conflictCopy'))}: {comparison.copyPath}
          </span>
        </div>
        {comparison.original === null ? (
          <p className="ext-notes-sheet-hint">
            {t(textKey('conflictOriginalMissing'))}
          </p>
        ) : null}
        <div className="ext-notes-diff" tabIndex={0}>
          {lines.map((line, index) => (
            <div
              key={index}
              className={`ext-notes-diff-line ext-notes-diff--${line.type}`}
            >
              <span className="ext-notes-diff-sign" aria-hidden="true">
                {line.type === 'removed'
                  ? '−'
                  : line.type === 'added'
                    ? '+'
                    : ' '}
              </span>
              <span>{line.text || ' '}</span>
            </div>
          ))}
        </div>
        <div className="ext-notes-sheet-actions ext-notes-conflict-actions">
          <button
            ref={closeRef}
            type="button"
            className="ext-notes-action"
            onClick={onClose}
          >
            {t(textKey('close'))}
          </button>
          <button
            type="button"
            className="ext-notes-action"
            disabled={comparison.original === null}
            onClick={onOpenOriginal}
          >
            {t(textKey('openConflictOriginal'))}
          </button>
          <button
            type="button"
            className="ext-notes-action ext-notes-action--primary"
            onClick={onOpenCopy}
          >
            {t(textKey('openConflictCopy'))}
          </button>
        </div>
      </div>
    </div>
  );
}
