import { useEffect, useId, useRef, type ReactElement } from 'react';
import { textKey } from './helpers';

export function NoteActionsSheet({
  title,
  narrow,
  bookmarked,
  busy,
  bookmarksReady,
  t,
  onClose,
  onToggleBookmark,
  onCopy,
  onMove,
  onDelete,
}: {
  title: string;
  narrow: boolean;
  bookmarked: boolean;
  busy: boolean;
  bookmarksReady: boolean;
  t: (key: string) => string;
  onClose: () => void;
  onToggleBookmark: () => void;
  onCopy: () => void;
  onMove: () => void;
  onDelete: () => void;
}): ReactElement {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    dialogRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
      } else if (event.key === 'Tab') {
        const buttons = Array.from(
          dialogRef.current?.querySelectorAll<HTMLButtonElement>(
            'button:not(:disabled)',
          ) ?? [],
        );
        if (buttons.length === 0) return;
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (
          event.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === dialogRef.current)
        ) {
          event.preventDefault();
          last.focus();
        } else if (
          !event.shiftKey &&
          (document.activeElement === last ||
            document.activeElement === dialogRef.current)
        ) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  const actions = [
    {
      key: bookmarked ? 'unbookmark' : 'bookmark',
      run: onToggleBookmark,
      disabled: busy || !bookmarksReady,
    },
    { key: 'copy', run: onCopy, disabled: busy },
    { key: 'move', run: onMove, disabled: busy },
    { key: 'delete', run: onDelete, disabled: busy },
  ];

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
        ref={dialogRef}
        tabIndex={-1}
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
        <div className="ext-notes-sheet-list">
          {actions.map(action => (
            <button
              key={action.key}
              type="button"
              className={[
                'ext-notes-sheet-option',
                action.key === 'delete' ? 'ext-notes-sheet-option--danger' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              disabled={action.disabled}
              onClick={() => {
                onClose();
                action.run();
              }}
            >
              {t(textKey(action.key))}
            </button>
          ))}
        </div>
        <div className="ext-notes-sheet-actions">
          <button type="button" className="ext-notes-action" onClick={onClose}>
            {t(textKey('cancel'))}
          </button>
        </div>
      </div>
    </div>
  );
}
