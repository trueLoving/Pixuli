import { useEffect, useId, useRef, useState, type ReactElement } from 'react';
import { formatRootInput, resolveCreateFolder, textKey } from './helpers';

export type CreateNoteSheetConfirm = {
  folder: string;
  title: string;
};

export type CreateNoteSheetProps = {
  open: boolean;
  narrow: boolean;
  /** 笔记根下可选目录（含根） */
  folders: string[];
  initialFolder: string;
  busy: boolean;
  t: (key: string) => string;
  title?: string;
  hint?: string;
  confirmLabel?: string;
  /** 新建时填写笔记标题 */
  showTitle?: boolean;
  initialTitle?: string;
  onClose: () => void;
  onConfirm: (payload: CreateNoteSheetConfirm) => void | Promise<void>;
};

export function CreateNoteSheet({
  open,
  narrow,
  folders,
  initialFolder,
  busy,
  t,
  title,
  hint,
  confirmLabel,
  showTitle = false,
  initialTitle = '',
  onClose,
  onConfirm,
}: CreateNoteSheetProps): ReactElement | null {
  const titleId = useId();
  const noteTitleId = useId();
  const childId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const [folder, setFolder] = useState(initialFolder);
  const [childName, setChildName] = useState('');
  const [noteTitle, setNoteTitle] = useState(initialTitle);

  useEffect(() => {
    if (!open) return;
    setFolder(initialFolder);
    setChildName('');
    setNoteTitle(initialTitle);
    const timer = window.setTimeout(() => {
      if (showTitle) {
        titleInputRef.current?.focus();
        titleInputRef.current?.select();
        return;
      }
      const selected = listRef.current?.querySelector<HTMLButtonElement>(
        '[aria-checked="true"]',
      );
      selected?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, initialFolder, initialTitle, showTitle]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const target = resolveCreateFolder(folder, childName);
  const canSubmit = !busy;

  const submit = () => {
    void onConfirm({ folder: target, title: noteTitle });
  };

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
        className={['ext-notes-sheet', narrow ? 'ext-notes-sheet--narrow' : '']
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
            {title ?? t(textKey('createTitle'))}
          </h2>
          <button
            type="button"
            className="ext-notes-action"
            onClick={onClose}
            disabled={busy}
          >
            {t(textKey('cancel'))}
          </button>
        </div>
        <p className="ext-notes-sheet-hint">
          {hint ?? t(textKey('createHint'))}
        </p>
        {showTitle ? (
          <div className="ext-notes-sheet-field">
            <label htmlFor={noteTitleId}>{t(textKey('createNoteTitle'))}</label>
            <input
              ref={titleInputRef}
              id={noteTitleId}
              type="text"
              value={noteTitle}
              autoComplete="off"
              disabled={busy}
              placeholder={t(textKey('createNoteTitlePlaceholder'))}
              onChange={event => setNoteTitle(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  if (canSubmit) submit();
                }
              }}
            />
          </div>
        ) : null}
        <div
          ref={listRef}
          className="ext-notes-sheet-list"
          role="radiogroup"
          aria-label={t(textKey('createFolder'))}
        >
          {folders.map(path => {
            const active = path === folder;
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
                onClick={() => setFolder(path)}
              >
                <span className="ext-notes-sheet-option-label">
                  {formatRootInput(path)}
                </span>
              </button>
            );
          })}
        </div>
        <div className="ext-notes-sheet-field">
          <label htmlFor={childId}>{t(textKey('createChild'))}</label>
          <input
            id={childId}
            type="text"
            value={childName}
            autoComplete="off"
            disabled={busy}
            placeholder={t(textKey('createChildPlaceholder'))}
            onChange={event => setChildName(event.target.value)}
          />
        </div>
        <p className="ext-notes-sheet-target">
          {t(textKey('createTarget'))}: {formatRootInput(target)}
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
            className="ext-notes-action ext-notes-action--primary"
            disabled={!canSubmit}
            onClick={submit}
          >
            {confirmLabel ?? t(textKey('createConfirm'))}
          </button>
        </div>
      </div>
    </div>
  );
}
