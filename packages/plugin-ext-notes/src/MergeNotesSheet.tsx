import { useEffect, useId, useMemo, useState, type ReactElement } from 'react';
import { formatRootInput, textKey } from './helpers';
import {
  collectMergeSources,
  defaultMergeTargetFolder,
  defaultMergeTitle,
  filesInFolder,
  latestMonthFromPaths,
  parseMonth,
} from './notesMerge';

export type MergeNotesSheetConfirm = {
  sourceFolder: string;
  targetFolder: string;
  month: string;
  title: string;
};

export function MergeNotesSheet({
  open,
  narrow,
  folders,
  notePaths,
  initialSource,
  busy,
  t,
  onClose,
  onConfirm,
}: {
  open: boolean;
  narrow: boolean;
  folders: string[];
  notePaths: string[];
  initialSource: string;
  busy: boolean;
  t: (key: string) => string;
  onClose: () => void;
  onConfirm: (payload: MergeNotesSheetConfirm) => void | Promise<void>;
}): ReactElement | null {
  const titleId = useId();
  const sourceId = useId();
  const targetId = useId();
  const monthId = useId();
  const nameId = useId();
  const [sourceFolder, setSourceFolder] = useState(initialSource);
  const [targetFolder, setTargetFolder] = useState(initialSource);
  const [month, setMonth] = useState('');
  const [title, setTitle] = useState('');

  useEffect(() => {
    if (!open) return;
    setSourceFolder(initialSource);
    const nextMonth = latestMonthFromPaths(
      filesInFolder(notePaths, initialSource),
    );
    setMonth(nextMonth ?? '');
    setTitle(defaultMergeTitle(initialSource, nextMonth));
    setTargetFolder(defaultMergeTargetFolder(initialSource, folders));
  }, [folders, initialSource, notePaths, open]);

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

  const monthValue = parseMonth(month);
  const monthInvalid = Boolean(month.trim()) && !monthValue;
  const sources = useMemo(
    () => collectMergeSources(notePaths, sourceFolder, monthValue),
    [monthValue, notePaths, sourceFolder],
  );

  if (!open) return null;

  const canSubmit =
    !busy && sources.length > 0 && !monthInvalid && Boolean(title.trim());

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
            {t(textKey('mergeTitle'))}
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
        <p className="ext-notes-sheet-hint">{t(textKey('mergeHint'))}</p>
        <div className="ext-notes-sheet-field">
          <label htmlFor={sourceId}>{t(textKey('mergeSource'))}</label>
          <select
            id={sourceId}
            value={sourceFolder}
            disabled={busy}
            onChange={event => {
              const path = event.target.value;
              setSourceFolder(path);
              const nextMonth = latestMonthFromPaths(
                filesInFolder(notePaths, path),
              );
              setMonth(nextMonth ?? '');
              setTitle(defaultMergeTitle(path, nextMonth));
              setTargetFolder(defaultMergeTargetFolder(path, folders));
            }}
          >
            {folders.map(path => (
              <option key={`source-${path || '/'}`} value={path}>
                {formatRootInput(path)}
              </option>
            ))}
          </select>
        </div>
        <div className="ext-notes-sheet-field">
          <label htmlFor={monthId}>{t(textKey('mergeMonth'))}</label>
          <input
            id={monthId}
            type="text"
            value={month}
            autoComplete="off"
            disabled={busy}
            placeholder="YYYY-MM"
            onChange={event => {
              const next = event.target.value;
              setMonth(next);
              if (parseMonth(next) || !next.trim()) {
                setTitle(defaultMergeTitle(sourceFolder, next));
              }
            }}
          />
        </div>
        <div className="ext-notes-sheet-field">
          <label htmlFor={targetId}>{t(textKey('mergeTarget'))}</label>
          <select
            id={targetId}
            value={targetFolder}
            disabled={busy}
            onChange={event => setTargetFolder(event.target.value)}
          >
            {folders.map(path => (
              <option key={`target-${path || '/'}`} value={path}>
                {formatRootInput(path)}
              </option>
            ))}
          </select>
        </div>
        <div className="ext-notes-sheet-field">
          <label htmlFor={nameId}>{t(textKey('mergeOutput'))}</label>
          <input
            id={nameId}
            type="text"
            value={title}
            autoComplete="off"
            disabled={busy}
            onChange={event => setTitle(event.target.value)}
          />
        </div>
        <p className="ext-notes-sheet-target">
          {monthInvalid
            ? t(textKey('mergeMonthInvalid'))
            : t(textKey('mergeCount')).replace(
                '{count}',
                String(sources.length),
              )}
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
            onClick={() =>
              void onConfirm({
                sourceFolder,
                targetFolder,
                month: monthValue ?? '',
                title: title.trim(),
              })
            }
          >
            {t(textKey('mergeConfirm'))}
          </button>
        </div>
      </div>
    </div>
  );
}
