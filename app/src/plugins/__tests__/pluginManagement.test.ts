import { beforeEach, describe, expect, it, vi } from 'vitest';

const isDesktop = vi.fn(() => false);
const isNativeMobile = vi.fn(() => false);

vi.mock('@/platforms/platform', () => ({
  isDesktop: () => isDesktop(),
  isNativeMobile: () => isNativeMobile(),
  isWeb: () => !isDesktop() && !isNativeMobile(),
  getPlatform: () => {
    if (isNativeMobile()) return 'mobile' as const;
    if (isDesktop()) return 'desktop' as const;
    return 'web' as const;
  },
}));

describe('pluginManagement', () => {
  beforeEach(() => {
    vi.resetModules();
    isDesktop.mockReturnValue(false);
    isNativeMobile.mockReturnValue(false);
  });

  it('lists only builtin plugins on web and disallows offline install', async () => {
    const { listManagedPluginsForPlatform, canInstallOfflinePlugins } =
      await import('../pluginManagement');
    expect(canInstallOfflinePlugins()).toBe(false);
    const rows = listManagedPluginsForPlatform();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every(row => row.origin === 'builtin')).toBe(true);
  });

  it('orders plugins as core, official optional, then third-party', async () => {
    const { sortManagedPluginsByTier, listManagedPluginsForPlatform } =
      await import('../pluginManagement');
    const row = (
      id: string,
      tier: 'core' | 'optional' | 'third-party',
    ): import('../pluginManagement').ManagedPluginRow =>
      ({
        id,
        tier,
      }) as import('../pluginManagement').ManagedPluginRow;

    expect(
      sortManagedPluginsByTier([
        row('ext.notes', 'third-party'),
        row('gitee', 'optional'),
        row('core.files', 'core'),
        row('feature.lan-share', 'optional'),
        row('github', 'core'),
      ]).map(item => item.id),
    ).toEqual([
      'core.files',
      'github',
      'gitee',
      'feature.lan-share',
      'ext.notes',
    ]);

    const rows = listManagedPluginsForPlatform();
    const tiers = rows.map(item => item.tier);
    expect(tiers).toEqual(
      [...tiers].sort((left, right) => {
        const order = { core: 0, optional: 1, 'third-party': 2 };
        return order[left] - order[right];
      }),
    );
    expect(tiers.indexOf('optional')).toBeGreaterThan(
      tiers.lastIndexOf('core'),
    );
  });

  it('allows offline install on native mobile', async () => {
    isNativeMobile.mockReturnValue(true);
    const { canInstallOfflinePlugins, canUninstallOfflinePlugins } =
      await import('../pluginManagement');
    expect(canInstallOfflinePlugins()).toBe(true);
    expect(canUninstallOfflinePlugins()).toBe(true);
  });

  it('disallows offline uninstall on web', async () => {
    const { canUninstallOfflinePlugins } = await import('../pluginManagement');
    expect(canUninstallOfflinePlugins()).toBe(false);
  });
});
