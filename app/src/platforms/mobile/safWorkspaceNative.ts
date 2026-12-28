import { registerPlugin } from '@capacitor/core';

export interface PixuliSafWorkspacePlugin {
  pickDirectory(): Promise<{ uri: string; displayName: string }>;
  hasAccess(options: { uri: string }): Promise<{ granted: boolean }>;
  getDisplayName(options: { uri: string }): Promise<{ displayName: string }>;
  readFile(options: { uri: string; path: string }): Promise<{ data: string }>;
  writeFile(options: {
    uri: string;
    path: string;
    data: string;
  }): Promise<void>;
  /** 同树内流式复制，避免经 JS base64 */
  copyFile(options: {
    uri: string;
    fromPath: string;
    toPath: string;
  }): Promise<void>;
  deleteFile(options: { uri: string; path: string }): Promise<void>;
  /** 递归删除目录（含内容）；不存在视为成功 */
  removeDir(options: { uri: string; path: string }): Promise<void>;
  exists(options: { uri: string; path: string }): Promise<{ exists: boolean }>;
  listFiles(options: {
    uri: string;
    path?: string;
    recursive?: boolean;
  }): Promise<{ files: string[] }>;
}

export const pixuliSafWorkspace =
  registerPlugin<PixuliSafWorkspacePlugin>('PixuliSafWorkspace');
