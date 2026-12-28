import { app, ipcMain } from 'electron';
import * as fs from 'node:fs';
import * as path from 'node:path';

function settingsFilePath(): string {
  return path.join(app.getPath('userData'), 'settings.json');
}

export function registerSettingsHandlers(): void {
  ipcMain.handle('settings:read', () => {
    const filePath = settingsFilePath();
    if (!fs.existsSync(filePath)) {
      return { text: null as string | null };
    }
    try {
      return { text: fs.readFileSync(filePath, 'utf8') };
    } catch (error) {
      console.error('[settings] read failed:', error);
      return { text: null as string | null };
    }
  });

  ipcMain.handle('settings:write', (_event, text: string) => {
    if (typeof text !== 'string') {
      return { ok: false as const, error: 'invalid text' };
    }
    try {
      const filePath = settingsFilePath();
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, text, 'utf8');
      return { ok: true as const };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('[settings] write failed:', error);
      return { ok: false as const, error: message };
    }
  });
}
