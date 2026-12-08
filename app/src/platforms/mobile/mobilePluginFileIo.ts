/**
 * Capacitor Filesystem 经 JS Bridge 传大字符串会触发 Android
 * TransactionTooLargeException（约 1MB）。笔记等插件的 main.mjs 可达数 MB，
 * 读写都需分块。
 */

export const MOBILE_PLUGIN_IO_CHUNK = 256 * 1024;

type FilesystemModule = typeof import('@capacitor/filesystem');

async function getFilesystem(): Promise<{
  Filesystem: FilesystemModule['Filesystem'];
  Directory: FilesystemModule['Directory'];
  Encoding: FilesystemModule['Encoding'];
}> {
  const { Filesystem, Directory, Encoding } = await import(
    '@capacitor/filesystem'
  );
  return { Filesystem, Directory, Encoding };
}

function normalizeRelativePath(path: string): string {
  return path.replace(/^\/+|\/+$/g, '').replace(/\\/g, '/');
}

/** 文本分块写入 Directory.Data（首块 write，后续 append）。 */
export async function writeMobilePluginText(
  relativePath: string,
  text: string,
): Promise<void> {
  const { Filesystem, Directory, Encoding } = await getFilesystem();
  const path = normalizeRelativePath(relativePath);
  if (text.length === 0) {
    await Filesystem.writeFile({
      path,
      directory: Directory.Data,
      data: '',
      encoding: Encoding.UTF8,
    });
    return;
  }

  const first = text.slice(0, MOBILE_PLUGIN_IO_CHUNK);
  await Filesystem.writeFile({
    path,
    directory: Directory.Data,
    data: first,
    encoding: Encoding.UTF8,
  });
  for (
    let offset = MOBILE_PLUGIN_IO_CHUNK;
    offset < text.length;
    offset += MOBILE_PLUGIN_IO_CHUNK
  ) {
    await Filesystem.appendFile({
      path,
      directory: Directory.Data,
      data: text.slice(offset, offset + MOBILE_PLUGIN_IO_CHUNK),
      encoding: Encoding.UTF8,
    });
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/** 二进制分块写入（无 encoding，按 base64）。 */
export async function writeMobilePluginBytes(
  relativePath: string,
  bytes: Uint8Array,
): Promise<void> {
  const { Filesystem, Directory } = await getFilesystem();
  const path = normalizeRelativePath(relativePath);
  if (bytes.byteLength === 0) {
    await Filesystem.writeFile({
      path,
      directory: Directory.Data,
      data: '',
    });
    return;
  }

  // base64 膨胀约 4/3；按原始字节切块，使每段 base64 仍远小于 Binder 限制
  const byteChunk = Math.floor((MOBILE_PLUGIN_IO_CHUNK * 3) / 4);
  const first = bytes.subarray(0, Math.min(byteChunk, bytes.byteLength));
  await Filesystem.writeFile({
    path,
    directory: Directory.Data,
    data: bytesToBase64(first),
  });
  for (let offset = byteChunk; offset < bytes.byteLength; offset += byteChunk) {
    const slice = bytes.subarray(
      offset,
      Math.min(offset + byteChunk, bytes.byteLength),
    );
    await Filesystem.appendFile({
      path,
      directory: Directory.Data,
      data: bytesToBase64(slice),
    });
  }
}

/**
 * 读取插件文本。优先 readFileInChunks（原生端），避免大文件一次过桥。
 */
export async function readMobilePluginText(
  relativePath: string,
): Promise<string> {
  const { Filesystem, Directory, Encoding } = await getFilesystem();
  const path = normalizeRelativePath(relativePath);

  if (typeof Filesystem.readFileInChunks === 'function') {
    return await new Promise<string>((resolve, reject) => {
      const parts: string[] = [];
      void Filesystem.readFileInChunks(
        {
          path,
          directory: Directory.Data,
          encoding: Encoding.UTF8,
          chunkSize: MOBILE_PLUGIN_IO_CHUNK,
        },
        (chunk, err) => {
          if (err) {
            reject(err instanceof Error ? err : new Error(String(err)));
            return;
          }
          if (
            chunk == null ||
            chunk.data == null ||
            (typeof chunk.data === 'string' && chunk.data.length === 0)
          ) {
            resolve(parts.join(''));
            return;
          }
          parts.push(String(chunk.data));
        },
      ).catch(reject);
    });
  }

  const result = await Filesystem.readFile({
    path,
    directory: Directory.Data,
    encoding: Encoding.UTF8,
  });
  return String(result.data);
}

export function looksLikePluginTextPath(relativePath: string): boolean {
  return /\.(json|mjs|js|cjs|ts|tsx|css|md|txt|html|svg)$/i.test(relativePath);
}
