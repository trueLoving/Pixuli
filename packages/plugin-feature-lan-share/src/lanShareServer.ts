import { strToU8, zipSync } from 'fflate';
import {
  basenameRelative,
  getManifestRelativePath,
  parseMetadataManifest,
} from '@pixuli/core/utils';
import { WORKSPACE_PATHS } from '@pixuli/core/vault';
import type {
  LanServerCapability,
  LanServerHandle,
  LanServerRequest,
  LanServerResponse,
  PluginAppApi,
} from '@pixuli/core/plugin-runtime';
import { buildImportTransferDeepLink } from './importDeepLink';
import {
  buildShareUrls,
  createShareToken,
  extractShareToken,
  guessMimeType,
  isShareTokenValid,
  LAN_SHARE_DEFAULT_PORT,
  sanitizeShareRelativePath,
} from './lanShareHelpers';
import {
  collectVaultShareFilePaths,
  listVaultShareDirectory,
  vaultDisplayNameForPath,
  type LanShareListEntry,
  type VaultShareIndexEntry,
} from './lanShareVaultView';
import {
  buildTransferManifest,
  buildTransferZipFilename,
  TRANSFER_MANIFEST_NAME,
} from './transferPackage';
import { renderLanShareBrowserPage } from './host/browserPage';
import type {
  LanShareLibrarySyncResult,
  LanShareStartResult,
  LanShareStatus,
} from './types';

/**
 * 局域网共享服务：路由、令牌、目录、文件与转移包都在插件内处理。
 * 端口监听与请求转发由宿主能力 `api.host.capabilities.lanServer` 提供；
 * 工作区文件经 PluginApi.app 的 Vault 读取。
 */
export interface LanShareController {
  getStatus(): LanShareStatus;
  start(preferredPort?: number): Promise<LanShareStartResult>;
  stop(): Promise<{ ok: boolean; status: LanShareStatus }>;
  rotateToken(): Promise<{ ok: boolean; status: LanShareStatus }>;
  prepareLibrarySync(): Promise<LanShareLibrarySyncResult>;
}

interface VaultShareSnapshot {
  entries: VaultShareIndexEntry[];
  folders: string[];
}

const EXPORT_TICKET_TTL_MS = 15 * 60 * 1000;

function corsHeaders(): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Expose-Headers':
      'Content-Disposition, X-Pixuli-Import-Ticket',
  };
}

function sendJson(status: number, body: unknown): LanServerResponse {
  return {
    status,
    headers: {
      ...corsHeaders(),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify(body),
  };
}

function sendText(
  status: number,
  body: string,
  contentType = 'text/plain; charset=utf-8',
): LanServerResponse {
  return {
    status,
    headers: {
      ...corsHeaders(),
      'Content-Type': contentType,
      'Cache-Control': 'no-store',
    },
    body,
  };
}

function sendZip(
  zip: Uint8Array,
  filename: string,
  ticketId?: string,
): LanServerResponse {
  const headers: Record<string, string> = {
    ...corsHeaders(),
    'Content-Type': 'application/zip',
    'Cache-Control': 'no-store',
    'Content-Disposition': `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
  };
  if (ticketId) headers['X-Pixuli-Import-Ticket'] = ticketId;
  return { status: 200, headers, body: zip };
}

/** 工作区相对路径：拒绝越界。内部元数据读取允许 `.pixuli` */
function safeRelative(relativePath: string): string | null {
  const normalized = relativePath.replace(/^[/\\]+/, '').replace(/\\/g, '/');
  if (normalized.split('/').some(part => part === '..')) return null;
  return normalized;
}

function basename(relativePath: string): string {
  const normalized = relativePath.replace(/\\/g, '/').replace(/\/+$/, '');
  return normalized.slice(normalized.lastIndexOf('/') + 1);
}

export function createLanShareController(
  app: PluginAppApi,
  capability: LanServerCapability,
): LanShareController {
  let server: LanServerHandle | null = null;
  let activeToken: string | null = null;
  const exportTickets = new Map<
    string,
    { paths: string[]; expiresAt: number }
  >();

  const adapter = () => app.getVault().adapter;
  const getWorkspaceRoot = () => app.getWorkspaceSnapshot().workspaceRootPath;

  async function readBytes(relativePath: string): Promise<Uint8Array | null> {
    const rel = safeRelative(relativePath);
    if (!rel) return null;
    try {
      if (!(await adapter().exists(rel))) return null;
      return await adapter().readFile(rel);
    } catch {
      return null;
    }
  }

  async function isFile(relativePath: string): Promise<boolean> {
    const rel = safeRelative(relativePath);
    if (!rel) return false;
    const slash = rel.lastIndexOf('/');
    const dir = slash >= 0 ? rel.slice(0, slash) : '';
    try {
      const files = await adapter().listFiles(dir);
      return files.some(file => file.replace(/\\/g, '/') === rel);
    } catch {
      return false;
    }
  }

  async function readJsonFileIfExists(
    relativePath: string,
  ): Promise<unknown | null> {
    const bytes = await readBytes(relativePath);
    if (!bytes) return null;
    try {
      return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
    } catch {
      return null;
    }
  }

  function pruneExportTickets(): void {
    const now = Date.now();
    for (const [id, ticket] of exportTickets) {
      if (ticket.expiresAt <= now) exportTickets.delete(id);
    }
  }

  function createExportTicket(paths: string[]): string {
    pruneExportTickets();
    const id = `${createShareToken()}${createShareToken()}`;
    exportTickets.set(id, {
      paths: [...paths],
      expiresAt: Date.now() + EXPORT_TICKET_TTL_MS,
    });
    return id;
  }

  function getExportTicketPaths(id: string): string[] | null {
    pruneExportTickets();
    return exportTickets.get(id)?.paths ?? null;
  }

  function getStatus(): LanShareStatus {
    const token = activeToken;
    const port = server?.port ?? null;
    const urls =
      server && port != null && token
        ? buildShareUrls(port, token, [...server.addresses])
        : [];
    return {
      running: Boolean(server),
      port,
      token,
      urls,
      rootPath: getWorkspaceRoot(),
      readOnly: true,
    };
  }

  /** 读 Vault 快照：与桌面端同一套 index / folders */
  async function readVaultShareSnapshot(): Promise<VaultShareSnapshot> {
    const indexRaw = (await readJsonFileIfExists(WORKSPACE_PATHS.index)) as {
      entries?: unknown;
    } | null;
    const foldersRaw = (await readJsonFileIfExists(
      WORKSPACE_PATHS.folders,
    )) as { folders?: unknown } | null;

    const entries: VaultShareIndexEntry[] = [];
    if (Array.isArray(indexRaw?.entries)) {
      for (const item of indexRaw.entries) {
        if (!item || typeof item !== 'object') continue;
        const record = item as Record<string, unknown>;
        if (
          typeof record.relativePath !== 'string' ||
          !record.relativePath.trim()
        ) {
          continue;
        }
        entries.push({
          relativePath: record.relativePath.replace(/\\/g, '/'),
          name:
            typeof record.name === 'string' && record.name.trim()
              ? record.name
              : basenameRelative(record.relativePath),
          size: typeof record.size === 'number' ? record.size : undefined,
          mimeType:
            typeof record.mimeType === 'string' ? record.mimeType : undefined,
          deletedAt:
            typeof record.deletedAt === 'string' ? record.deletedAt : undefined,
        });
      }
    }

    const folders = Array.isArray(foldersRaw?.folders)
      ? foldersRaw.folders.filter(
          (folder): folder is string =>
            typeof folder === 'string' && Boolean(folder.trim()),
        )
      : [];

    return { entries, folders };
  }

  async function listDirectory(
    relativeDir: string,
  ): Promise<LanShareListEntry[]> {
    const snapshot = await readVaultShareSnapshot();
    return listVaultShareDirectory(
      snapshot.entries,
      snapshot.folders,
      relativeDir,
    );
  }

  async function listAllLibraryFilePaths(): Promise<string[]> {
    const snapshot = await readVaultShareSnapshot();
    return snapshot.entries
      .filter(entry => !entry.deletedAt && entry.relativePath)
      .map(entry => entry.relativePath)
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  }

  async function readDiskManifestEntry(relativeFilePath: string): Promise<{
    name: string;
    description?: string;
    tags?: string[];
    width?: number;
    height?: number;
    size?: number;
    mimeType?: string;
    createdAt?: string;
    updatedAt?: string;
  }> {
    const fileName = basenameRelative(relativeFilePath);
    const fallback = { name: fileName, mimeType: guessMimeType(fileName) };
    try {
      const bytes = await readBytes(getManifestRelativePath(relativeFilePath));
      if (!bytes) return fallback;
      const manifest = parseMetadataManifest(
        JSON.parse(new TextDecoder().decode(bytes)) as unknown,
      );
      const entry = manifest?.files?.[fileName];
      if (!entry) return fallback;
      return {
        name: entry.name || fileName,
        description: entry.description,
        tags: entry.tags,
        width: entry.width,
        height: entry.height,
        size: entry.size,
        mimeType: entry.type || guessMimeType(fileName),
        createdAt: entry.createdAt,
        updatedAt: entry.updatedAt,
      };
    } catch {
      return fallback;
    }
  }

  async function collectExportFilePaths(
    relativePaths: string[],
  ): Promise<string[]> {
    const snapshot = await readVaultShareSnapshot();
    const candidates = collectVaultShareFilePaths(
      snapshot.entries,
      snapshot.folders,
      relativePaths,
    );
    const checked = await Promise.all(
      candidates.map(async rel => ((await isFile(rel)) ? rel : null)),
    );
    return checked.filter((rel): rel is string => rel !== null);
  }

  async function buildExportZip(
    relativePaths: string[],
  ): Promise<{ zip: Uint8Array; filename: string }> {
    const snapshot = await readVaultShareSnapshot();
    const filePaths = await collectExportFilePaths(relativePaths);
    const itemInputs: Parameters<typeof buildTransferManifest>[0] = [];

    for (const rel of filePaths) {
      const bytes = await readBytes(rel);
      if (!bytes) continue;
      const meta = await readDiskManifestEntry(rel);
      const vaultName = vaultDisplayNameForPath(snapshot.entries, rel);
      itemInputs.push({
        relativePath: rel,
        name: vaultName || meta.name || basenameRelative(rel),
        mimeType: meta.mimeType,
        description: meta.description,
        tags: meta.tags,
        width: meta.width,
        height: meta.height,
        size: meta.size ?? bytes.byteLength,
        createdAt: meta.createdAt,
        updatedAt: meta.updatedAt,
      });
    }

    if (itemInputs.length === 0) {
      throw new Error('No exportable files');
    }

    const manifest = buildTransferManifest(itemInputs);
    const archive: Record<string, Uint8Array> = {
      [TRANSFER_MANIFEST_NAME]: strToU8(
        `${JSON.stringify(manifest, null, 2)}\n`,
      ),
    };
    for (const item of manifest.items) {
      const bytes = await readBytes(item.relativePath);
      if (bytes) archive[item.archivePath] = bytes;
    }

    return {
      zip: zipSync(archive),
      filename: buildTransferZipFilename(manifest.itemCount),
    };
  }

  async function prepareLibraryExportTicket(): Promise<{
    ticketId: string;
    paths: string[];
    zip: Uint8Array;
    filename: string;
  }> {
    const paths = await listAllLibraryFilePaths();
    if (paths.length === 0) throw new Error('No exportable files');
    const { zip, filename } = await buildExportZip(paths);
    return { ticketId: createExportTicket(paths), paths, zip, filename };
  }

  function buildLibrarySyncDeepLinks(ticketId: string): string[] {
    const status = getStatus();
    if (!status.token || status.port == null) return [];
    return status.urls
      .map(shareUrl => {
        try {
          const parsed = new URL(shareUrl);
          const ticketUrl = `http://${parsed.hostname}${
            parsed.port ? `:${parsed.port}` : `:${status.port}`
          }/api/export/ticket?id=${encodeURIComponent(ticketId)}&token=${encodeURIComponent(status.token!)}`;
          return buildImportTransferDeepLink(ticketUrl, {
            strategy: 'replace',
            targetFolder: '',
            librarySync: true,
          });
        } catch {
          return '';
        }
      })
      .filter(Boolean);
  }

  function requireAuth(
    req: LanServerRequest,
    url: URL,
  ): LanServerResponse | null {
    if (!activeToken) return sendText(503, 'Share is not active');
    const provided = extractShareToken(url, req.headers.authorization);
    if (!isShareTokenValid(activeToken, provided)) {
      return sendText(
        401,
        'Unauthorized — open the link with token from Pixuli Desktop',
      );
    }
    return null;
  }

  function readRequestJson(req: LanServerRequest): unknown {
    const raw = req.body ? new TextDecoder().decode(req.body) : '';
    if (!raw.trim()) return null;
    return JSON.parse(raw) as unknown;
  }

  async function exportFailure(error: unknown): Promise<LanServerResponse> {
    return sendText(
      400,
      error instanceof Error ? error.message : 'export failed',
    );
  }

  async function handleRequest(
    req: LanServerRequest,
  ): Promise<LanServerResponse> {
    try {
      const host =
        req.headers.host ||
        `127.0.0.1:${server?.port ?? LAN_SHARE_DEFAULT_PORT}`;
      const url = new URL(req.url || '/', `http://${host}`);

      if (req.method === 'OPTIONS') {
        return { status: 204, headers: corsHeaders() };
      }

      if (url.pathname === '/api/health') {
        return sendJson(200, {
          ok: true,
          readOnly: true,
          running: Boolean(server),
        });
      }

      const denied = requireAuth(req, url);
      if (denied) return denied;

      const root = getWorkspaceRoot();
      if (!root) return sendText(503, 'Workspace root is not set');

      if (url.pathname === '/api/export/ticket' && req.method === 'GET') {
        const ticketId = (url.searchParams.get('id') || '').trim();
        if (!ticketId) return sendText(400, 'ticket id required');
        const paths = getExportTicketPaths(ticketId);
        if (!paths) return sendText(404, 'ticket expired or not found');
        try {
          const { zip, filename } = await buildExportZip(paths);
          return sendZip(zip, filename, ticketId);
        } catch (error) {
          return exportFailure(error);
        }
      }

      if (url.pathname === '/api/export/library' && req.method === 'POST') {
        try {
          const { zip, filename, ticketId } =
            await prepareLibraryExportTicket();
          return sendZip(zip, filename, ticketId);
        } catch (error) {
          return exportFailure(error);
        }
      }

      if (url.pathname === '/api/export' && req.method === 'POST') {
        const body = readRequestJson(req) as {
          paths?: unknown;
          scope?: unknown;
        } | null;
        if (body?.scope === 'library') {
          try {
            const { zip, filename, ticketId } =
              await prepareLibraryExportTicket();
            return sendZip(zip, filename, ticketId);
          } catch (error) {
            return exportFailure(error);
          }
        }
        const paths = Array.isArray(body?.paths)
          ? body.paths.filter((p): p is string => typeof p === 'string')
          : [];
        if (paths.length === 0) return sendText(400, 'paths required');
        try {
          const { zip, filename } = await buildExportZip(paths);
          return sendZip(zip, filename, createExportTicket(paths));
        } catch (error) {
          return exportFailure(error);
        }
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        return sendText(405, 'Method Not Allowed');
      }

      if (url.pathname === '/api/status') {
        return sendJson(200, {
          readOnly: true,
          rootName: basename(root),
          path: sanitizeShareRelativePath(url.searchParams.get('path')) ?? '',
        });
      }

      if (url.pathname === '/api/list') {
        const rel = sanitizeShareRelativePath(url.searchParams.get('path'));
        if (rel == null) return sendJson(400, { error: 'Invalid path' });
        let entries = await listDirectory(rel);
        const q = (url.searchParams.get('q') || '').trim().toLowerCase();
        if (q) {
          entries = entries.filter(e => e.name.toLowerCase().includes(q));
        }
        return sendJson(200, { path: rel, entries });
      }

      if (url.pathname === '/' || url.pathname === '/browse') {
        return sendText(
          200,
          renderLanShareBrowserPage(),
          'text/html; charset=utf-8',
        );
      }

      if (url.pathname === '/file') {
        const rel = sanitizeShareRelativePath(url.searchParams.get('path'));
        if (!rel) return sendText(400, 'Invalid path');
        if (!(await isFile(rel))) return sendText(404, 'Not found');
        const data = await readBytes(rel);
        if (!data) return sendText(404, 'Not found');
        const name = basename(rel);
        return {
          status: 200,
          headers: {
            'Content-Type': guessMimeType(name),
            'Cache-Control': 'no-store',
            'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(name)}`,
          },
          body: req.method === 'HEAD' ? undefined : data,
        };
      }

      return sendText(404, 'Not found');
    } catch (error) {
      return sendText(
        500,
        error instanceof Error ? error.message : 'Internal error',
      );
    }
  }

  async function start(preferredPort?: number): Promise<LanShareStartResult> {
    if (server) return { ok: true, status: getStatus() };
    if (!getWorkspaceRoot()) {
      return {
        ok: false,
        error: 'Workspace root is not set',
        status: getStatus(),
      };
    }
    activeToken = createShareToken();
    try {
      server = await capability.start({
        preferredPort: preferredPort || LAN_SHARE_DEFAULT_PORT,
        handle: handleRequest,
      });
      return { ok: true, status: getStatus() };
    } catch (error) {
      activeToken = null;
      server = null;
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'start failed',
        status: getStatus(),
      };
    }
  }

  async function stop(): Promise<{ ok: boolean; status: LanShareStatus }> {
    const current = server;
    server = null;
    activeToken = null;
    exportTickets.clear();
    await current?.stop();
    return { ok: true, status: getStatus() };
  }

  return {
    getStatus,
    start,
    stop,
    async rotateToken() {
      if (!server) return { ok: false, status: getStatus() };
      activeToken = createShareToken();
      return { ok: true, status: getStatus() };
    },
    async prepareLibrarySync() {
      if (!server || !activeToken) {
        return {
          ok: false,
          error: 'Share is not active',
          status: getStatus(),
        };
      }
      if (!getWorkspaceRoot()) {
        return {
          ok: false,
          error: 'Workspace root is not set',
          status: getStatus(),
        };
      }
      try {
        const { ticketId, paths } = await prepareLibraryExportTicket();
        const deepLinks = buildLibrarySyncDeepLinks(ticketId);
        if (deepLinks.length === 0) {
          return {
            ok: false,
            error: 'No LAN address',
            status: getStatus(),
          };
        }
        return {
          ok: true,
          status: getStatus(),
          ticketId,
          itemCount: paths.length,
          deepLinks,
        };
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : 'prepare failed',
          status: getStatus(),
        };
      }
    },
  };
}

let activeController: LanShareController | null = null;

/** 当前已加载插件的控制器；宿主不支持局域网服务或插件未加载时为 null */
export function getLanShareController(): LanShareController | null {
  return activeController;
}

export function setLanShareController(
  controller: LanShareController | null,
): void {
  activeController = controller;
}
