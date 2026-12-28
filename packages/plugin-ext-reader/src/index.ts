/** 纯逻辑入口（勿从此导出 React / runtime） */
export { READER_ACTIVITY_VIEW_ID, readerManifest } from './manifest';
export { isPdfAsset, listPdfAssets, type ReaderPdfAsset } from './library';
export {
  READER_DATA_VERSION,
  parseReaderPluginData,
  type ReaderBookmark,
  type ReaderPluginData,
  type ReaderProgress,
} from './readerData';
