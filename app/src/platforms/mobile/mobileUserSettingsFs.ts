/** Capacitor Directory.Data 下的用户层 settings.json（与 plugins/ 同级） */

export const MOBILE_USER_SETTINGS_PATH = 'settings.json';

async function getFilesystem() {
  const { Filesystem, Directory, Encoding } = await import(
    '@capacitor/filesystem'
  );
  return { Filesystem, Directory, Encoding };
}

export async function readMobileUserSettingsText(): Promise<string | null> {
  try {
    const { Filesystem, Directory, Encoding } = await getFilesystem();
    const result = await Filesystem.readFile({
      path: MOBILE_USER_SETTINGS_PATH,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
    });
    return typeof result.data === 'string' ? result.data : null;
  } catch {
    return null;
  }
}

export async function writeMobileUserSettingsText(text: string): Promise<void> {
  const { Filesystem, Directory, Encoding } = await getFilesystem();
  await Filesystem.writeFile({
    path: MOBILE_USER_SETTINGS_PATH,
    directory: Directory.Data,
    data: text,
    encoding: Encoding.UTF8,
  });
}
