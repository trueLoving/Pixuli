/** @vitest-environment jsdom */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createEmptyPluginAppApi,
  createMemoryPluginSettingsHost,
  scopePluginSettingsApi,
  type PluginApi,
} from '@pixuli/core/plugin-runtime';
import { lanShareManifest } from '../manifest';
import {
  IMPORT_STRATEGY_KEY,
  IMPORT_TARGET_FOLDER_KEY,
  LAN_SHARE_SETTING_DEFINITIONS,
  LAN_SHARE_SETTINGS_NAMESPACE,
} from '../transferImportStore';
import { createLanShareSettingsView } from '../ui/LanShareSettingsView';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const t = (key: string) => key;

function setup(root: string | null) {
  const host = createMemoryPluginSettingsHost();
  host.registerSchema(
    lanShareManifest.id,
    LAN_SHARE_SETTINGS_NAMESPACE,
    LAN_SHARE_SETTING_DEFINITIONS,
  );
  const settings = scopePluginSettingsApi(host, LAN_SHARE_SETTINGS_NAMESPACE);
  const base = createEmptyPluginAppApi('desktop');
  const app: PluginApi['app'] = {
    ...base,
    getWorkspaceSnapshot: () => ({
      ...base.getWorkspaceSnapshot(),
      workspaceRootPath: root,
    }),
    getVault: () =>
      ({ listFolders: async () => ['photos', 'inbox'] }) as ReturnType<
        PluginApi['app']['getVault']
      >,
  };
  return { settings, app, View: createLanShareSettingsView({ app, settings }) };
}

let container: HTMLDivElement | null = null;
let reactRoot: Root | null = null;

async function mount(element: React.ReactElement) {
  container = document.createElement('div');
  document.body.appendChild(container);
  reactRoot = createRoot(container);
  await act(async () => {
    reactRoot!.render(element);
  });
  return container;
}

afterEach(async () => {
  await act(async () => reactRoot?.unmount());
  container?.remove();
  container = null;
  reactRoot = null;
});

describe('LanShareSettingsView', () => {
  it('shows folder + strategy controls bound to plugin settings', async () => {
    const { View, settings } = setup('/vault');
    await settings.set(IMPORT_TARGET_FOLDER_KEY, 'inbox');
    const el = await mount(<View t={t} />);

    const folder = el.querySelector<HTMLSelectElement>(
      '#lan-share-import-folder',
    )!;
    const strategy = el.querySelector(
      '.lan-share-settings-strategy[aria-checked="true"]',
    );
    expect(folder.value).toBe('inbox');
    expect([...folder.options].map(o => o.value)).toEqual([
      '',
      'inbox',
      'photos',
    ]);
    expect(strategy?.textContent).toContain(
      'plugin.feature.lan-share.importStrategy_skip',
    );
    expect(folder.disabled).toBe(false);
  });

  it('writes changes through api.settings', async () => {
    const { View, settings } = setup('/vault');
    const el = await mount(<View t={t} />);
    const replace = [
      ...el.querySelectorAll<HTMLButtonElement>('.lan-share-settings-strategy'),
    ].find(button =>
      button.textContent?.includes(
        'plugin.feature.lan-share.importStrategy_replace',
      ),
    )!;
    await act(async () => {
      replace.click();
    });
    expect(settings.get(IMPORT_STRATEGY_KEY)).toBe('replace');
  });

  it('is disabled without a workspace', async () => {
    const { View } = setup(null);
    const el = await mount(<View t={t} />);
    expect(
      el.querySelector<HTMLSelectElement>('#lan-share-import-folder')!.disabled,
    ).toBe(true);
    expect(el.textContent).toContain(
      'plugin.feature.lan-share.settingsNeedsWorkspace',
    );
  });
});
