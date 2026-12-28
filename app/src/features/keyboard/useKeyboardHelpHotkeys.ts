import { useEffect } from 'react';
import { isWorkspaceAvailable } from '@/platforms/workspacePlatform';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { useWorkspaceSwitcherStore } from '@/features/workspace/workspaceSwitcherStore';
import { isKeyboardHelpChord } from '@/ui';
import { useUIStore } from '@/stores/uiStore';

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

/** Shift+/（?）：开库后壳层级切换快捷键帮助（不限 library Activity） */
export function useKeyboardHelpHotkeys(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isWorkspaceAvailable()) return;
      if (useWorkspaceStore.getState().mode !== 'local') return;
      if (isEditableTarget(event.target)) return;
      if (useWorkspaceSwitcherStore.getState().open) return;

      const ui = useUIStore.getState();
      // 帮助已开时仍允许关闭；仅挡其它浮层
      if (ui.showUserConfigBackup) return;

      if (!isKeyboardHelpChord(event)) return;

      event.preventDefault();
      event.stopPropagation();
      ui.toggleKeyboardHelp();
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);
}
