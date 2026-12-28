import type { WorkspaceAdapter } from '@pixuli/core/vault';
import { randomUUID } from '@pixuli/core/utils';
import { isNativeMobile } from '../platform';
import {
  formatMobileRootPath,
  mobileDeleteFile,
  mobileEnsureWorkspace,
  mobileExists,
  mobileListFiles,
  mobileReadFile,
  mobileRemoveDir,
  mobileWriteFile,
  parseMobileRootPath,
} from './mobileWorkspaceFs';
import {
  formatMobileSafRootPath,
  parseMobileSafRootPath,
  safCopyFile,
  safDeleteFile,
  safExists,
  safGetDisplayName,
  safHasAccess,
  safListFiles,
  safPickDirectory,
  safReadFile,
  safRemoveDir,
  safWriteFile,
} from './safWorkspaceFs';

type MobileWorkspaceBackend = 'sandbox' | 'saf';

/**
 * Capacitor Android 工作区适配器（D2.12）。
 *
 * - **默认**：`Directory.Data` 应用沙箱（`mobile://`），无需额外存储权限。
 * - **可选**：SAF 本机文件夹（`mobile-saf://`），与 Desk 选目录 / Web FSA 同级。
 */
export class MobileWorkspaceAdapter implements WorkspaceAdapter {
  readonly kind = 'mobile' as const;
  private backend: MobileWorkspaceBackend | null = null;
  private rootPath: string | null = null;
  private workspaceId: string | null = null;
  private treeUri: string | null = null;
  private folderLabel: string | null = null;

  isReady(): boolean {
    if (this.backend === 'sandbox') {
      return Boolean(this.workspaceId);
    }
    if (this.backend === 'saf') {
      return Boolean(this.treeUri);
    }
    return false;
  }

  getRootPath(): string | null {
    return this.rootPath;
  }

  getFolderLabel(): string | null {
    return this.folderLabel;
  }

  getBackend(): MobileWorkspaceBackend | null {
    return this.backend;
  }

  setRootPath(rootPath: string | null): void {
    this.rootPath = rootPath;
    this.folderLabel = null;
    this.workspaceId = null;
    this.treeUri = null;
    this.backend = null;

    if (!rootPath) {
      return;
    }

    const sandboxId = parseMobileRootPath(rootPath);
    if (sandboxId) {
      this.backend = 'sandbox';
      this.workspaceId = sandboxId;
      void mobileEnsureWorkspace(sandboxId).catch(() => {
        // resume may recreate missing sandbox root
      });
      return;
    }

    const safUri = parseMobileSafRootPath(rootPath);
    if (safUri) {
      this.backend = 'saf';
      this.treeUri = safUri;
      void safGetDisplayName(safUri)
        .then(name => {
          if (this.treeUri === safUri) {
            this.folderLabel = name;
          }
        })
        .catch(() => {
          // reconnect flow will surface permission errors
        });
    }
  }

  /** 创建应用沙箱工作区（D2.12 默认入口） */
  async pickRoot(): Promise<boolean> {
    const workspaceId = randomUUID();
    await mobileEnsureWorkspace(workspaceId);
    this.backend = 'sandbox';
    this.workspaceId = workspaceId;
    this.treeUri = null;
    this.rootPath = formatMobileRootPath(workspaceId);
    this.folderLabel = null;
    return true;
  }

  /** 打开本机文件夹（Android SAF） */
  async pickSafRoot(): Promise<boolean> {
    const picked = await safPickDirectory();
    if (!picked) {
      return false;
    }
    this.backend = 'saf';
    this.workspaceId = null;
    this.treeUri = picked.uri;
    this.rootPath = formatMobileSafRootPath(picked.uri);
    this.folderLabel = picked.displayName;
    return true;
  }

  /** 权限被收回后：再选一次本机文件夹并换绑当前 root */
  async rebindSafRoot(): Promise<boolean> {
    return this.pickSafRoot();
  }

  async ensureSafAccess(): Promise<boolean> {
    const uri = this.requireTreeUri();
    return safHasAccess(uri);
  }

  private requireWorkspaceId(): string {
    if (!this.workspaceId) {
      throw new Error(
        'Mobile workspace is not initialized; call pickRoot() first',
      );
    }
    return this.workspaceId;
  }

  private requireTreeUri(): string {
    if (!this.treeUri) {
      throw new Error(
        'Mobile SAF workspace is not initialized; pick the folder again',
      );
    }
    return this.treeUri;
  }

  private async requireSafTreeUri(): Promise<string> {
    const uri = this.requireTreeUri();
    if (!(await safHasAccess(uri))) {
      throw new Error('Folder permission denied');
    }
    return uri;
  }

  async readFile(relativePath: string): Promise<Uint8Array> {
    if (this.backend === 'saf') {
      return safReadFile(await this.requireSafTreeUri(), relativePath);
    }
    return mobileReadFile(this.requireWorkspaceId(), relativePath);
  }

  async writeFile(relativePath: string, data: Uint8Array): Promise<void> {
    if (this.backend === 'saf') {
      await safWriteFile(await this.requireSafTreeUri(), relativePath, data);
      return;
    }
    await mobileWriteFile(this.requireWorkspaceId(), relativePath, data);
  }

  async deleteFile(relativePath: string): Promise<void> {
    if (this.backend === 'saf') {
      await safDeleteFile(await this.requireSafTreeUri(), relativePath);
      return;
    }
    await mobileDeleteFile(this.requireWorkspaceId(), relativePath);
  }

  async copyFile(
    fromRelativePath: string,
    toRelativePath: string,
  ): Promise<void> {
    if (this.backend === 'saf') {
      await safCopyFile(
        await this.requireSafTreeUri(),
        fromRelativePath,
        toRelativePath,
      );
      return;
    }
    const data = await mobileReadFile(
      this.requireWorkspaceId(),
      fromRelativePath,
    );
    await mobileWriteFile(this.requireWorkspaceId(), toRelativePath, data);
  }

  async removeDir(relativePath: string): Promise<void> {
    if (this.backend === 'saf') {
      const startedAt = Date.now();
      console.info('[pixuli.sync] checkpoint.clearMode saf-removeDir-native', {
        relativePath,
      });
      await safRemoveDir(await this.requireSafTreeUri(), relativePath);
      console.info('[pixuli.sync] checkpoint.clearMode saf-removeDir-done', {
        ms: Date.now() - startedAt,
      });
      return;
    }
    await mobileRemoveDir(this.requireWorkspaceId(), relativePath);
  }

  async listFiles(
    relativeDir: string,
    options?: { recursive?: boolean },
  ): Promise<string[]> {
    if (this.backend === 'saf') {
      return safListFiles(await this.requireSafTreeUri(), relativeDir, options);
    }
    return mobileListFiles(this.requireWorkspaceId(), relativeDir, options);
  }

  async exists(relativePath: string): Promise<boolean> {
    if (this.backend === 'saf') {
      return safExists(await this.requireSafTreeUri(), relativePath);
    }
    return mobileExists(this.requireWorkspaceId(), relativePath);
  }
}

export function createMobileWorkspaceAdapter(): MobileWorkspaceAdapter {
  return new MobileWorkspaceAdapter();
}

export function isMobileWorkspaceAdapter(
  adapter: WorkspaceAdapter,
): adapter is MobileWorkspaceAdapter {
  return adapter.kind === 'mobile';
}

export function isMobileWorkspaceAvailable(): boolean {
  return isNativeMobile();
}
