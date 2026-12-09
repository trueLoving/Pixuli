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
  deleteFile(options: { uri: string; path: string }): Promise<void>;
  exists(options: { uri: string; path: string }): Promise<{ exists: boolean }>;
  listFiles(options: {
    uri: string;
    path?: string;
    recursive?: boolean;
  }): Promise<{ files: string[] }>;
}

export const pixuliSafWorkspace =
  registerPlugin<PixuliSafWorkspacePlugin>('PixuliSafWorkspace');
