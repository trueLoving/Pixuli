import { getPlatform } from '@/platforms/platform';
import {
  readMobileWorkspaceSessionsText,
  writeMobileWorkspaceSessionsText,
} from '@/platforms/mobile/mobileWorkspaceSessionsFs';

/** Web：浏览器内与 workspace-sessions.json 同构的整份 JSON */
export const WEB_WORKSPACE_SESSIONS_FILE_KEY =
  'pixuli.workspace-sessions.file.v1';

export type WorkspaceSessionsFileReadResult = {
  text: string | null;
  /** 文件存在但读取失败 */
  failed?: boolean;
};

export async function readWorkspaceSessionsFileText(): Promise<WorkspaceSessionsFileReadResult> {
  const platform = getPlatform();
  if (platform === 'desktop') {
    if (!window.workspaceSessionsAPI?.read) return { text: null, failed: true };
    return window.workspaceSessionsAPI.read();
  }
  if (platform === 'mobile') {
    return readMobileWorkspaceSessionsText();
  }
  try {
    return { text: localStorage.getItem(WEB_WORKSPACE_SESSIONS_FILE_KEY) };
  } catch {
    return { text: null, failed: true };
  }
}

export async function writeWorkspaceSessionsFileText(
  text: string,
): Promise<void> {
  const platform = getPlatform();
  if (platform === 'desktop') {
    if (!window.workspaceSessionsAPI?.write) {
      throw new Error('workspaceSessionsAPI.write is not available');
    }
    const result = await window.workspaceSessionsAPI.write(text);
    if (!result.ok) {
      throw new Error(result.error ?? 'workspace sessions write failed');
    }
    return;
  }
  if (platform === 'mobile') {
    await writeMobileWorkspaceSessionsText(text);
    return;
  }
  localStorage.setItem(WEB_WORKSPACE_SESSIONS_FILE_KEY, text);
}
