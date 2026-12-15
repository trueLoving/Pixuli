import React, { useMemo } from 'react';
import { keyboardManager, SHORTCUT_CATEGORIES } from '@/ui';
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

/** 快捷键列表正文（设置分区与帮助浮层共用） */
export function KeyboardShortcutsPanel({ t }: { t: (key: string) => string }) {
  const sections = useMemo(() => {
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
  }, [t]);

  return (
    <div className="keyboard-shortcuts-panel">
      <div className="mb-4 space-y-1">
        <h3 className="text-sm font-semibold text-gray-900">
          {t('keyboard.title')}
        </h3>
        <p className="text-xs text-gray-500">{t('keyboard.subtitle')}</p>
      </div>

      {sections.map(section => (
        <section key={section.id} className="keyboard-help-section">
          <h3 className="keyboard-help-section-title">{section.title}</h3>
          <ul className="keyboard-help-list">
            {section.rows.map(row => (
              <li
                key={`${row.category}-${row.description}-${row.chord}`}
                className="keyboard-help-row"
              >
                <span className="keyboard-help-desc">{row.description}</span>
                <kbd className="keyboard-help-chord">{row.chord}</kbd>
              </li>
            ))}
          </ul>
        </section>
      ))}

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
        </ul>
      </section>
    </div>
  );
}
