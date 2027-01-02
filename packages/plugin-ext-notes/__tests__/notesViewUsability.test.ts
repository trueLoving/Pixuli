/** @vitest-environment jsdom */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import type { PluginApi } from '@pixuli/core/plugin-runtime';
import { NotesView } from '../src/NotesView';
import {
  readStoredExpandedFolders,
  writeStoredExpandedFolders,
} from '../src/helpers';

vi.mock('../src/NotesCrepeEditor', () => ({
  NotesCrepeEditor: (props: {
    defaultMarkdown: string;
    searchHighlight?: string;
  }) =>
    createElement(
      'div',
      {
        'data-testid': 'editor',
        'data-highlight': props.searchHighlight ?? '',
      },
      props.defaultMarkdown,
    ),
}));

function setup(
  platform: 'desktop' | 'mobile' = 'desktop',
  lastOpenedPath: string | null = null,
) {
  const files = new Map<string, string>([
    ['a/b/first.md', 'first content'],
    ['a/b/second.md', 'needle text'],
    ['other/third.md', 'third content'],
  ]);
  const versions = new Map<string, number>();
  let data: Record<string, unknown> = {
    version: 1,
    bookmarks: [],
    lastOpenedPath,
  };
  let workspace = '/workspace-a';
  const listeners = new Set<() => void>();
  let gate: Promise<void> | null = null;

  const entries = () =>
    Array.from(files, ([relativePath, content]) => ({
      id: relativePath,
      relativePath,
      name: relativePath.split('/').pop()!,
      size: content.length,
      updatedAt: String(versions.get(relativePath) ?? 0),
      createdAt: '0',
      tags: [],
    }));

  const vault = {
    list: async () => entries(),
    listFolders: async () => ['a', 'a/b', 'other'],
    getByPath: async (path: string) =>
      entries().find(entry => entry.relativePath === path) ?? null,
    adapter: {
      readFile: async (path: string) => {
        if (gate) await gate;
        const content = files.get(path);
        if (content == null) throw new Error('missing');
        return new TextEncoder().encode(content);
      },
    },
  };
  const api = {
    settings: {
      ready: async () => {},
      isSet: () => true,
      get: () => '',
    },
    app: {
      getPlatform: () => platform,
      getWorkspaceSnapshot: () => ({ workspaceRootPath: workspace }),
      subscribeWorkspace: (listener: () => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      getVault: () => vault,
      loadPluginData: async () => data,
      savePluginData: async (_id: string, next: Record<string, unknown>) => {
        data = next;
      },
      loadAssets: async () => {},
      showError: vi.fn(),
      showSuccess: vi.fn(),
    },
  } as unknown as PluginApi;

  const mount = () =>
    render(createElement(NotesView, { api, t: key => key.split('.').pop()! }));

  return {
    files,
    mount,
    update(path: string, content: string) {
      files.set(path, content);
      versions.set(path, (versions.get(path) ?? 0) + 1);
    },
    blockReads() {
      let release!: () => void;
      gate = new Promise<void>(resolve => {
        release = () => {
          gate = null;
          resolve();
        };
      });
      return release;
    },
    switchWorkspace(next: string) {
      workspace = next;
      listeners.forEach(listener => listener());
    },
  };
}

function folder(container: HTMLElement, name: string): HTMLButtonElement {
  const found = Array.from(
    container.querySelectorAll<HTMLButtonElement>('.ext-notes-tree-row--dir'),
  ).find(
    button =>
      button.querySelector('.ext-notes-tree-label')?.textContent === name,
  );
  if (!found) throw new Error(`folder ${name} not found`);
  return found;
}

function fileButton(container: HTMLElement, name: string): HTMLButtonElement {
  const found = Array.from(
    container.querySelectorAll<HTMLButtonElement>('.ext-notes-tree-main'),
  ).find(button => button.textContent === name);
  if (!found) throw new Error(`file ${name} not found`);
  return found;
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe('NotesView usability', () => {
  it('restores expanded folders and isolates workspaces', async () => {
    const env = setup();
    const view = env.mount();
    await waitFor(() => folder(view.container, 'a'));
    fireEvent.click(folder(view.container, 'a'));
    await waitFor(() => folder(view.container, 'b'));
    expect(readStoredExpandedFolders('/workspace-a', '').has('a')).toBe(true);
    view.unmount();

    writeStoredExpandedFolders('/workspace-b', '', new Set(['', 'other']));
    const again = env.mount();
    await waitFor(() =>
      expect(folder(again.container, 'a').getAttribute('aria-expanded')).toBe(
        'true',
      ),
    );

    env.switchWorkspace('/workspace-b');
    await waitFor(() =>
      expect(
        folder(again.container, 'other').getAttribute('aria-expanded'),
      ).toBe('true'),
    );
    expect(folder(again.container, 'a').getAttribute('aria-expanded')).toBe(
      'false',
    );
    expect(readStoredExpandedFolders('/workspace-a', '').has('a')).toBe(true);

    env.switchWorkspace('/workspace-a');
    await waitFor(() =>
      expect(folder(again.container, 'a').getAttribute('aria-expanded')).toBe(
        'true',
      ),
    );
    expect(folder(again.container, 'other').getAttribute('aria-expanded')).toBe(
      'false',
    );
  });

  it('shows search progress, opens the match, and refreshes synced content', async () => {
    const env = setup();
    const view = env.mount();
    await waitFor(() => folder(view.container, 'a'));
    const input = view.getByRole('searchbox');
    const release = env.blockReads();
    fireEvent.change(input, { target: { value: 'needle' } });

    expect(view.getByRole('status').textContent).toContain('searching');
    expect(view.container.textContent).not.toContain('searchEmpty');
    await waitFor(() =>
      expect(view.getByRole('status').textContent).toContain('searchProgress'),
    );
    expect(view.container.textContent).not.toContain('searchEmpty');

    release();
    await waitFor(() =>
      expect(
        view.container.querySelectorAll('.ext-notes-search-item'),
      ).toHaveLength(1),
    );
    expect(
      view.container.querySelector('.ext-notes-search-snippet mark')
        ?.textContent,
    ).toBe('needle');

    fireEvent.click(view.container.querySelector('.ext-notes-search-item')!);
    await waitFor(() =>
      expect(view.getByTestId('editor').getAttribute('data-highlight')).toBe(
        'needle',
      ),
    );

    env.update('a/b/second.md', 'changed');
    env.update('other/new.md', 'another needle');
    fireEvent.focus(input);
    await waitFor(() => {
      const items = Array.from(
        view.container.querySelectorAll('.ext-notes-search-item'),
      );
      expect(
        items.map(
          item => item.querySelector('.ext-notes-tree-label')?.textContent,
        ),
      ).toEqual(['new.md']);
    });

    fireEvent.change(input, { target: { value: '' } });
    await waitFor(() => fileButton(view.container, 'second.md'));
    expect(folder(view.container, 'a').getAttribute('aria-expanded')).toBe(
      'true',
    );
    expect(folder(view.container, 'b').getAttribute('aria-expanded')).toBe(
      'true',
    );
    expect(view.getByTestId('editor').getAttribute('data-highlight')).toBe('');
  });

  it('collapses mobile note actions into a menu and supports long press', async () => {
    writeStoredExpandedFolders('/workspace-a', '', new Set(['', 'other']));
    const env = setup('mobile');
    const view = env.mount();
    await waitFor(() => fileButton(view.container, 'third.md'));

    const row = fileButton(view.container, 'third.md').parentElement!;
    expect(row.querySelectorAll('.ext-notes-tree-action')).toHaveLength(1);
    fireEvent.click(
      view.getByRole('button', { name: 'toolbarMore · third.md' }),
    );
    const dialog = view.getByRole('dialog');
    expect(
      Array.from(dialog.querySelectorAll('.ext-notes-sheet-option')).map(
        button => button.textContent,
      ),
    ).toEqual(['bookmark', 'copy', 'move', 'delete']);

    fireEvent.click(view.getByRole('button', { name: 'delete' }));
    expect(view.getByRole('dialog').textContent).toContain('deleteConfirm');
    fireEvent.click(view.getByRole('button', { name: 'cancel' }));
    expect(view.queryByRole('dialog')).toBeNull();

    fireEvent.contextMenu(fileButton(view.container, 'third.md'));
    expect(view.getByRole('dialog').textContent).toContain('third.md');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(view.queryByRole('dialog')).toBeNull();

    fireEvent.click(fileButton(view.container, 'third.md'));
    await waitFor(() => view.getByTestId('editor'));
    const headerMore = view.container.querySelector<HTMLButtonElement>(
      '.ext-notes-editor-head button[aria-label="toolbarMore"]',
    );
    expect(headerMore).not.toBeNull();
    fireEvent.click(headerMore!);
    expect(view.getByRole('dialog').textContent).toContain('third.md');
  });

  it('does not reopen the last opened note on enter', async () => {
    const env = setup('desktop', 'a/b/first.md');
    const view = env.mount();
    await waitFor(() => folder(view.container, 'a'));
    expect(view.queryByTestId('editor')).toBeNull();
  });

  it('keeps individual note actions on desktop', async () => {
    writeStoredExpandedFolders('/workspace-a', '', new Set(['', 'other']));
    const env = setup('desktop');
    const view = env.mount();
    await waitFor(() => fileButton(view.container, 'third.md'));
    const row = fileButton(view.container, 'third.md').parentElement!;
    expect(row.querySelectorAll('.ext-notes-tree-action')).toHaveLength(4);
  });
});
