/** 纯逻辑入口（勿从此导出 React / runtime） */
export { IMAGE_HOST_ACTIVITY_VIEW_ID, imageHostManifest } from './manifest';
export {
  classifyImageHostLink,
  collectImageHostCopyText,
  isCopyableImageHostItem,
  isImageHostEntry,
  loadImageHostItems,
  toMarkdownImage,
  type ImageHostCopyFormat,
  type ImageHostItem,
  type ImageHostLinkState,
} from './imageHostItems';
