import { useEffect } from 'react';
import { useUIStore } from '@/stores/uiStore';

/** Desktop 菜单 F5 → 打开设置 · 快捷键 */
export function KeyboardHelpIpcBridge() {
  useEffect(() => {
    const ipc = window.ipcRenderer;
    if (!ipc?.on) return;
    const handler = () => {
      useUIStore.getState().openKeyboardHelp();
    };
    ipc.on('open-keyboard-help', handler);
    return () => {
      ipc.off('open-keyboard-help', handler);
    };
  }, []);
  return null;
}
