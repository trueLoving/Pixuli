import { getPlatform } from '@/platforms/platform';
import {
  readMobileWorkspaceModeText,
  writeMobileWorkspaceModeText,
} from '@/platforms/mobile/mobileWorkspaceModeFs';

/** Web：浏览器内与 workspace-mode.json 同构的整份 JSON */
export const WEB_WORKSPACE_MODE_FILE_KEY = 'pixuli.workspace-mode.file.v1';

export async function readWorkspaceModeFileText(): Promise<{
  text: string | null;
  failed?: boolean;
}> {
  const platform = getPlatform();
  if (platform === 'desktop') {
    if (!window.workspaceModeAPI?.read) return { text: null, failed: true };
    return window.workspaceModeAPI.read();
  }
  if (platform === 'mobile') {
    return readMobileWorkspaceModeText();
  }
  try {
    return { text: localStorage.getItem(WEB_WORKSPACE_MODE_FILE_KEY) };
  } catch {
    return { text: null, failed: true };
  }
}

export async function writeWorkspaceModeFileText(text: string): Promise<void> {
  const platform = getPlatform();
  if (platform === 'desktop') {
    if (!window.workspaceModeAPI?.write) {
      throw new Error('workspaceModeAPI.write is not available');
    }
    const result = await window.workspaceModeAPI.write(text);
    if (!result.ok) {
      throw new Error(result.error ?? 'workspace mode write failed');
    }
    return;
  }
  if (platform === 'mobile') {
    await writeMobileWorkspaceModeText(text);
    return;
  }
  localStorage.setItem(WEB_WORKSPACE_MODE_FILE_KEY, text);
}
