import { Archive, X } from 'lucide-react';
import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useEscapeKey } from '@/ui';
import { useI18n } from '@/i18n/useI18n';
import { useUIStore } from '@/stores/uiStore';
import { SettingsUserConfigPanel } from './SettingsUserConfigPanel';
import '@/features/keyboard/KeyboardHelpOverlay.css';

export const UserConfigBackupOverlay: React.FC = () => {
  const { t } = useI18n();
  const isOpen = useUIStore(state => state.showUserConfigBackup);
  const close = useUIStore(state => state.closeUserConfigBackup);
  const panelRef = useRef<HTMLDivElement>(null);

  useEscapeKey(() => {
    if (isOpen) close();
  }, isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const frame = window.requestAnimationFrame(() => {
      panelRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen]);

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
        ref={panelRef}
        className="keyboard-help-overlay-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="user-config-backup-title"
        tabIndex={-1}
      >
        <header className="keyboard-help-header">
          <div className="keyboard-help-heading">
            <Archive
              size={20}
              className="keyboard-help-heading-icon"
              aria-hidden
            />
            <div>
              <h2 id="user-config-backup-title" className="keyboard-help-title">
                {t('settings.userConfig.title')}
              </h2>
              <p className="keyboard-help-subtitle">
                {t('settings.userConfig.hint')}
              </p>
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

        <div className="keyboard-help-body">
          <SettingsUserConfigPanel t={t} hideHeader />
        </div>
      </div>
    </div>,
    document.body,
  );
};
