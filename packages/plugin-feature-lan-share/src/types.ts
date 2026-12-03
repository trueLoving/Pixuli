export interface LanShareStatus {
  running: boolean;
  port: number | null;
  token: string | null;
  urls: string[];
  rootPath: string | null;
  readOnly: true;
}

export interface LanShareStartResult {
  ok: boolean;
  status: LanShareStatus;
  error?: string;
}

export interface LanShareLibrarySyncResult {
  ok: boolean;
  status: LanShareStatus;
  error?: string;
  ticketId?: string;
  itemCount?: number;
  /** 各网卡对应的 pixuli:// 一键同步深链（strategy=replace + 根目录） */
  deepLinks?: string[];
}

export interface LanShareAPI {
  getStatus: () => Promise<LanShareStatus>;
  start: (preferredPort?: number) => Promise<LanShareStartResult>;
  stop: () => Promise<{ ok: boolean; status: LanShareStatus }>;
  rotateToken: () => Promise<{ ok: boolean; status: LanShareStatus }>;
  prepareLibrarySync: () => Promise<LanShareLibrarySyncResult>;
}

interface PixuliDeepLinkAPI {
  onOpen: (handler: (url: string) => void) => () => void;
  getPending: () => Promise<string | null>;
}

declare global {
  interface Window {
    lanShareAPI?: LanShareAPI;
    pixuliDeepLink?: PixuliDeepLinkAPI;
  }
}

export {};
