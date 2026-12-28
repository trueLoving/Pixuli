/** 纯逻辑入口（勿从此导出 React / runtime） */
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
  LanShareStatus,
  LanShareStartResult,
  LanShareLibrarySyncResult,
} from './types';
