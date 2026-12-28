/** Capacitor Directory.Data 下的工作区模式 workspace-mode.json */

export const MOBILE_WORKSPACE_MODE_PATH = 'workspace-mode.json';

async function getFilesystem() {
  const { Filesystem, Directory, Encoding } = await import(
    '@capacitor/filesystem'
  );
  return { Filesystem, Directory, Encoding };
}

export async function readMobileWorkspaceModeText(): Promise<{
  text: string | null;
  failed?: boolean;
}> {
  try {
    const { Filesystem, Directory, Encoding } = await getFilesystem();
    const result = await Filesystem.readFile({
      path: MOBILE_WORKSPACE_MODE_PATH,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
    });
    return { text: typeof result.data === 'string' ? result.data : null };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/not found|does not exist|no such file/i.test(message)) {
      return { text: null };
    }
    return { text: null, failed: true };
  }
}

export async function writeMobileWorkspaceModeText(
  text: string,
): Promise<void> {
  const { Filesystem, Directory, Encoding } = await getFilesystem();
  await Filesystem.writeFile({
    path: MOBILE_WORKSPACE_MODE_PATH,
    directory: Directory.Data,
    data: text,
    encoding: Encoding.UTF8,
  });
}
