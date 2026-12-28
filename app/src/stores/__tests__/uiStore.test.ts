import { describe, it, expect, beforeEach } from 'vitest';
import { useUIStore } from '../uiStore';

describe('uiStore shell helpers', () => {
  beforeEach(() => {
    useUIStore.setState({
      editingSourceId: null,
      editingSourcePluginId: null,
      editingSourceRepoConfig: null,
      settingsSyncAddOpen: false,
      settingsSyncPrefillPluginId: null,
    });
  });

  it('openSettingsModalForAddSource 可预填服务并打开同步向导', () => {
    useUIStore.getState().openSettingsModalForAddSource('github');
    const ui = useUIStore.getState();
    expect(ui.showSettingsModal).toBe(true);
    expect(ui.currentView).toBe('settings');
    expect(ui.activeMenu).toBe('settings');
    expect(ui.settingsSection).toBe('sync');
    expect(ui.settingsSyncAddOpen).toBe(true);
    expect(ui.settingsSyncPrefillPluginId).toBe('github');
  });

  it('closeSettingsModal 回到资源库并清理向导态', () => {
    useUIStore.getState().openSettingsModalForAddSource('github');
    useUIStore.getState().closeSettingsModal();
    const ui = useUIStore.getState();
    expect(ui.showSettingsModal).toBe(false);
    expect(ui.currentView).toBe('library');
    expect(ui.activeMenu).toBe('library');
    expect(ui.settingsSyncAddOpen).toBe(false);
    expect(ui.settingsSyncPrefillPluginId).toBeNull();
  });
});
