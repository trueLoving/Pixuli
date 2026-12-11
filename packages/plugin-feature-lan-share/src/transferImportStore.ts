import { create } from 'zustand';
import type { WorkspacePluginSettings } from '@pixuli/core/plugin-runtime';
import {
  isTransferImportStrategy,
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

/** 导入偏好按工作区记忆（`.pixuli/plugins/<id>/data.json`）；新工作区用默认值 */
export interface TransferImportSettings {
  targetFolder: string | null;
  strategy: TransferImportStrategy;
}

export const DEFAULT_TRANSFER_IMPORT_SETTINGS: TransferImportSettings = {
  targetFolder: null,
  strategy: 'skip',
};

export function parseTransferImportSettings(
  raw: unknown,
): Partial<TransferImportSettings> {
  if (!raw || typeof raw !== 'object') return {};
  const record = raw as Record<string, unknown>;
  const parsed: Partial<TransferImportSettings> = {};
  if (typeof record.targetFolder === 'string') {
    parsed.targetFolder = record.targetFolder;
  }
  if (
    typeof record.strategy === 'string' &&
    isTransferImportStrategy(record.strategy)
  ) {
    parsed.strategy = record.strategy;
  }
  return parsed;
}

let importSettings: WorkspacePluginSettings<TransferImportSettings> | null =
  null;

export function bindTransferImportSettings(
  settings: WorkspacePluginSettings<TransferImportSettings> | null,
): void {
  importSettings?.dispose();
  importSettings = settings;
}

function currentImportSettings(): TransferImportSettings {
  return importSettings?.get() ?? DEFAULT_TRANSFER_IMPORT_SETTINGS;
}

export function readRememberedImportFolder(): string | null {
  return currentImportSettings().targetFolder;
}

export function rememberImportFolder(folder: string): void {
  importSettings?.set({ targetFolder: folder });
}

export function readRememberedImportStrategy(): TransferImportStrategy {
  return currentImportSettings().strategy;
}

export function rememberImportStrategy(strategy: TransferImportStrategy): void {
  importSettings?.set({ strategy });
}
