import { ChevronDown, ChevronUp } from 'lucide-react';
import React, { useLayoutEffect, useRef } from 'react';
import { useActivityBarStore } from '@/layouts/activityBarStore';
import { useResolvedActivityBar } from '@/layouts/useResolvedActivityBar';
import { isActivityBarPinned } from '@/layouts/activityBarPrefs';
import { useActivityViews } from '@/plugins/useActivityViews';
import './SettingsActivityBarPanel.css';

const LABEL_KEYS: Record<string, string> = {
  library: 'sidebar.library',
  sync: 'sidebar.sync',
  keyboard: 'sidebar.keyboardShortcuts',
  workspaces: 'workspace.manageExplorer',
  settings: 'settings.title',
};

export function SettingsActivityBarPanel({
  t,
}: {
  t: (key: string) => string;
}) {
  const { entries } = useResolvedActivityBar();
  const views = useActivityViews();
  const move = useActivityBarStore(state => state.move);
  const setVisible = useActivityBarStore(state => state.setVisible);
  const listRef = useRef<HTMLUListElement>(null);
  const prevTops = useRef<Map<string, number>>(new Map());

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const reduceMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    const rows = [...list.querySelectorAll<HTMLElement>('[data-activity-id]')];
    for (const row of rows) {
      row.style.transition = 'none';
      row.style.transform = 'none';
    }
    const nextTops = new Map<string, number>();
    for (const row of rows) {
      const id = row.dataset.activityId;
      if (!id) continue;
      const top = row.getBoundingClientRect().top;
      const previous = prevTops.current.get(id);
      if (!reduceMotion && previous !== undefined && previous !== top) {
        const delta = previous - top;
        row.style.transform = `translateY(${delta}px)`;
        requestAnimationFrame(() => {
          row.style.transition = 'transform 180ms ease';
          row.style.transform = '';
        });
      }
      nextTops.set(id, top);
    }
    prevTops.current = nextTops;
  }, [entries]);

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-base font-semibold text-gray-900">
          {t('settings.activityBarTitle')}
        </h3>
        <p className="mt-1 text-sm text-gray-500">
          {t('settings.activityBarHint')}
        </p>
      </div>
      <ul
        ref={listRef}
        className="activity-order-list divide-y divide-gray-200 rounded-lg border border-gray-200"
      >
        {entries.map((entry, index) => {
          const labelKey =
            LABEL_KEYS[entry.id] ??
            views.find(view => view.id === entry.id)?.labelKey ??
            entry.id;
          const label = t(labelKey);
          const pinned = isActivityBarPinned(entry.id);
          return (
            <li
              key={entry.id}
              data-activity-id={entry.id}
              className="activity-order-row flex min-h-11 items-center gap-3 px-3 py-1"
            >
              <input
                type="checkbox"
                className="h-4 w-4 shrink-0"
                checked={entry.visible}
                disabled={pinned}
                aria-label={t('settings.activityBarShow').replace(
                  '{name}',
                  label,
                )}
                onChange={event => setVisible(entry.id, event.target.checked)}
              />
              <span className="min-w-0 flex-1 truncate text-sm text-gray-800">
                {label}
              </span>
              <div className="flex shrink-0 items-center">
                <button
                  type="button"
                  className="activity-order-btn"
                  aria-label={t('settings.activityBarMoveUp').replace(
                    '{name}',
                    label,
                  )}
                  disabled={index === 0}
                  onClick={() => move(entry.id, -1)}
                >
                  <ChevronUp size={16} aria-hidden />
                </button>
                <button
                  type="button"
                  className="activity-order-btn"
                  aria-label={t('settings.activityBarMoveDown').replace(
                    '{name}',
                    label,
                  )}
                  disabled={index === entries.length - 1}
                  onClick={() => move(entry.id, 1)}
                >
                  <ChevronDown size={16} aria-hidden />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
