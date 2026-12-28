/** Capacitor Directory.Data 下的工作区会话列表 workspace-sessions.json */

export const MOBILE_WORKSPACE_SESSIONS_PATH = 'workspace-sessions.json';

async function getFilesystem() {
  const { Filesystem, Directory, Encoding } = await import(
    '@capacitor/filesystem'
  );
  return { Filesystem, Directory, Encoding };
}

export async function readMobileWorkspaceSessionsText(): Promise<{
  text: string | null;
  failed?: boolean;
}> {
  try {
    const { Filesystem, Directory, Encoding } = await getFilesystem();
    const result = await Filesystem.readFile({
      path: MOBILE_WORKSPACE_SESSIONS_PATH,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
    });
    return { text: typeof result.data === 'string' ? result.data : null };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // 文件不存在属于首次启动；其它读取失败不能当作缺失，避免用旧数据覆盖
    if (/not found|does not exist|no such file/i.test(message)) {
      return { text: null };
    }
    return { text: null, failed: true };
  }
}

export async function writeMobileWorkspaceSessionsText(
  text: string,
): Promise<void> {
  const { Filesystem, Directory, Encoding } = await getFilesystem();
  await Filesystem.writeFile({
    path: MOBILE_WORKSPACE_SESSIONS_PATH,
    directory: Directory.Data,
    data: text,
    encoding: Encoding.UTF8,
  });
}
