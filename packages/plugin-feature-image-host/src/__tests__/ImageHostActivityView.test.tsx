/** @vitest-environment jsdom */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEmptyPluginAppApi } from '@pixuli/core/plugin-runtime';
import type { LocalAssetIndexEntry, LocalVault } from '@pixuli/core/vault';
import { bindImageHostPluginApp, clearImageHostPluginApp } from '../pluginApp';
import { ImageHostActivityView } from '../ui/ImageHostActivityView';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const t = (key: string) => key.split('.').pop() ?? key;

function entry(
  partial: Partial<LocalAssetIndexEntry> &
    Pick<LocalAssetIndexEntry, 'relativePath' | 'name' | 'mimeType'>,
): LocalAssetIndexEntry {
  return {
    id: partial.relativePath,
    size: 10,
    width: 1,
    height: 1,
    tags: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  };
}

describe('ImageHostActivityView', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    container?.remove();
    root = null;
    container = null;
    clearImageHostPluginApp();
  });

  async function mount() {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root?.render(<ImageHostActivityView t={t} />);
    });
    return container;
  }

  it('asks to open a workspace when none is active', async () => {
    bindImageHostPluginApp(createEmptyPluginAppApi('web'));
    const el = await mount();
    expect(el.textContent).toContain('needsWorkspace');
  });

  it('lists library images and copies a ready Markdown link', async () => {
    const copyText = vi.fn(async () => {});
    const showSuccess = vi.fn();
    bindImageHostPluginApp({
      ...createEmptyPluginAppApi('web'),
      showSuccess,
      copyText,
      getWorkspaceSnapshot: () => ({
        localFolders: [],
        selectedFolderPath: null,
        workspaceLocalActive: true,
        workspaceRootPath: '/ws',
      }),
      getRemoteLinkSnapshot: () => ({
        connected: true,
        privateRepo: false,
      }),
      getVault: () =>
        ({
          list: async () => [
            entry({
              relativePath: 'shots/a.png',
              name: 'a.png',
              mimeType: 'image/png',
              remotePath: 'shots/a.png',
              syncState: 'synced',
            }),
            entry({
              relativePath: 'shots/b.png',
              name: 'b.png',
              mimeType: 'image/png',
              syncState: 'local-only',
            }),
          ],
        }) as unknown as LocalVault,
      resolvePublicUrl: async path =>
        path === 'shots/a.png' ? 'https://example.test/a.png' : null,
    });

    const el = await mount();
    await vi.waitFor(() => {
      expect(el.textContent).toContain('a.png');
    });
    expect(el.textContent).toContain('b.png');
    expect(el.textContent).toContain('stateReady');
    expect(el.textContent).toContain('stateNeedSync');

    const markdownButtons = [...el.querySelectorAll('button')].filter(
      button => button.textContent === 'copyMarkdownOne',
    );
    expect(markdownButtons[0]?.disabled).toBe(false);
    expect(markdownButtons[1]?.disabled).toBe(true);

    await act(async () => {
      markdownButtons[0]?.click();
    });
    expect(copyText).toHaveBeenCalledWith(
      '![a.png](https://example.test/a.png)',
    );
    expect(showSuccess).toHaveBeenCalled();
  });
});
