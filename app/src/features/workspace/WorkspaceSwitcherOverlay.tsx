import React, { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '@/i18n/useI18n';
import { useWorkspaceSessionStore } from '@/features/workspace/workspaceSessionStore';
import { useWorkspaceSwitcherStore } from '@/features/workspace/workspaceSwitcherStore';
import './WorkspaceSwitcherOverlay.css';

export const WorkspaceSwitcherOverlay: React.FC = () => {
  const { t } = useI18n();
  const open = useWorkspaceSwitcherStore(state => state.open);
  const highlightIndex = useWorkspaceSwitcherStore(
    state => state.highlightIndex,
  );
  const sessionIds = useWorkspaceSwitcherStore(state => state.sessionIds);
  const moveHighlight = useWorkspaceSwitcherStore(state => state.moveHighlight);
  const setHighlightIndex = useWorkspaceSwitcherStore(
    state => state.setHighlightIndex,
  );
  const cancel = useWorkspaceSwitcherStore(state => state.cancel);
  const confirm = useWorkspaceSwitcherStore(state => state.confirm);
  const sessions = useWorkspaceSessionStore(state => state.sessions);
  const activeSessionId = useWorkspaceSessionStore(
    state => state.activeSessionId,
  );
  const stageRef = useRef<HTMLDivElement>(null);

  const items = useMemo(() => {
    return sessionIds
      .map(id => sessions.find(session => session.id === id))
      .filter((session): session is NonNullable<typeof session> =>
        Boolean(session),
      );
  }, [sessionIds, sessions]);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      stageRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        cancel();
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        event.stopPropagation();
        void confirm();
        return;
      }
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        event.preventDefault();
        event.stopPropagation();
        moveHighlight(1);
        return;
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        event.preventDefault();
        event.stopPropagation();
        moveHighlight(-1);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, cancel, confirm, moveHighlight]);

  if (!open || items.length === 0) {
    return null;
  }

  const count = items.length;
  const stageClass =
    count <= 2
      ? 'is-few'
      : count <= 4
        ? 'is-grid-2'
        : count <= 6
          ? 'is-grid-3'
          : 'is-grid-4';

  return createPortal(
    <div
      className="workspace-switcher-overlay"
      role="presentation"
      onClick={() => cancel()}
    >
      <div className="workspace-switcher-veil" aria-hidden />

      <div
        ref={stageRef}
        tabIndex={-1}
        className={`workspace-switcher-stage ${stageClass}`}
        role="listbox"
        aria-label={t('workspace.switcherTitle')}
        aria-activedescendant={
          items[highlightIndex]
            ? `workspace-switcher-${items[highlightIndex].id}`
            : undefined
        }
        onClick={event => event.stopPropagation()}
      >
        <header className="workspace-switcher-header">
          <h2 className="workspace-switcher-title">
            {t('workspace.switcherTitle')}
          </h2>
          <p className="workspace-switcher-hint">
            {t('workspace.switcherHint')}
          </p>
        </header>

        <div className="workspace-switcher-windows">
          {items.map((session, index) => {
            const selected = index === highlightIndex;
            const isCurrent = session.id === activeSessionId;
            const pathLabel =
              session.absolutePath ||
              session.rootPath ||
              session.folderLabel ||
              '';
            return (
              <button
                key={session.id}
                id={`workspace-switcher-${session.id}`}
                type="button"
                role="option"
                aria-selected={selected}
                className={`workspace-switcher-window${selected ? ' is-active' : ''}${isCurrent ? ' is-current' : ''}`}
                title={pathLabel}
                onClick={() => {
                  void confirm(session.id);
                }}
                onMouseEnter={() => setHighlightIndex(index)}
              >
                <span className="workspace-switcher-window-frame">
                  <span
                    className="workspace-switcher-window-chrome"
                    aria-hidden
                  >
                    <span className="workspace-switcher-traffic">
                      <i />
                      <i />
                      <i />
                    </span>
                    <span className="workspace-switcher-window-chrome-title">
                      {session.title || t('workspace.unnamed')}
                    </span>
                  </span>
                  <span className="workspace-switcher-window-body">
                    <span className="workspace-switcher-window-preview">
                      <span className="workspace-switcher-window-preview-bar" />
                      <span className="workspace-switcher-window-preview-grid">
                        <span />
                        <span />
                        <span />
                        <span />
                      </span>
                    </span>
                  </span>
                </span>
                <span className="workspace-switcher-window-meta">
                  <span className="workspace-switcher-window-name">
                    {session.title || t('workspace.unnamed')}
                  </span>
                  {pathLabel ? (
                    <span className="workspace-switcher-window-path">
                      {pathLabel}
                    </span>
                  ) : null}
                  {isCurrent ? (
                    <span className="workspace-switcher-window-badge">
                      {t('workspace.currentBadge')}
                    </span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body,
  );
};
