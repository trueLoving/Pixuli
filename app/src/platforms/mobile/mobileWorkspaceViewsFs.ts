/** Capacitor Directory.Data 下的同库多视图 workspace-views.json */

export const MOBILE_WORKSPACE_VIEWS_PATH = 'workspace-views.json';

async function getFilesystem() {
  const { Filesystem, Directory, Encoding } = await import(
    '@capacitor/filesystem'
  );
  return { Filesystem, Directory, Encoding };
}

export async function readMobileWorkspaceViewsText(): Promise<{
  text: string | null;
  failed?: boolean;
}> {
  try {
    const { Filesystem, Directory, Encoding } = await getFilesystem();
    const result = await Filesystem.readFile({
      path: MOBILE_WORKSPACE_VIEWS_PATH,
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

export async function writeMobileWorkspaceViewsText(
  text: string,
): Promise<void> {
  const { Filesystem, Directory, Encoding } = await getFilesystem();
  await Filesystem.writeFile({
    path: MOBILE_WORKSPACE_VIEWS_PATH,
    directory: Directory.Data,
    data: text,
    encoding: Encoding.UTF8,
  });
}
