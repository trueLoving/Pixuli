import { app, ipcMain } from 'electron';
import * as fs from 'node:fs';
import * as path from 'node:path';

function sourcesFilePath(): string {
  return path.join(app.getPath('userData'), 'sources.json');
}

/** 用户数据目录中的远端连接簿 sources.json */
export function registerSourcesHandlers(): void {
  ipcMain.handle('sources:read', () => {
    const filePath = sourcesFilePath();
    if (!fs.existsSync(filePath)) {
      return { text: null as string | null };
    }
    try {
      return { text: fs.readFileSync(filePath, 'utf8') };
    } catch (error) {
      console.error('[sources] read failed:', error);
      return { text: null as string | null, failed: true };
    }
  });

  ipcMain.handle('sources:write', (_event, text: string) => {
    if (typeof text !== 'string') {
      return { ok: false as const, error: 'invalid text' };
    }
    try {
      const filePath = sourcesFilePath();
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      const temporaryPath = `${filePath}.tmp`;
      fs.writeFileSync(temporaryPath, text, 'utf8');
      fs.renameSync(temporaryPath, filePath);
      return { ok: true as const };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('[sources] write failed:', error);
      return { ok: false as const, error: message };
    }
  });
}
