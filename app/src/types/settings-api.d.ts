interface SettingsAPI {
  read: () => Promise<{ text: string | null }>;
  write: (text: string) => Promise<{ ok: boolean; error?: string }>;
}

interface Window {
  settingsAPI?: SettingsAPI;
}
