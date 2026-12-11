import type { AssetItem, AssetUploadData } from '@pixuli/core/types';
import type { GiteeConfig } from './types';
import {
  basenameRelative,
  buildProviderSidecarPayload,
  createEmptyManifest,
  dirnameRelative,
  getDirManifestRelativePath,
  getManifestEntry,
  guessMimeType,
  manifestEntryFromAssetFields,
  manifestEntryToRecord,
  parseManifestEntryRecord,
  parseMetadataManifest,
  removeManifestEntry,
  upsertManifestEntry,
  type MetadataManifest,
} from '@pixuli/core/utils';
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
  LinkKind,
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
import { giteeManifest } from './manifest';

function narrowGiteeConfig(
  config: StorageProviderConfig | GiteeConfig,
): GiteeConfig {
  const { owner, repo, branch, token, path } = config;

  if (
    typeof owner !== 'string' ||
    typeof repo !== 'string' ||
    typeof branch !== 'string' ||
    typeof token !== 'string' ||
    typeof path !== 'string'
  ) {
    throw new Error('Invalid Gitee storage provider config');
  }

  return { owner, repo, branch, token, path };
}

function mapGiteeRepo(item: unknown): RemoteRepositoryRef | null {
  if (!item || typeof item !== 'object') {
    return null;
  }
  const record = item as {
    name?: unknown;
    path?: unknown;
    full_name?: unknown;
    private?: unknown;
    default_branch?: unknown;
    owner?: { login?: unknown };
    namespace?: { path?: unknown };
  };
  const name =
    (typeof record.path === 'string' && record.path) ||
    (typeof record.name === 'string' ? record.name : '');
  const fullName = typeof record.full_name === 'string' ? record.full_name : '';
  const ownerFromOwner =
    typeof record.owner?.login === 'string' ? record.owner.login : '';
  const ownerFromNamespace =
    typeof record.namespace?.path === 'string' ? record.namespace.path : '';
  const owner =
    ownerFromOwner ||
    ownerFromNamespace ||
    (fullName.includes('/') ? fullName.split('/')[0] : '');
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

export class GiteeStorageProvider
  implements StorageProviderWithMetadata, StorageProviderDiscovery
{
  readonly manifest = giteeManifest;

  private config!: GiteeConfig;
  private readonly baseUrl = 'https://gitee.com/api/v5';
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
    this.config = narrowGiteeConfig(config);
  }

  private assertConfigured(): void {
    if (!this.config) {
      throw new Error('Gitee storage provider is not configured');
    }
  }

  private joinRemotePath(relativePath: string): string {
    return joinConfigRoot(this.config.path, relativePath);
  }

  private async requestWithToken(
    token: string,
    endpoint: string,
    options: RequestInit = {},
  ): Promise<Response> {
    let url: string;
    if (endpoint.includes('?')) {
      url = `${this.baseUrl}${endpoint}&access_token=${encodeURIComponent(token)}`;
    } else {
      url = `${this.baseUrl}${endpoint}?access_token=${encodeURIComponent(token)}`;
    }
    return this.fetchFn(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers as Record<string, string>),
      },
    });
  }

  private async readGiteeError(
    response: Response,
    fallback: string,
  ): Promise<string> {
    const errorText = await response.text();
    try {
      const errorData = JSON.parse(errorText) as { message?: unknown };
      if (typeof errorData.message === 'string' && errorData.message) {
        return errorData.message;
      }
    } catch {
      // keep fallback
    }
    return errorText ? `${fallback} - ${errorText}` : fallback;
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
        message: await this.readGiteeError(
          response,
          `Gitee API error: ${response.status}`,
        ),
      };
    }
    const data = (await response.json()) as { login?: unknown };
    return {
      ok: true,
      login: typeof data.login === 'string' ? data.login : undefined,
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
        `/user/repos?type=all&sort=updated&per_page=${perPage}&page=${page}`,
      );
      if (!response.ok) {
        throw new Error(
          await this.readGiteeError(
            response,
            `Gitee API error: ${response.status}`,
          ),
        );
      }
      const data = (await response.json()) as unknown;
      if (!Array.isArray(data) || data.length === 0) {
        break;
      }
      for (const item of data) {
        const mapped = mapGiteeRepo(item);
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
        await this.readGiteeError(
          response,
          `Gitee API error: ${response.status}`,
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

  getRawUrl(path: string): string {
    return this.buildPublicUrl(path);
  }

  /** pull 用带 access_token 的 API，避免公网 raw 对私有仓失败 */
  async downloadRemoteFile(remotePath: string): Promise<Uint8Array> {
    this.assertConfigured();
    const filePath = this.joinRemotePath(remotePath);
    const encodedPath = filePath
      .split('/')
      .map(segment => encodeURIComponent(segment))
      .join('/');
    const endpoint = `/repos/${this.config.owner}/${this.config.repo}/raw/${encodedPath}?ref=${encodeURIComponent(this.config.branch)}&access_token=${encodeURIComponent(this.config.token)}`;
    const response = await this.fetchFn(`${this.baseUrl}${endpoint}`, {
      method: 'GET',
    });
    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(
        `Failed to download ${remotePath}: ${response.status} ${errorText}`,
      );
    }
    return new Uint8Array(await response.arrayBuffer());
  }

  buildPublicUrl(remotePath: string): string {
    this.assertConfigured();
    const filePath = this.joinRemotePath(remotePath);
    return this.buildRawUrl(
      this.config.owner,
      this.config.repo,
      this.config.branch,
      filePath,
    );
  }

  resolveLinkKind(url: string): LinkKind {
    if (url.startsWith('blob:') || url.startsWith('file:')) {
      return 'local';
    }
    return 'remote-raw';
  }

  /**
   * 将 Gitee API 返回的 download_url 转换为 raw URL 格式
   */
  private buildRawUrl(
    owner: string,
    repo: string,
    branch: string,
    path: string,
  ): string {
    // Gitee raw URL 格式: https://gitee.com/{owner}/{repo}/raw/{branch}/{path}
    // 注意：path 需要正确编码，但不需要对整个路径进行编码
    const encodedPath = path
      .split('/')
      .map(segment => encodeURIComponent(segment))
      .join('/');
    const rawPath = `/${owner}/${repo}/raw/${encodeURIComponent(branch)}/${encodedPath}`;
    return `https://gitee.com${rawPath}`;
  }

  private async makeGiteeRequest(
    endpoint: string,
    options: RequestInit = {},
  ): Promise<any> {
    this.assertConfigured();
    let url: string;
    if (endpoint.includes('?')) {
      // endpoint 已经包含查询参数，使用 & 连接 access_token
      url = `${this.baseUrl}${endpoint}&access_token=${encodeURIComponent(this.config.token)}`;
    } else {
      // endpoint 没有查询参数，使用 ? 连接 access_token
      url = `${this.baseUrl}${endpoint}?access_token=${encodeURIComponent(this.config.token)}`;
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    const response = await this.fetchFn(url, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const errorText = await response.text();
      let errorData: any = {};
      try {
        errorData = JSON.parse(errorText);
      } catch {
        // 如果解析失败，使用原始文本
      }
      throw new Error(
        errorData.message ||
          `Gitee API 错误: ${response.status} ${response.statusText} - ${errorText}`,
      );
    }

    // 处理空响应
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      return await response.json();
    }
    return null;
  }

  /**
   * 获取文件的 SHA 值
   */
  private async getFileSha(
    path: string,
    branch: string,
  ): Promise<string | null> {
    try {
      const endpoint = `/repos/${this.config.owner}/${this.config.repo}/contents/${encodeURIComponent(path)}?ref=${encodeURIComponent(branch)}`;
      const response = await this.makeGiteeRequest(endpoint, {
        method: 'GET',
      });

      // Gitee API 返回的数据结构：
      // 单个文件时返回对象，包含 sha 字段
      // 目录时返回数组
      if (!response || Array.isArray(response)) {
        return null;
      }

      return response.sha || null;
    } catch (error: any) {
      // 文件不存在时返回 null，不抛出错误
      if (error.message?.includes('404') || error.message?.includes('401')) {
        return null;
      }
      throw error;
    }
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
   * 步骤1：上传图片文件到 Gitee
   * @param file 图片文件（web/desktop）或 URI（mobile）
   * @param fileName 文件名
   * @param description 图片描述
   * @returns Promise<{ sha: string; downloadUrl: string; htmlUrl: string }> Gitee API 响应
   */
  private async uploadImageFile(
    file: File | string,
    fileName: string,
    description?: string,
  ): Promise<{ sha: string; downloadUrl: string; htmlUrl: string }> {
    // 将文件转换为 base64
    const base64Content = await this.platformAdapter.fileToBase64(file);

    // 构建文件路径
    const filePath = this.joinRemotePath(fileName);

    // 首先检查文件是否已存在
    const existingSha = await this.getFileSha(filePath, this.config.branch);

    const requestBody: any = {
      message: existingSha
        ? `Update image: ${fileName}${description ? ` - ${description}` : ''}`
        : `Add image: ${fileName}${description ? ` - ${description}` : ''}`,
      content: base64Content,
      branch: this.config.branch,
    };

    if (existingSha) {
      requestBody.sha = existingSha;
    }

    // 调用 Gitee API 上传文件
    const endpoint = `/repos/${this.config.owner}/${this.config.repo}/contents/${encodeURIComponent(filePath)}`;
    const response = await this.makeGiteeRequest(endpoint, {
      method: 'POST',
      body: JSON.stringify(requestBody),
    });

    // 使用 raw URL 替代 API 返回的 download_url，避免跨域问题
    const rawUrl = this.buildRawUrl(
      this.config.owner,
      this.config.repo,
      this.config.branch,
      filePath,
    );

    return {
      sha: response.content?.sha || '',
      downloadUrl: rawUrl,
      htmlUrl: response.content?.html_url || '',
    };
  }

  /**
   * 步骤2：上传图片元数据到 Gitee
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
   * 上传图片到 Gitee（完整流程）
   *
   * 流程说明：
   * 1. 获取图片尺寸信息（作为元数据的一部分）
   * 2. 步骤1：上传图片文件到 Gitee
   * 3. 步骤2：上传图片元数据到 Gitee（包含尺寸信息）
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

      const imageDimensions = await this.getImageDimensions(file);
      const fileSize = await this.platformAdapter.getFileSize(file);
      const mimeType = await this.platformAdapter.getMimeType(
        file,
        displayName,
      );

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
        url: uploadResponse.downloadUrl,
        githubUrl: uploadResponse.htmlUrl,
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

      // 获取文件的当前 SHA
      const sha = await this.getFileSha(filePath, this.config.branch);
      if (!sha) {
        // 远端已无此文件：幂等成功，避免拖垮整批 syncPush
        this.logger.warn(`Remote image already absent: ${path}`);
        return;
      }

      // 删除文件
      const endpoint = `/repos/${this.config.owner}/${this.config.repo}/contents/${encodeURIComponent(filePath)}`;
      await this.makeGiteeRequest(endpoint, {
        method: 'DELETE',
        body: JSON.stringify({
          message: `Delete image: ${path}`,
          sha,
          branch: this.config.branch,
        }),
      });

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
    const endpoint = `/repos/${this.config.owner}/${this.config.repo}/contents/${encodeURIComponent(filePath)}?ref=${encodeURIComponent(this.config.branch)}`;
    try {
      const existingFile = await this.makeGiteeRequest(endpoint, {
        method: 'GET',
      });
      if (
        !existingFile ||
        Array.isArray(existingFile) ||
        !existingFile.content ||
        !existingFile.sha
      ) {
        return null;
      }
      return {
        data: this.decodeJsonBase64(String(existingFile.content)),
        sha: existingFile.sha,
      };
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      if (
        errorMessage.includes('404') ||
        errorMessage.includes('401') ||
        errorMessage.includes('Not Found')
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
    const endpoint = `/repos/${this.config.owner}/${this.config.repo}/contents/${encodeURIComponent(filePath)}`;
    const requestBody: Record<string, string> = {
      message,
      content: this.encodeJsonBase64(data),
      branch: this.config.branch,
    };
    if (existingSha) {
      requestBody.sha = existingSha;
    }
    await this.makeGiteeRequest(endpoint, {
      method: existingSha ? 'PUT' : 'POST',
      body: JSON.stringify(requestBody),
    });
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
        await this.makeGiteeRequest(
          `/repos/${this.config.owner}/${this.config.repo}/contents/${encodeURIComponent(this.joinRemotePath(manifestPath))}`,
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
    const endpoint = `/repos/${this.config.owner}/${this.config.repo}/contents/${encodeURIComponent(dirPath)}?ref=${this.config.branch}`;
    const response = await this.makeGiteeRequest(endpoint, { method: 'GET' });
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
        const endpoint = `/repos/${this.config.owner}/${this.config.repo}/contents/${encodeURIComponent(this.joinRemotePath(''))}?ref=${this.config.branch}`;
        const response = await this.makeGiteeRequest(endpoint, {
          method: 'GET',
        });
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

      const defaultDate = new Date().toISOString();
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
          const filePath = this.joinRemotePath(remotePath);
          const rawUrl = this.buildRawUrl(
            this.config.owner,
            this.config.repo,
            this.config.branch,
            filePath,
          );

          return {
            id: (metadata?.id as string | undefined) || item.sha,
            name: (metadata?.name as string | undefined) || fileName,
            storagePath: remotePath,
            url: rawUrl,
            githubUrl: item.html_url || '',
            size: (metadata?.size as number | undefined) || item.size || 0,
            width: (metadata?.width as number | undefined) || 0,
            height: (metadata?.height as number | undefined) || 0,
            type: this.getMimeType(fileName),
            tags: (metadata?.tags as string[] | undefined) || [],
            description: (metadata?.description as string | undefined) || '',
            createdAt:
              (metadata?.createdAt as string | undefined) || defaultDate,
            updatedAt:
              (metadata?.updatedAt as string | undefined) || defaultDate,
          };
        }),
      );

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
        return images.map((img: AssetItem, index: number) => {
          if (idCounts[img.id] > 1) {
            return { ...img, id: `${img.id}-${index}` };
          }
          return img;
        });
      }

      return images;
    } catch (error) {
      this.logger.error('Get image list failed:', error);
      throw new Error(`获取图片列表失败: ${error}`);
    }
  }

  async updateAssetMetadata(
    path: string,
    metadata: Partial<Pick<AssetItem, 'name' | 'description' | 'tags'>> & {
      id?: string;
      size?: number;
      width?: number;
      height?: number;
      createdAt?: string;
      updatedAt?: string;
    },
  ): Promise<AssetItem> {
    this.assertConfigured();
    try {
      await this.persistImageMetadata(path, metadata);
      const filePath = this.joinRemotePath(path);
      return {
        id: metadata.id ?? path,
        name: metadata.name ?? path,
        url: this.buildRawUrl(
          this.config.owner,
          this.config.repo,
          this.config.branch,
          filePath,
        ),
        githubUrl: `https://gitee.com/${this.config.owner}/${this.config.repo}/blob/${this.config.branch}/${filePath}`,
        size: metadata.size ?? 0,
        width: metadata.width ?? 0,
        height: metadata.height ?? 0,
        type: this.getMimeType(path),
        tags: metadata.tags ?? [],
        description: metadata.description ?? '',
        createdAt: metadata.createdAt ?? new Date().toISOString(),
        updatedAt: metadata.updatedAt ?? new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error('Update image info failed:', error);
      throw new Error(`更新图片信息失败: ${error}`);
    }
  }

  /** @deprecated 兼容 GiteeStorageService 方法名，新代码请用 StorageProvider API */
  async updateImageInfo(
    _imageId: string,
    fileName: string,
    metadata: Partial<Pick<AssetItem, 'name' | 'description' | 'tags'>> & {
      id?: string;
      size?: number;
      width?: number;
      height?: number;
      createdAt?: string;
      updatedAt?: string;
    },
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

  private async listShallowLayer(dirRelative: string): Promise<{
    images: AssetItem[];
    folderKeys: string[];
  }> {
    this.assertConfigured();
    const dirPath = this.joinRemotePath(dirRelative);
    let response: unknown;
    try {
      const endpoint = `/repos/${this.config.owner}/${this.config.repo}/contents/${encodeURIComponent(dirPath)}?ref=${this.config.branch}`;
      response = await this.makeGiteeRequest(endpoint, { method: 'GET' });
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

    const defaultDate = new Date().toISOString();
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
        giteeUrl: item.html_url || '',
        size: (metadata?.size as number | undefined) || item.size || 0,
        width: (metadata?.width as number | undefined) || 0,
        height: (metadata?.height as number | undefined) || 0,
        type: this.getMimeType(fileName),
        tags: (metadata?.tags as string[] | undefined) || [],
        description: (metadata?.description as string | undefined) || '',
        createdAt: (metadata?.createdAt as string | undefined) || defaultDate,
        updatedAt: (metadata?.updatedAt as string | undefined) || defaultDate,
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
        this.makeGiteeRequest(req.path, {
          method: req.method,
          body: req.body === undefined ? undefined : JSON.stringify(req.body),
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
        html_url: `https://gitee.com/${this.config.owner}/${this.config.repo}/blob/${this.config.branch}/${this.joinRemotePath(blob.workspacePath)}`,
      },
    }));
  }

  async syncPush(items: SyncPushItem[]): Promise<void> {
    if (items.length === 0) {
      return;
    }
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
      return;
    }
    await this.syncPushSequential(items);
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
