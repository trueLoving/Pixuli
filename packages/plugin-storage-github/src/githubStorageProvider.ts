import type { AssetItem, AssetUploadData } from '@pixuli/core/types';
import {
  basenameRelative,
  createEmptyManifest,
  dirnameRelative,
  getDirManifestRelativePath,
  getManifestEntry,
  manifestEntryFromAssetFields,
  manifestEntryToRecord,
  parseManifestEntryRecord,
  parseMetadataManifest,
  removeManifestEntry,
  upsertManifestEntry,
  type MetadataManifest,
} from '@pixuli/core/utils';
import { buildProviderSidecarPayload, guessMimeType } from '@pixuli/core/utils';
import type { GitHubConfig } from './types';
import {
  commitSyncPush,
  isPullableSyncFile,
  isSyncableAssetName,
  joinConfigRoot,
  listRepoAssetBlobs,
  parseSyncTree,
  SYNC_EXCLUDED_DIR,
  SYNC_TREE_RELATIVE_PATH,
} from '@pixuli/core/vault';
import type {
  AssetListOptions,
  AssetMetadataLoadOptions,
  ProviderContext,
  RemoteRepositoryRef,
  RemoteSyncTreeFile,
  StorageProviderConfig,
  StorageProviderDiscovery,
  StorageProviderWithMetadata,
  SyncPullOptions,
  SyncPullResult,
  SyncPushItem,
  TokenValidationResult,
} from '@pixuli/core/plugins';
import { githubManifest } from './manifest';

function narrowGitHubConfig(
  config: StorageProviderConfig | GitHubConfig,
): GitHubConfig {
  const { owner, repo, branch, token, path } = config;

  if (
    typeof owner !== 'string' ||
    typeof repo !== 'string' ||
    typeof branch !== 'string' ||
    typeof token !== 'string' ||
    typeof path !== 'string'
  ) {
    throw new Error('Invalid GitHub storage provider config');
  }

  return { owner, repo, branch, token, path };
}

function mapGitHubRepo(item: unknown): RemoteRepositoryRef | null {
  if (!item || typeof item !== 'object') {
    return null;
  }
  const record = item as {
    name?: unknown;
    full_name?: unknown;
    private?: unknown;
    default_branch?: unknown;
    owner?: { login?: unknown };
  };
  const name = typeof record.name === 'string' ? record.name : '';
  const fullName = typeof record.full_name === 'string' ? record.full_name : '';
  const ownerFromLogin =
    typeof record.owner?.login === 'string' ? record.owner.login : '';
  const owner =
    ownerFromLogin || (fullName.includes('/') ? fullName.split('/')[0] : '');
  if (!name || !owner) {
    return null;
  }
  return {
    owner,
    name,
    fullName: fullName || `${owner}/${name}`,
    private: Boolean(record.private),
    defaultBranch:
      typeof record.default_branch === 'string'
        ? record.default_branch
        : undefined,
  };
}

export class GitHubStorageProvider
  implements StorageProviderWithMetadata, StorageProviderDiscovery
{
  readonly manifest = githubManifest;

  private config!: GitHubConfig;
  private readonly baseUrl = 'https://api.github.com';
  private readonly platformAdapter: ProviderContext['platformAdapter'];
  private readonly fetchFn: typeof fetch;
  private readonly logger: Pick<Console, 'log' | 'warn' | 'error'>;
  private syncCursor: string | null = null;

  constructor(ctx: ProviderContext) {
    this.platformAdapter = ctx.platformAdapter;
    this.fetchFn =
      ctx.fetch ??
      ((input: RequestInfo | URL, init?: RequestInit) =>
        globalThis.fetch(input, init));
    this.logger = ctx.logger ?? console;
  }

  configure(config: StorageProviderConfig): void {
    this.config = narrowGitHubConfig(config);
  }

  private assertConfigured(): void {
    if (!this.config) {
      throw new Error('GitHub storage provider is not configured');
    }
  }

  /** 工作区相对路径 → 仓库内完整路径（configRoot + relative；NFC，避免 macOS NFD） */
  private joinRemotePath(relativePath: string): string {
    return joinConfigRoot(this.config.path, relativePath).normalize('NFC');
  }

  /** Contents API：按段 encode，保留 `/` 分隔 */
  private encodeContentPath(repoPath: string): string {
    return repoPath
      .replace(/\\/g, '/')
      .replace(/^\/+/, '')
      .split('/')
      .map(segment => encodeURIComponent(segment))
      .join('/');
  }

  private formatGitHubError(status: number, errorData: unknown): string {
    const record =
      errorData && typeof errorData === 'object'
        ? (errorData as Record<string, unknown>)
        : null;
    const message =
      typeof record?.message === 'string' && record.message
        ? record.message
        : `GitHub API error: ${status}`;
    const errors = Array.isArray(record?.errors)
      ? record.errors
          .map(item => {
            if (!item || typeof item !== 'object') return String(item);
            const entry = item as Record<string, unknown>;
            return [entry.resource, entry.field, entry.code, entry.message]
              .filter(Boolean)
              .join(' ');
          })
          .filter(Boolean)
          .join('; ')
      : '';
    return errors ? `${message} (${errors})` : message;
  }

  getRawUrl(path: string): string {
    this.assertConfigured();
    return `https://raw.githubusercontent.com/${this.config.owner}/${this.config.repo}/refs/heads/${this.config.branch}/${this.joinRemotePath(path)}`;
  }

  /** pull 用带令牌的 Contents API，避免公网 raw 对私有仓 / WebView CORS 失败 */
  async downloadRemoteFile(remotePath: string): Promise<Uint8Array> {
    this.assertConfigured();
    const filePath = this.joinRemotePath(remotePath);
    const endpoint = `/repos/${this.config.owner}/${this.config.repo}/contents/${this.encodeContentPath(filePath)}?ref=${encodeURIComponent(this.config.branch)}`;
    const url = `${this.baseUrl}${endpoint}`;
    const response = await this.fetchFn(url, {
      headers: {
        Authorization: `token ${this.config.token}`,
        Accept: 'application/vnd.github.raw',
        'User-Agent': 'Pixuli',
      },
    });
    if (!response.ok) {
      throw new Error(
        await this.readGithubError(
          response,
          `Failed to download ${remotePath}: ${response.status}`,
        ),
      );
    }
    return new Uint8Array(await response.arrayBuffer());
  }

  private async requestWithToken(
    token: string,
    endpoint: string,
    options: RequestInit = {},
  ): Promise<Response> {
    const url = `${this.baseUrl}${endpoint}`;
    return this.fetchFn(url, {
      ...options,
      headers: {
        Authorization: `token ${token}`,
        Accept: 'application/vnd.github.v3+json',
        'User-Agent': 'Pixuli',
        ...options.headers,
      },
    });
  }

  private async readGithubError(
    response: Response,
    fallback: string,
  ): Promise<string> {
    const errorData = (await response.json().catch(() => ({}))) as {
      message?: unknown;
    };
    return typeof errorData.message === 'string' && errorData.message
      ? errorData.message
      : fallback;
  }

  async validateToken(token: string): Promise<TokenValidationResult> {
    const trimmed = token.trim();
    if (!trimmed) {
      return { ok: false, message: 'Token is required' };
    }
    const response = await this.requestWithToken(trimmed, '/user');
    if (!response.ok) {
      return {
        ok: false,
        message: await this.readGithubError(
          response,
          `GitHub API error: ${response.status}`,
        ),
      };
    }
    const data = (await response.json()) as { login?: unknown };
    const scopesHeader = response.headers.get('x-oauth-scopes') ?? '';
    const scopes = scopesHeader
      .split(',')
      .map(scope => scope.trim())
      .filter(Boolean);
    return {
      ok: true,
      login: typeof data.login === 'string' ? data.login : undefined,
      scopes,
    };
  }

  async listRepositories(token: string): Promise<RemoteRepositoryRef[]> {
    const trimmed = token.trim();
    const repos: RemoteRepositoryRef[] = [];
    const perPage = 100;
    const maxPages = 3;
    for (let page = 1; page <= maxPages; page += 1) {
      const response = await this.requestWithToken(
        trimmed,
        `/user/repos?per_page=${perPage}&page=${page}&sort=updated&affiliation=owner,collaborator,organization_member`,
      );
      if (!response.ok) {
        throw new Error(
          await this.readGithubError(
            response,
            `GitHub API error: ${response.status}`,
          ),
        );
      }
      const data = (await response.json()) as unknown;
      if (!Array.isArray(data) || data.length === 0) {
        break;
      }
      for (const item of data) {
        const mapped = mapGitHubRepo(item);
        if (mapped) {
          repos.push(mapped);
        }
      }
      if (data.length < perPage) {
        break;
      }
    }
    return repos;
  }

  async listBranches(
    token: string,
    owner: string,
    repo: string,
  ): Promise<string[]> {
    const response = await this.requestWithToken(
      token.trim(),
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=100`,
    );
    if (!response.ok) {
      throw new Error(
        await this.readGithubError(
          response,
          `GitHub API error: ${response.status}`,
        ),
      );
    }
    const data = (await response.json()) as unknown;
    if (!Array.isArray(data)) {
      return [];
    }
    return data
      .map(item =>
        item && typeof item === 'object' && 'name' in item
          ? (item as { name?: unknown }).name
          : undefined,
      )
      .filter(
        (name): name is string => typeof name === 'string' && name.length > 0,
      );
  }

  private async makeGitHubRequest(endpoint: string, options: RequestInit = {}) {
    this.assertConfigured();
    const url = `${this.baseUrl}${endpoint}`;
    const headers = {
      Authorization: `token ${this.config.token}`,
      Accept: 'application/vnd.github.v3+json',
      'User-Agent': 'Pixuli',
      ...options.headers,
    };

    const response = await this.fetchFn(url, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(this.formatGitHubError(response.status, errorData));
    }

    return response.json();
  }

  /**
   * 获取图片尺寸信息
   * @param file 图片文件（web/desktop）或 URI（mobile）
   * @returns Promise<{ width: number; height: number }> 图片尺寸信息
   */
  async getImageDimensions(
    file: File | string,
  ): Promise<{ width: number; height: number }> {
    try {
      return await this.platformAdapter.getImageDimensions(file);
    } catch (error) {
      this.logger.warn(
        'Failed to get image dimensions, using default values:',
        error,
      );
      // 如果获取尺寸失败，使用默认值 0，后续可以通过 URL 获取
      return { width: 0, height: 0 };
    }
  }

  /**
   * 步骤1：上传图片文件到 GitHub
   * @param file 图片文件（web/desktop）或 URI（mobile）
   * @param fileName 文件名
   * @param description 图片描述
   * @returns Promise<{ sha: string; download_url: string; html_url: string }> GitHub API 响应
   */
  private async getContentFileSha(
    filePath: string,
  ): Promise<string | undefined> {
    try {
      const existingFile = await this.makeGitHubRequest(
        `/repos/${this.config.owner}/${this.config.repo}/contents/${this.encodeContentPath(filePath)}?ref=${encodeURIComponent(this.config.branch)}`,
      );
      if (Array.isArray(existingFile)) {
        return undefined;
      }
      return existingFile.sha;
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      const isNotFound =
        errorMessage.includes('404') ||
        errorMessage.includes('Not Found') ||
        errorMessage.includes('does not exist');
      if (isNotFound) {
        return undefined;
      }
      throw error;
    }
  }

  private async uploadImageFile(
    file: File | string,
    fileName: string,
    description?: string,
  ): Promise<{ sha: string; download_url: string; html_url: string }> {
    // 将文件转换为 base64
    const base64Content = await this.platformAdapter.fileToBase64(file);

    // 构建文件路径
    const filePath = this.joinRemotePath(fileName);
    const existingSha = await this.getContentFileSha(filePath);

    const requestBody: Record<string, string> = {
      message: existingSha
        ? `Update image: ${fileName}${description ? ` - ${description}` : ''}`
        : `Upload image: ${fileName}${description ? ` - ${description}` : ''}`,
      content: base64Content,
      branch: this.config.branch,
    };
    if (existingSha) {
      requestBody.sha = existingSha;
    }

    // 调用 GitHub API 上传文件
    const response = await this.makeGitHubRequest(
      `/repos/${this.config.owner}/${this.config.repo}/contents/${this.encodeContentPath(filePath)}`,
      {
        method: 'PUT',
        body: JSON.stringify(requestBody),
      },
    );

    return {
      sha: response.content.sha,
      download_url: response.content.download_url || '',
      html_url: response.content.html_url || '',
    };
  }

  /**
   * 步骤2：上传图片元数据到 GitHub
   * @param fileName 文件名
   * @param metadata 元数据对象
   * @returns Promise<void>
   */
  private async uploadAssetMetadata(
    fileName: string,
    metadata: AssetItem,
  ): Promise<void> {
    try {
      await this.persistImageMetadata(fileName, metadata);
    } catch (error) {
      this.logger.error('Failed to upload metadata:', error);
      // 元数据上传失败不应该阻止整个上传流程，但记录错误
      throw new Error(`上传元数据失败: ${error}`);
    }
  }

  /**
   * 上传图片到 GitHub（完整流程）
   *
   * 流程说明：
   * 1. 获取图片尺寸信息（作为元数据的一部分）
   * 2. 步骤1：上传图片文件到 GitHub
   * 3. 步骤2：上传图片元数据到 GitHub（包含尺寸信息）
   *
   * @param uploadData 上传数据
   * @returns Promise<AssetItem> 上传后的图片信息
   */
  async uploadAsset(uploadData: AssetUploadData): Promise<AssetItem> {
    this.assertConfigured();
    try {
      const file = uploadData.file;
      const name = uploadData.name;
      const description = uploadData.description;
      const tags = uploadData.tags;

      const storagePath =
        uploadData.storagePath ??
        (typeof file === 'string'
          ? name || file.split('/').pop() || 'image.jpg'
          : name || file.name);
      const displayName = name ?? storagePath.split('/').pop() ?? storagePath;

      // ========== 准备阶段：获取图片尺寸信息 ==========
      const imageDimensions = await this.getImageDimensions(file);
      const fileSize = await this.platformAdapter.getFileSize(file);
      const mimeType = await this.platformAdapter.getMimeType(
        file,
        displayName,
      );

      // ========== 步骤1：上传图片文件 ==========
      const uploadResponse = await this.uploadImageFile(
        file,
        storagePath,
        description,
      );

      const imageItem: AssetItem = {
        id:
          uploadResponse.sha ||
          `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        name: displayName,
        storagePath,
        url: uploadResponse.download_url,
        githubUrl: uploadResponse.html_url,
        size: fileSize,
        width: imageDimensions.width,
        height: imageDimensions.height,
        type: mimeType,
        tags: tags || [],
        description: description || '',
        createdAt:
          uploadData.captureMetadata?.takenAt ?? new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        captureMetadata: uploadData.captureMetadata,
      };

      // ========== 步骤2：上传图片元数据 ==========
      try {
        await this.uploadAssetMetadata(storagePath, imageItem);
      } catch (error) {
        this.logger.warn(
          'Image file uploaded successfully, but metadata upload failed:',
          error,
        );
        this.logger.warn(
          'You can update metadata later or it will be fetched from the image URL',
        );
      }

      return imageItem;
    } catch (error) {
      this.logger.error('Upload image failed:', error);
      throw new Error(`上传图片失败: ${error}`);
    }
  }

  // 删除图片
  async deleteAsset(path: string): Promise<void> {
    this.assertConfigured();
    try {
      const filePath = this.joinRemotePath(path);

      // 首先获取文件的SHA
      let fileInfo: { sha: string };
      try {
        fileInfo = await this.makeGitHubRequest(
          `/repos/${this.config.owner}/${this.config.repo}/contents/${this.encodeContentPath(filePath)}?ref=${encodeURIComponent(this.config.branch)}`,
        );
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        const isNotFound =
          errorMessage.includes('404') ||
          errorMessage.includes('Not Found') ||
          errorMessage.includes('not found');
        if (isNotFound) {
          // 远端已无此文件：幂等成功，避免拖垮整批 syncPush
          this.logger.warn(`Remote image already absent: ${path}`);
          return;
        }
        throw error;
      }

      // 删除文件
      await this.makeGitHubRequest(
        `/repos/${this.config.owner}/${this.config.repo}/contents/${this.encodeContentPath(filePath)}`,
        {
          method: 'DELETE',
          body: JSON.stringify({
            message: `Delete image: ${path}`,
            sha: fileInfo.sha,
            branch: this.config.branch,
          }),
        },
      );

      // 删除对应的元数据文件
      try {
        await this.deleteAssetMetadata(path);
      } catch (error) {
        this.logger.warn('Failed to delete metadata file:', error);
        // 不抛出错误，因为图片已经删除成功
      }
    } catch (error) {
      this.logger.error('Delete image failed:', error);
      throw new Error(`删除图片失败: ${error}`);
    }
  }

  private encodeJsonBase64(value: unknown): string {
    const jsonString = JSON.stringify(value, null, 2);
    return btoa(unescape(encodeURIComponent(jsonString)));
  }

  private decodeJsonBase64(base64Content: string): unknown {
    const binaryString = atob(base64Content);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    const content = new TextDecoder('utf-8').decode(bytes);
    return JSON.parse(content);
  }

  private async readRepoJsonFile(
    relativePath: string,
  ): Promise<{ data: unknown; sha: string } | null> {
    const filePath = this.joinRemotePath(relativePath);
    try {
      const existingFile = await this.makeGitHubRequest(
        `/repos/${this.config.owner}/${this.config.repo}/contents/${this.encodeContentPath(filePath)}?ref=${encodeURIComponent(this.config.branch)}`,
      );
      if (
        Array.isArray(existingFile) ||
        !existingFile.content ||
        !existingFile.sha
      ) {
        return null;
      }
      return {
        data: this.decodeJsonBase64(
          String(existingFile.content).replace(/\n/g, ''),
        ),
        sha: existingFile.sha,
      };
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      if (
        errorMessage.includes('404') ||
        errorMessage.includes('Not Found') ||
        errorMessage.includes('does not exist')
      ) {
        return null;
      }
      throw error;
    }
  }

  private async writeRepoJsonFile(
    relativePath: string,
    data: unknown,
    message: string,
    existingSha?: string,
  ): Promise<void> {
    const filePath = this.joinRemotePath(relativePath);
    const requestBody: Record<string, string> = {
      message,
      content: this.encodeJsonBase64(data),
      branch: this.config.branch,
    };
    if (existingSha) {
      requestBody.sha = existingSha;
    }
    await this.makeGitHubRequest(
      `/repos/${this.config.owner}/${this.config.repo}/contents/${this.encodeContentPath(filePath)}`,
      {
        method: 'PUT',
        body: JSON.stringify(requestBody),
      },
    );
  }

  private async loadDirManifest(dirPath: string): Promise<MetadataManifest> {
    const manifestPath = getDirManifestRelativePath(dirPath);
    const file = await this.readRepoJsonFile(manifestPath);
    if (!file) {
      return createEmptyManifest();
    }
    return parseMetadataManifest(file.data) ?? createEmptyManifest();
  }

  private async saveDirManifest(
    dirPath: string,
    manifest: MetadataManifest,
    summary: string,
  ): Promise<void> {
    const manifestPath = getDirManifestRelativePath(dirPath);
    const existing = await this.readRepoJsonFile(manifestPath);
    // 子目录清空后删掉 manifest，否则远端目录残留，拉取会把文件夹带回来
    if (dirPath && Object.keys(manifest.files).length === 0) {
      if (existing) {
        await this.makeGitHubRequest(
          `/repos/${this.config.owner}/${this.config.repo}/contents/${this.encodeContentPath(this.joinRemotePath(manifestPath))}`,
          {
            method: 'DELETE',
            body: JSON.stringify({
              message: `Delete metadata manifest: ${summary}`,
              sha: existing.sha,
              branch: this.config.branch,
            }),
          },
        );
      }
      return;
    }
    await this.writeRepoJsonFile(
      manifestPath,
      manifest,
      existing
        ? `Update metadata manifest: ${summary}`
        : `Create metadata manifest: ${summary}`,
      existing?.sha,
    );
  }

  private async deleteAssetMetadata(storagePath: string): Promise<void> {
    const dirPath = dirnameRelative(storagePath);
    const fileName = basenameRelative(storagePath);
    const manifest = await this.loadDirManifest(dirPath);
    if (!getManifestEntry(manifest, fileName)) {
      return;
    }
    const next = removeManifestEntry(manifest, fileName);
    await this.saveDirManifest(dirPath, next, storagePath);
  }

  private async getImageMetadata(
    storagePath: string,
  ): Promise<Record<string, unknown> | null> {
    const dirPath = dirnameRelative(storagePath);
    const fileName = basenameRelative(storagePath);
    const manifest = await this.loadDirManifest(dirPath);
    const entry = getManifestEntry(manifest, fileName);
    if (!entry) {
      return null;
    }
    return manifestEntryToRecord(entry);
  }

  private async persistImageMetadata(
    storagePath: string,
    metadata: Partial<AssetItem>,
  ): Promise<void> {
    const dirPath = dirnameRelative(storagePath);
    const fileName = basenameRelative(storagePath);
    const manifest = await this.loadDirManifest(dirPath);
    const existing = getManifestEntry(manifest, fileName);
    const merged = buildProviderSidecarPayload({
      id: existing?.id,
      name: metadata.name ?? existing?.name ?? fileName,
      description: metadata.description ?? existing?.description ?? '',
      tags: metadata.tags ?? existing?.tags ?? [],
      size: metadata.size ?? existing?.size ?? 0,
      width: metadata.width ?? existing?.width ?? 0,
      height: metadata.height ?? existing?.height ?? 0,
      updatedAt: new Date().toISOString(),
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      captureMetadata: metadata.captureMetadata ?? existing?.capture,
    } as AssetItem);
    const entry =
      parseManifestEntryRecord(merged) ??
      manifestEntryFromAssetFields({ name: fileName });
    const next = upsertManifestEntry(manifest, fileName, entry);
    await this.saveDirManifest(dirPath, next, storagePath);
  }

  private async collectImageFiles(
    dirRelative: string,
  ): Promise<Array<{ remotePath: string; item: any }>> {
    const dirPath = this.joinRemotePath(dirRelative);
    const response = await this.makeGitHubRequest(
      `/repos/${this.config.owner}/${this.config.repo}/contents/${this.encodeContentPath(dirPath)}?ref=${encodeURIComponent(this.config.branch)}`,
    );
    if (!Array.isArray(response)) {
      return [];
    }

    const manifest = await this.loadDirManifest(dirRelative);
    const results: Array<{ remotePath: string; item: any }> = [];
    for (const entry of response) {
      if (entry.name === '.metadata' || entry.name === SYNC_EXCLUDED_DIR) {
        continue;
      }
      if (entry.type === 'dir') {
        const subDir = dirRelative
          ? `${dirRelative}/${entry.name}`
          : entry.name;
        results.push(...(await this.collectImageFiles(subDir)));
        continue;
      }
      if (
        entry.type === 'file' &&
        isPullableSyncFile(entry.name, {
          listedInManifest: Boolean(getManifestEntry(manifest, entry.name)),
        })
      ) {
        const remotePath = dirRelative
          ? `${dirRelative}/${entry.name}`
          : entry.name;
        results.push({ remotePath, item: entry });
      }
    }
    return results;
  }

  // 获取图片列表
  async listAssets(options?: AssetListOptions): Promise<AssetItem[]> {
    this.assertConfigured();
    try {
      const recursive = options?.recursive ?? false;
      let imageEntries: Array<{ remotePath: string; item: any }>;

      if (recursive) {
        imageEntries = await this.collectImageFilesFromTree();
      } else {
        const response = await this.makeGitHubRequest(
          `/repos/${this.config.owner}/${this.config.repo}/contents/${this.encodeContentPath(this.joinRemotePath(''))}?ref=${encodeURIComponent(this.config.branch)}`,
        );
        imageEntries = (Array.isArray(response) ? response : [])
          .filter(
            (item: any) =>
              item.type === 'file' &&
              this.isKnownAssetName(item.name) &&
              item.name !== SYNC_EXCLUDED_DIR,
          )
          .map((item: any) => ({ remotePath: item.name, item }));
      }

      const manifestCache = new Map<string, MetadataManifest>();
      const loadManifestCached = async (dirPath: string) => {
        if (!manifestCache.has(dirPath)) {
          manifestCache.set(dirPath, await this.loadDirManifest(dirPath));
        }
        return manifestCache.get(dirPath)!;
      };

      const images = await Promise.all(
        imageEntries.map(async ({ remotePath, item }) => {
          let metadata: Record<string, unknown> | null = null;
          try {
            const dirPath = dirnameRelative(remotePath);
            const fileName = basenameRelative(remotePath);
            const manifest = await loadManifestCached(dirPath);
            const entry = getManifestEntry(manifest, fileName);
            metadata = entry ? manifestEntryToRecord(entry) : null;
          } catch (error) {
            this.logger.log(
              `Failed to fetch metadata for ${remotePath}:`,
              error,
            );
          }

          const fileName = basenameRelative(remotePath);
          return {
            id: (metadata?.id as string | undefined) || item.sha,
            name: (metadata?.name as string | undefined) || fileName,
            storagePath: remotePath,
            url: item.download_url || '',
            githubUrl: item.html_url || '',
            size: (metadata?.size as number | undefined) || item.size || 0,
            width: (metadata?.width as number | undefined) || 0,
            height: (metadata?.height as number | undefined) || 0,
            type: this.getMimeType(fileName),
            tags: (metadata?.tags as string[] | undefined) || [],
            description: (metadata?.description as string | undefined) || '',
            createdAt:
              (metadata?.createdAt as string | undefined) ||
              new Date().toISOString(),
            updatedAt:
              (metadata?.updatedAt as string | undefined) ||
              new Date().toISOString(),
          };
        }),
      );

      // 检查重复ID
      const idCounts = images.reduce(
        (acc: Record<string, number>, img: AssetItem) => {
          acc[img.id] = (acc[img.id] || 0) + 1;
          return acc;
        },
        {},
      );

      const duplicateIds = Object.entries(idCounts).filter(
        ([_, count]) => (count as number) > 1,
      );
      if (duplicateIds.length > 0) {
        this.logger.warn('发现重复的图片ID:', duplicateIds);
        // 为重复的ID添加后缀以确保唯一性
        const processedImages = images.map((img: AssetItem, index: number) => {
          if (idCounts[img.id] > 1) {
            return {
              ...img,
              id: `${img.id}-${index}`,
            };
          }
          return img;
        });
        return processedImages;
      }

      return images;
    } catch (error) {
      this.logger.error('Get image list failed:', error);
      throw new Error(`获取图片列表失败: ${error}`);
    }
  }

  // 更新图片信息（如标签、描述等）
  async updateAssetMetadata(
    path: string,
    metadata: Partial<Pick<AssetItem, 'name' | 'description' | 'tags'>>,
  ): Promise<AssetItem> {
    this.assertConfigured();
    try {
      await this.persistImageMetadata(path, metadata);
      return {
        id: path,
        name: metadata.name ?? path,
        url: this.getRawUrl(path),
        githubUrl: `https://github.com/${this.config.owner}/${this.config.repo}/blob/${this.config.branch}/${this.joinRemotePath(path)}`,
        size: 0,
        width: 0,
        height: 0,
        type: this.getMimeType(path),
        tags: metadata.tags ?? [],
        description: metadata.description ?? '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error('Update image info failed:', error);
      throw new Error(`更新图片信息失败: ${error}`);
    }
  }

  /** @deprecated 兼容 GitHubStorageService 方法名，新代码请用 StorageProvider API */
  async updateImageInfo(
    _imageId: string,
    fileName: string,
    metadata: Partial<Pick<AssetItem, 'name' | 'description' | 'tags'>>,
  ): Promise<void> {
    await this.updateAssetMetadata(fileName, metadata);
  }

  /**
   * 异步加载图片元数据并更新图片列表
   * @param images 图片列表
   * @param options 加载选项
   * @param options.forceRefresh 强制刷新，忽略缓存
   * @param options.backgroundUpdate 后台更新，使用缓存但后台检查更新
   */
  async loadAssetMetadata(
    images: AssetItem[],
    _options?: AssetMetadataLoadOptions,
  ): Promise<AssetItem[]> {
    try {
      // const { forceRefresh = false } = options || {};

      // 批量获取元数据
      const metadataPromises = images.map(async img => {
        try {
          const metadataPath = img.storagePath ?? img.name;
          const metadata = await this.getImageMetadata(metadataPath);
          if (metadata) {
            return {
              ...img,
              size:
                typeof metadata.size === 'number' ? metadata.size : img.size,
              width:
                typeof metadata.width === 'number' ? metadata.width : img.width,
              height:
                typeof metadata.height === 'number'
                  ? metadata.height
                  : img.height,
              tags: Array.isArray(metadata.tags)
                ? metadata.tags.filter(
                    (tag): tag is string => typeof tag === 'string',
                  )
                : img.tags,
              description:
                typeof metadata.description === 'string'
                  ? metadata.description
                  : img.description,
              updatedAt:
                typeof metadata.updatedAt === 'string'
                  ? metadata.updatedAt
                  : img.updatedAt,
              createdAt:
                typeof metadata.createdAt === 'string'
                  ? metadata.createdAt
                  : img.createdAt,
            };
          }
          return img;
        } catch (error) {
          this.logger.log(`Failed to load metadata for ${img.name}:`, error);
          return img;
        }
      });

      return await Promise.all(metadataPromises);
    } catch (error) {
      this.logger.error('Load image metadata failed:', error);
      // 即使加载元数据失败，也返回原始图片列表
      return images;
    }
  }

  async getSyncCursor(): Promise<string | null> {
    return this.syncCursor;
  }

  async readSyncTree(): Promise<RemoteSyncTreeFile | null> {
    this.assertConfigured();
    const file = await this.readRepoJsonFile(SYNC_TREE_RELATIVE_PATH);
    if (!file) {
      return null;
    }
    return parseSyncTree(file.data);
  }

  async writeSyncTree(tree: RemoteSyncTreeFile): Promise<void> {
    this.assertConfigured();
    const existing = await this.readRepoJsonFile(SYNC_TREE_RELATIVE_PATH);
    await this.writeRepoJsonFile(
      SYNC_TREE_RELATIVE_PATH,
      tree,
      existing
        ? `Update sync-tree (${tree.revision})`
        : `Create sync-tree (${tree.revision})`,
      existing?.sha,
    );
  }

  async syncPull(options?: SyncPullOptions): Promise<SyncPullResult> {
    const pathPrefix = (options?.pathPrefix ?? '').replace(/^\/+|\/+$/g, '');
    const shallow = options?.shallow === true;
    let images: AssetItem[];
    let folderKeys: string[] = [];

    if (shallow) {
      const listed = await this.listShallowLayer(pathPrefix);
      images = listed.images;
      folderKeys = listed.folderKeys;
    } else if (pathPrefix) {
      images = await this.listAssets({ path: pathPrefix, recursive: true });
    } else {
      images = await this.listAssets({ recursive: true });
    }

    const since = options?.since;
    const items = images
      .map(img => {
        const remotePath = img.storagePath ?? img.name;
        return {
          remotePath,
          action: 'update' as const,
          contentHash: img.id,
          metadata: {
            name: img.name,
            tags: img.tags,
            description: img.description,
            width: img.width,
            height: img.height,
            size: img.size,
            type: img.type,
            createdAt: img.createdAt,
            updatedAt: img.updatedAt,
            url: img.url,
          },
        };
      })
      .filter(item => {
        if (pathPrefix) {
          const remotePath = item.remotePath.replace(/^\/+/, '');
          if (
            remotePath !== pathPrefix &&
            !remotePath.startsWith(`${pathPrefix}/`)
          ) {
            return false;
          }
        }
        if (!since) {
          return true;
        }
        const updatedAt = item.metadata.updatedAt;
        if (!updatedAt) {
          return true;
        }
        return updatedAt > since;
      });

    this.syncCursor = new Date().toISOString();
    return { items, nextCursor: this.syncCursor, folderKeys };
  }

  /** 列举一层：本层可同步文件 + 直接子目录 */
  private async listShallowLayer(dirRelative: string): Promise<{
    images: AssetItem[];
    folderKeys: string[];
  }> {
    this.assertConfigured();
    const dirPath = this.joinRemotePath(dirRelative);
    let response: unknown;
    try {
      response = await this.makeGitHubRequest(
        `/repos/${this.config.owner}/${this.config.repo}/contents/${this.encodeContentPath(dirPath)}?ref=${encodeURIComponent(this.config.branch)}`,
      );
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      if (
        message.includes('404') ||
        message.includes('Not Found') ||
        message.includes('does not exist')
      ) {
        return { images: [], folderKeys: [] };
      }
      throw error;
    }
    if (!Array.isArray(response)) {
      return { images: [], folderKeys: [] };
    }

    const folderKeys: string[] = [];
    const fileEntries: Array<{ remotePath: string; item: any }> = [];
    const manifest = await this.loadDirManifest(dirRelative);
    for (const entry of response) {
      if (entry.name === '.metadata' || entry.name === SYNC_EXCLUDED_DIR) {
        continue;
      }
      if (entry.type === 'dir') {
        const sub = dirRelative ? `${dirRelative}/${entry.name}` : entry.name;
        folderKeys.push(sub);
        continue;
      }
      if (
        entry.type === 'file' &&
        isPullableSyncFile(entry.name, {
          listedInManifest: Boolean(getManifestEntry(manifest, entry.name)),
        })
      ) {
        const remotePath = dirRelative
          ? `${dirRelative}/${entry.name}`
          : entry.name;
        fileEntries.push({ remotePath, item: entry });
      }
    }

    const images: AssetItem[] = fileEntries.map(({ remotePath, item }) => {
      const fileName = basenameRelative(remotePath);
      const entry = getManifestEntry(manifest, fileName);
      const metadata = entry ? manifestEntryToRecord(entry) : null;
      return {
        id: (metadata?.id as string | undefined) || item.sha,
        name: (metadata?.name as string | undefined) || fileName,
        storagePath: remotePath,
        url: item.download_url || '',
        githubUrl: item.html_url || '',
        size: (metadata?.size as number | undefined) || item.size || 0,
        width: (metadata?.width as number | undefined) || 0,
        height: (metadata?.height as number | undefined) || 0,
        type: this.getMimeType(fileName),
        tags: (metadata?.tags as string[] | undefined) || [],
        description: (metadata?.description as string | undefined) || '',
        createdAt:
          (metadata?.createdAt as string | undefined) ||
          new Date().toISOString(),
        updatedAt:
          (metadata?.updatedAt as string | undefined) ||
          new Date().toISOString(),
      };
    });

    return { images, folderKeys };
  }

  private gitTransport() {
    return {
      request: (req: {
        method: 'GET' | 'POST' | 'PATCH';
        path: string;
        body?: unknown;
      }) =>
        this.makeGitHubRequest(req.path, {
          method: req.method,
          body: req.body === undefined ? undefined : JSON.stringify(req.body),
          headers: { 'Content-Type': 'application/json' },
        }),
    };
  }

  private async collectImageFilesFromTree(): Promise<
    Array<{ remotePath: string; item: any }>
  > {
    const blobs = await listRepoAssetBlobs(
      this.gitTransport(),
      {
        owner: this.config.owner,
        repo: this.config.repo,
        branch: this.config.branch,
        configRoot: this.config.path,
      },
      name => this.isKnownAssetName(name),
    );
    if (blobs === null) {
      return this.collectImageFiles('');
    }
    return blobs.map(blob => ({
      remotePath: blob.workspacePath,
      item: {
        sha: blob.sha,
        size: blob.size,
        name: basenameRelative(blob.workspacePath),
        type: 'file',
        download_url: this.getRawUrl(blob.workspacePath),
        html_url: `https://github.com/${this.config.owner}/${this.config.repo}/blob/${this.config.branch}/${this.joinRemotePath(blob.workspacePath)}`,
      },
    }));
  }

  async syncPush(items: SyncPushItem[]): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const startedAt = Date.now();
    console.info(`[pixuli.sync] github.syncPush.start items=${items.length}`);
    try {
      const committed = await commitSyncPush(
        this.gitTransport(),
        {
          owner: this.config.owner,
          repo: this.config.repo,
          branch: this.config.branch,
        },
        items,
        {
          toRepoPath: path => this.joinRemotePath(path),
          readManifest: dir => this.loadDirManifest(dir),
        },
      );
      if (committed) {
        console.info(
          `[pixuli.sync] github.syncPush.gitData ${Date.now() - startedAt}ms`,
          { items: items.length },
        );
        return;
      }
      console.info(
        `[pixuli.sync] github.syncPush.gitDataSkipped ${Date.now() - startedAt}ms`,
        { items: items.length },
      );
    } catch (error) {
      // 批量 Git Data 失败（如中文路径 / 删不存在文件 422）时退回 Contents API
      this.logger.warn(
        'Git Data syncPush failed; falling back to sequential Contents API:',
        error,
      );
      console.info(
        `[pixuli.sync] github.syncPush.fallback ${Date.now() - startedAt}ms`,
        { items: items.length },
      );
    }
    const sequentialStartedAt = Date.now();
    await this.syncPushSequential(items);
    console.info(
      `[pixuli.sync] github.syncPush.sequential ${Date.now() - sequentialStartedAt}ms`,
      { items: items.length, totalMs: Date.now() - startedAt },
    );
  }

  private async syncPushSequential(items: SyncPushItem[]): Promise<void> {
    for (const item of items) {
      if (item.action === 'delete') {
        await this.deleteAsset(item.remotePath);
        continue;
      }
      if (item.action === 'metadata') {
        await this.updateAssetMetadata(item.remotePath, item.metadata ?? {});
        continue;
      }
      if (!item.file) {
        throw new Error(`Missing file bytes for ${item.remotePath}`);
      }
      const file = new File([Uint8Array.from(item.file)], item.remotePath, {
        type: item.metadata?.type ?? this.getMimeType(item.remotePath),
      });
      await this.uploadAsset({
        file,
        name: item.metadata?.name,
        storagePath: item.remotePath,
        tags: item.metadata?.tags,
        description: item.metadata?.description,
      });
    }
  }

  private isKnownAssetName(fileName: string): boolean {
    return isSyncableAssetName(fileName);
  }

  private getMimeType(fileName: string): string {
    return guessMimeType(fileName);
  }
}
