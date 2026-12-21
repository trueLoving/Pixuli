import {
  applyJsoncObject,
  emptyUserSettings,
  parseUserSettingsText,
  sanitizeWorkspaceSettings,
  type SettingsFile,
} from '../settings';
import type { WorkspaceAdapter } from './types';
import { WORKSPACE_PATHS } from './paths';

const TEXT_DECODER = new TextDecoder();
const TEXT_ENCODER = new TextEncoder();

/**
 * 读取 `.pixuli/settings.json`。
 * 文件不存在返回空文件（不自动创建）；损坏则当空文件。
 */
export async function readWorkspaceSettings(
  adapter: WorkspaceAdapter,
): Promise<SettingsFile> {
  if (!(await adapter.exists(WORKSPACE_PATHS.settings))) {
    return emptyUserSettings();
  }
  try {
    const text = TEXT_DECODER.decode(
      await adapter.readFile(WORKSPACE_PATHS.settings),
    );
    return parseUserSettingsText(text);
  } catch {
    return emptyUserSettings();
  }
}

/** 写入工作区 settings；落盘前丢掉 application / machine 键 */
export async function writeWorkspaceSettings(
  adapter: WorkspaceAdapter,
  file: SettingsFile,
): Promise<SettingsFile> {
  const sanitized = sanitizeWorkspaceSettings(file);
  let original: string | null = null;
  try {
    if (await adapter.exists(WORKSPACE_PATHS.settings)) {
      original = TEXT_DECODER.decode(
        await adapter.readFile(WORKSPACE_PATHS.settings),
      );
    }
  } catch {
    original = null;
  }
  await adapter.writeFile(
    WORKSPACE_PATHS.settings,
    TEXT_ENCODER.encode(applyJsoncObject(original, sanitized)),
  );
  return sanitized;
}
