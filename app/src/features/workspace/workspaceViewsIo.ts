import { getPlatform } from '@/platforms/platform';
import {
  readMobileWorkspaceViewsText,
  writeMobileWorkspaceViewsText,
} from '@/platforms/mobile/mobileWorkspaceViewsFs';

/** Web：浏览器内与 workspace-views.json 同构的整份 JSON */
export const WEB_WORKSPACE_VIEWS_FILE_KEY = 'pixuli.workspace-views.file.v1';

export type WorkspaceViewsFileReadResult = {
  text: string | null;
  /** 文件存在但读取失败 */
  failed?: boolean;
};

export async function readWorkspaceViewsFileText(): Promise<WorkspaceViewsFileReadResult> {
  const platform = getPlatform();
  if (platform === 'desktop') {
    if (!window.workspaceViewsAPI?.read) return { text: null, failed: true };
    return window.workspaceViewsAPI.read();
  }
  if (platform === 'mobile') {
    return readMobileWorkspaceViewsText();
  }
  try {
    return { text: localStorage.getItem(WEB_WORKSPACE_VIEWS_FILE_KEY) };
  } catch {
    return { text: null, failed: true };
  }
}

export async function writeWorkspaceViewsFileText(text: string): Promise<void> {
  const platform = getPlatform();
  if (platform === 'desktop') {
    if (!window.workspaceViewsAPI?.write) {
      throw new Error('workspaceViewsAPI.write is not available');
    }
    const result = await window.workspaceViewsAPI.write(text);
    if (!result.ok) {
      throw new Error(result.error ?? 'workspace views write failed');
    }
    return;
  }
  if (platform === 'mobile') {
    await writeMobileWorkspaceViewsText(text);
    return;
  }
  localStorage.setItem(WEB_WORKSPACE_VIEWS_FILE_KEY, text);
}
