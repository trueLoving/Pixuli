import { create } from 'zustand';
import type { PluginSettingsApi } from '@pixuli/core/plugin-runtime';
import type { PluginSettingDefinition } from '@pixuli/core/settings';
import {
  isTransferImportStrategy,
  TRANSFER_IMPORT_STRATEGIES,
  type TransferImportStrategy,
} from './importStrategy';

let pendingSeedFile: File | null = null;

export function takePendingTransferSeedFile(): File | null {
  const file = pendingSeedFile;
  pendingSeedFile = null;
  return file;
}

export function peekPendingTransferSeedFile(): File | null {
  return pendingSeedFile;
}

export interface OpenTransferImportOptions {
  sourceUrl?: string;
  file?: File | null;
  strategy?: TransferImportStrategy;
  targetFolder?: string;
  librarySync?: boolean;
}

interface TransferImportState {
  open: boolean;
  /** 从 Host 票据 URL 拉取 zip（深链） */
  sourceUrl: string | null;
  /** 深链/一键同步预填策略 */
  preferredStrategy: TransferImportStrategy | null;
  preferredTargetFolder: string | null;
  librarySync: boolean;
  requestId: number;
  openImport: (opts?: OpenTransferImportOptions) => void;
  closeImport: () => void;
}

export const useTransferImportStore = create<TransferImportState>(set => ({
  open: false,
  sourceUrl: null,
  preferredStrategy: null,
  preferredTargetFolder: null,
  librarySync: false,
  requestId: 0,
  openImport: (opts = {}) => {
    if (opts.file) {
      pendingSeedFile = opts.file;
    }
    set(state => ({
      open: true,
      sourceUrl: opts.sourceUrl?.trim() || null,
      preferredStrategy: opts.strategy ?? null,
      preferredTargetFolder:
        opts.targetFolder === undefined ? null : opts.targetFolder,
      librarySync: Boolean(opts.librarySync),
      requestId: state.requestId + 1,
    }));
  },
  closeImport: () => {
    pendingSeedFile = null;
    set({
      open: false,
      sourceUrl: null,
      preferredStrategy: null,
      preferredTargetFolder: null,
      librarySync: false,
    });
  },
}));

/** 设置键命名空间（官方内置短前缀，对应 manifest `contributes.settingsNamespace`） */
export const LAN_SHARE_SETTINGS_NAMESPACE = 'lanShare';
export const IMPORT_TARGET_FOLDER_KEY = 'lanShare.import.targetFolder';
export const IMPORT_STRATEGY_KEY = 'lanShare.import.strategy';

/** 导入偏好：工作区级插件设置（写 `.pixuli/settings.json`）；空串 = 未记忆（库根） */
export const LAN_SHARE_SETTING_DEFINITIONS: PluginSettingDefinition[] = [
  {
    key: IMPORT_TARGET_FOLDER_KEY,
    type: 'string',
    default: '',
    scope: 'workspace',
  },
  {
    key: IMPORT_STRATEGY_KEY,
    type: 'string',
    default: 'skip',
    enum: TRANSFER_IMPORT_STRATEGIES,
    scope: 'workspace',
  },
];

let importSettings: PluginSettingsApi | null = null;

export function bindTransferImportSettings(
  settings: PluginSettingsApi | null,
): void {
  importSettings = settings;
}

function writeSetting(key: string, value: string): void {
  importSettings?.set(key, value).catch(error => {
    console.warn(`[lan-share] save ${key} failed:`, error);
  });
}

export function readRememberedImportFolder(): string | null {
  const folder = importSettings?.get<string>(IMPORT_TARGET_FOLDER_KEY);
  return folder ? folder : null;
}

export function rememberImportFolder(folder: string): void {
  writeSetting(IMPORT_TARGET_FOLDER_KEY, folder);
}

export function readRememberedImportStrategy(): TransferImportStrategy {
  const strategy = importSettings?.get<string>(IMPORT_STRATEGY_KEY);
  return strategy && isTransferImportStrategy(strategy) ? strategy : 'skip';
}

export function rememberImportStrategy(strategy: TransferImportStrategy): void {
  writeSetting(IMPORT_STRATEGY_KEY, strategy);
}
