import { Keyboard, X } from 'lucide-react';
import React, { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { keyboardManager, SHORTCUT_CATEGORIES, useEscapeKey } from '@/ui';
import { useI18n } from '@/i18n/useI18n';
import { useUIStore } from '@/stores/uiStore';
import { buildShortcutHelpRows } from './formatShortcutLabel';
import './KeyboardHelpOverlay.css';

const CATEGORY_I18N: Record<string, string> = {
  [SHORTCUT_CATEGORIES.GENERAL]: 'keyboard.categories.general',
  [SHORTCUT_CATEGORIES.NAVIGATION]: 'keyboard.categories.navigation',
  [SHORTCUT_CATEGORIES.MODAL]: 'keyboard.categories.modal',
  [SHORTCUT_CATEGORIES.IMAGE_BROWSER]: 'keyboard.categories.browsing',
  [SHORTCUT_CATEGORIES.IMAGE_EDIT]: 'keyboard.categories.features',
  [SHORTCUT_CATEGORIES.SEARCH]: 'keyboard.categories.search',
  [SHORTCUT_CATEGORIES.HELP]: 'keyboard.categories.help',
};

const CATEGORY_ORDER = [
  SHORTCUT_CATEGORIES.GENERAL,
  SHORTCUT_CATEGORIES.NAVIGATION,
  SHORTCUT_CATEGORIES.SEARCH,
  SHORTCUT_CATEGORIES.IMAGE_BROWSER,
  SHORTCUT_CATEGORIES.IMAGE_EDIT,
  SHORTCUT_CATEGORIES.HELP,
  SHORTCUT_CATEGORIES.MODAL,
];

const SCROLL_STEP_PX = 56;

/** 开库后壳层级快捷键帮助浮层（?）；不限 library Activity */
export const KeyboardHelpOverlay: React.FC = () => {
  const { t } = useI18n();
  const isOpen = useUIStore(state => state.showKeyboardHelp);
  const close = useUIStore(state => state.closeKeyboardHelp);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEscapeKey(() => {
    if (isOpen) close();
  }, isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const frame = window.requestAnimationFrame(() => {
      bodyRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const onKey = (event: KeyboardEvent) => {
      const body = bodyRef.current;
      if (!body) return;

      let delta: number | null = null;
      if (event.key === 'ArrowDown') delta = SCROLL_STEP_PX;
      else if (event.key === 'ArrowUp') delta = -SCROLL_STEP_PX;
      else if (event.key === 'PageDown')
        delta = Math.round(body.clientHeight * 0.85);
      else if (event.key === 'PageUp')
        delta = -Math.round(body.clientHeight * 0.85);

      if (delta !== null) {
        event.preventDefault();
        event.stopPropagation();
        body.scrollBy({ top: delta, behavior: 'auto' });
        return;
      }

      if (event.key === 'Home') {
        event.preventDefault();
        event.stopPropagation();
        body.scrollTo({ top: 0 });
        return;
      }
      if (event.key === 'End') {
        event.preventDefault();
        event.stopPropagation();
        body.scrollTo({ top: body.scrollHeight });
      }
    };

    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [isOpen]);

  const sections = useMemo(() => {
    if (!isOpen) return [];
    const rows = buildShortcutHelpRows(
      keyboardManager.getCategories().flatMap(cat => cat.shortcuts),
    );
    const byCategory = new Map<string, typeof rows>();
    for (const row of rows) {
      const list = byCategory.get(row.category) ?? [];
      list.push(row);
      byCategory.set(row.category, list);
    }
    const ordered: string[] = CATEGORY_ORDER.filter(id => byCategory.has(id));
    for (const id of byCategory.keys()) {
      if (!ordered.includes(id)) ordered.push(id);
    }
    return ordered.map(id => ({
      id,
      title: t(CATEGORY_I18N[id] ?? id),
      rows: byCategory.get(id) ?? [],
    }));
  }, [isOpen, t]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div className="keyboard-help-overlay" role="presentation">
      <button
        type="button"
        className="keyboard-help-overlay-backdrop"
        aria-label={t('image.actions.dismissMenu')}
        onClick={close}
      />
      <div
        className="keyboard-help-overlay-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="keyboard-help-title"
      >
        <header className="keyboard-help-header">
          <div className="keyboard-help-heading">
            <Keyboard
              size={20}
              className="keyboard-help-heading-icon"
              aria-hidden
            />
            <div>
              <h2 id="keyboard-help-title" className="keyboard-help-title">
                {t('keyboard.title')}
              </h2>
              <p className="keyboard-help-subtitle">{t('keyboard.subtitle')}</p>
            </div>
          </div>
          <button
            type="button"
            className="keyboard-help-close"
            onClick={close}
            aria-label={t('common.close')}
          >
            <X size={18} aria-hidden />
          </button>
        </header>

        <div
          ref={bodyRef}
          className="keyboard-help-body"
          tabIndex={-1}
          aria-label={t('keyboard.title')}
        >
          {sections.map(section => (
            <section key={section.id} className="keyboard-help-section">
              <h3 className="keyboard-help-section-title">{section.title}</h3>
              <ul className="keyboard-help-list">
                {section.id === SHORTCUT_CATEGORIES.NAVIGATION ? (
                  <li className="keyboard-help-row">
                    <span className="keyboard-help-desc">
                      {t('keyboard.shortcuts.switchActivityByIndex')}
                    </span>
                    <kbd className="keyboard-help-chord">F1–F12</kbd>
                  </li>
                ) : null}
                {section.rows.map(row => (
                  <li
                    key={`${row.category}-${row.description}-${row.chord}`}
                    className="keyboard-help-row"
                  >
                    <span className="keyboard-help-desc">
                      {row.description}
                    </span>
                    <kbd className="keyboard-help-chord">{row.chord}</kbd>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {!sections.some(s => s.id === SHORTCUT_CATEGORIES.NAVIGATION) ? (
            <section className="keyboard-help-section">
              <h3 className="keyboard-help-section-title">
                {t('keyboard.categories.navigation')}
              </h3>
              <ul className="keyboard-help-list">
                <li className="keyboard-help-row">
                  <span className="keyboard-help-desc">
                    {t('keyboard.shortcuts.switchActivityByIndex')}
                  </span>
                  <kbd className="keyboard-help-chord">F1–F12</kbd>
                </li>
              </ul>
            </section>
          ) : null}

          <section className="keyboard-help-tips">
            <h3 className="keyboard-help-section-title">
              {t('keyboard.usageTips.title')}
            </h3>
            <ul className="keyboard-help-tips-list">
              <li>{t('keyboard.usageTips.tip1')}</li>
              <li>{t('keyboard.usageTips.tip2')}</li>
              <li>{t('keyboard.usageTips.tip3')}</li>
              <li>{t('keyboard.usageTips.tip4')}</li>
              <li>{t('keyboard.usageTips.tip5')}</li>
              <li>{t('keyboard.usageTips.tip6')}</li>
              <li>{t('keyboard.usageTips.tip7')}</li>
              <li>{t('keyboard.usageTips.tip8')}</li>
            </ul>
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
};
