/** 纯逻辑入口（可供 Electron main 打包；勿从此导出 React / runtime） */
export { lanShareManifest } from './manifest';
export {
  LAN_SHARE_DEFAULT_PORT,
  buildShareUrls,
  createShareToken,
  extractShareToken,
  guessMimeType,
  isShareTokenValid,
  sanitizeShareRelativePath,
  isHiddenRelativePath,
  normalizeRelativePath,
} from './lanShareHelpers';
export {
  collectVaultShareFilePaths,
  listVaultShareDirectory,
  vaultDisplayNameForPath,
} from './lanShareVaultView';
export type {
  VaultShareIndexEntry,
  LanShareListEntry,
} from './lanShareVaultView';
export {
  buildTransferManifest,
  buildTransferZipFilename,
  TRANSFER_MANIFEST_NAME,
} from './transferPackage';
export { buildImportTransferDeepLink } from './importDeepLink';
export type {
  LanShareAPI,
  LanShareStatus,
  LanShareStartResult,
  LanShareLibrarySyncResult,
} from './types';
