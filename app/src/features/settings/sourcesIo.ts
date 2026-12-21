import { getPlatform } from '@/platforms/platform';
import {
  readMobileSourcesText,
  writeMobileSourcesText,
} from '@/platforms/mobile/mobileSourcesFs';

/** Web：浏览器内与 sources.json 同构的整份 JSON */
export const WEB_SOURCES_FILE_KEY = 'pixuli.sources.file.v1';

export type SourcesFileReadResult = {
  text: string | null;
  /** 文件存在但读取失败 */
  failed?: boolean;
};

export async function readSourcesFileText(): Promise<SourcesFileReadResult> {
  const platform = getPlatform();
  if (platform === 'desktop') {
    if (!window.sourcesAPI?.read) return { text: null, failed: true };
    return window.sourcesAPI.read();
  }
  if (platform === 'mobile') {
    return readMobileSourcesText();
  }
  try {
    return { text: localStorage.getItem(WEB_SOURCES_FILE_KEY) };
  } catch {
    return { text: null, failed: true };
  }
}

export async function writeSourcesFileText(text: string): Promise<void> {
  const platform = getPlatform();
  if (platform === 'desktop') {
    if (!window.sourcesAPI?.write) {
      throw new Error('sourcesAPI.write is not available');
    }
    const result = await window.sourcesAPI.write(text);
    if (!result.ok) {
      throw new Error(result.error ?? 'sources write failed');
    }
    return;
  }
  if (platform === 'mobile') {
    await writeMobileSourcesText(text);
    return;
  }
  localStorage.setItem(WEB_SOURCES_FILE_KEY, text);
}
