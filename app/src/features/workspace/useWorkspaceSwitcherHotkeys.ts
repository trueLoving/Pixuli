import { useEffect } from 'react';
import { isWorkspaceAvailable } from '@/platforms/workspacePlatform';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { useWorkspaceSwitcherStore } from '@/features/workspace/workspaceSwitcherStore';
import { useWorkspaceSessionStore } from '@/features/workspace/workspaceSessionStore';
import { useAssetStore } from '@/features/library/assetStore';
import { useUIStore } from '@/stores/uiStore';

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

function hasPrimaryMod(event: KeyboardEvent): boolean {
  return event.metaKey || event.ctrlKey;
}

/** ⌘⌥W / Ctrl+Alt+W：打开工作区切换器（避开系统 ⌘`） */
function isOpenSwitcherChord(event: KeyboardEvent): boolean {
  if (!hasPrimaryMod(event) || !event.altKey || event.shiftKey) return false;
  return event.code === 'KeyW' || event.key.toLowerCase() === 'w';
}

/**
 * 工作区切换器热键：
 * - ⌘⌥W / Ctrl+Alt+W 打开切换器
 * - 打开后由 Overlay 用方向键选择、Enter 确认、Esc 取消
 * - ⌘1…9 / Ctrl+1…9 直达（切换器未打开时）
 */
export function useWorkspaceSwitcherHotkeys(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isWorkspaceAvailable()) return;
      if (useWorkspaceStore.getState().mode !== 'local') return;
      if (isEditableTarget(event.target)) return;

      const switcher = useWorkspaceSwitcherStore.getState();
      // 切换器已打开时，快捷键交给 Overlay 处理
      if (switcher.open) return;

      const ui = useUIStore.getState();
      if (
        ui.showSettingsModal ||
        ui.showWorkspaceModal ||
        ui.showSyncDirectionModal ||
        ui.showKeyboardHelp ||
        ui.showUserConfigBackup
      ) {
        return;
      }

      if (
        hasPrimaryMod(event) &&
        !event.altKey &&
        !event.shiftKey &&
        /^Digit[1-9]$/.test(event.code)
      ) {
        const index = Number(event.code.replace('Digit', '')) - 1;
        const sessions = useWorkspaceSessionStore.getState().sessions;
        if (index < 0 || index >= sessions.length) return;
        event.preventDefault();
        event.stopPropagation();
        const target = sessions[index];
        if (!target) return;
        if (target.id === useWorkspaceSessionStore.getState().activeSessionId) {
          return;
        }
        void useWorkspaceSessionStore
          .getState()
          .switchTo(target.id)
          .then(ok => {
            if (ok) void useAssetStore.getState().loadAssets();
          });
        return;
      }

      if (!isOpenSwitcherChord(event)) return;

      event.preventDefault();
      event.stopPropagation();
      switcher.openSwitcher();
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);
}
