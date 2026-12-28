import { create } from 'zustand';
import {
  applyThemePreference,
  writeThemePreference,
  type ThemePreference,
} from './theme';

interface ThemeState {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
  /** 启动 hydrate：只改内存与 DOM，不再次写盘 */
  hydratePreference: (preference: ThemePreference) => void;
}

export const useThemeStore = create<ThemeState>(set => ({
  preference: 'system',
  setPreference: preference => {
    writeThemePreference(preference);
    applyThemePreference(preference);
    set({ preference });
  },
  hydratePreference: preference => {
    applyThemePreference(preference);
    set({ preference });
  },
}));
