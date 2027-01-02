/** @vitest-environment jsdom */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createEmptyPluginAppApi,
  type PluginAppApi,
} from '@pixuli/core/plugin-runtime';
import { bindReaderPluginApp, clearReaderPluginApp } from '../pluginApp';
import {
  disposeReaderSettings,
  ReaderActivityView,
} from '../ui/ReaderActivityView';

vi.mock('../pdfEngine', () => ({
  openPdfFromVault: async () => fakeDoc,
  loadPdfjs: async () => ({
    setLayerDimensions() {},
    TextLayer: class {
      cancel() {}
      async render() {}
    },
  }),
}));

vi.mock('../outline', () => ({
  flattenPdfOutline: async () => [],
}));

const fakeDoc = {
  numPages: 3,
  destroy: async () => {},
  getPage: async (pageNumber: number) => ({
    getViewport: ({ scale }: { scale: number }) => ({
      width: 200 * scale,
      height: 280 * scale,
    }),
    render: () => ({
      promise: Promise.resolve(),
      cancel() {},
    }),
    getTextContent: async () => ({ items: [{ str: `page ${pageNumber}` }] }),
  }),
};

class FakeObserver {
  observe() {}
  disconnect() {}
  unobserve() {}
}

function bindWorkspaceApp() {
  const files = new Map<string, unknown>();
  const app: PluginAppApi = {
    ...createEmptyPluginAppApi('desktop'),
    getWorkspaceSnapshot: () => ({
      localFolders: [],
      selectedFolderPath: null,
      workspaceLocalActive: true,
      workspaceRootPath: '/ws',
    }),
    getVault: () =>
      ({
        list: async () => [
          {
            name: 'a.pdf',
            relativePath: 'docs/a.pdf',
            mimeType: 'application/pdf',
          },
        ],
        adapter: {
          readFile: async () => new Uint8Array([1, 2, 3]),
        },
      }) as never,
    loadPluginData: async id => files.get(id) ?? null,
    savePluginData: async (id, data) => {
      files.set(id, JSON.parse(JSON.stringify(data)));
    },
  };
  bindReaderPluginApp(app);
}

describe('ReaderActivityView', () => {
  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockReturnValue({
        matches: false,
        addEventListener() {},
        removeEventListener() {},
      }),
    );
    bindWorkspaceApp();
  });

  afterEach(() => {
    disposeReaderSettings();
    clearReaderPluginApp();
    vi.unstubAllGlobals();
  });

  it('applies a reading mode switch without remounting the activity', async () => {
    render(<ReaderActivityView t={key => key} />);
    fireEvent.click(await screen.findByText('a.pdf'));
    fireEvent.click(await screen.findByLabelText('plugin.ext.reader.pageMode'));
    await waitFor(() => {
      expect(document.querySelector('.reader-scroller--page')).toBeTruthy();
      expect(document.querySelectorAll('.reader-page')).toHaveLength(1);
    });
  });
});
