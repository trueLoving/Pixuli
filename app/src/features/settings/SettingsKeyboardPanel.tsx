import React from 'react';
import { KeyboardShortcutsPanel } from '@/features/keyboard/KeyboardShortcutsPanel';

export function SettingsKeyboardPanel({ t }: { t: (key: string) => string }) {
  return <KeyboardShortcutsPanel t={t} />;
}
