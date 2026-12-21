import { app, ipcMain } from 'electron';
import * as fs from 'node:fs';
import * as path from 'node:path';

function sessionsFilePath(): string {
  return path.join(app.getPath('userData'), 'workspace-sessions.json');
}

/** 用户数据目录中的工作区会话列表 workspace-sessions.json */
export function registerWorkspaceSessionsHandlers(): void {
  ipcMain.handle('workspaceSessions:read', () => {
    const filePath = sessionsFilePath();
    if (!fs.existsSync(filePath)) {
      return { text: null as string | null };
    }
    try {
      return { text: fs.readFileSync(filePath, 'utf8') };
    } catch (error) {
      console.error('[workspace-sessions] read failed:', error);
      return { text: null as string | null, failed: true };
    }
  });

  ipcMain.handle('workspaceSessions:write', (_event, text: string) => {
    if (typeof text !== 'string') {
      return { ok: false as const, error: 'invalid text' };
    }
    try {
      const filePath = sessionsFilePath();
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      const temporaryPath = `${filePath}.tmp`;
      fs.writeFileSync(temporaryPath, text, 'utf8');
      fs.renameSync(temporaryPath, filePath);
      return { ok: true as const };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('[workspace-sessions] write failed:', error);
      return { ok: false as const, error: message };
    }
  });
}
