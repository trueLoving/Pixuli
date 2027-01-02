/** @vitest-environment jsdom */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/react';
import type { PluginApi } from '@pixuli/core/plugin-runtime';
import {
  createLocalVault,
  createSyncEngine,
  MemoryWorkspaceAdapter,
} from '@pixuli/core/vault';
import { NotesView } from '../src/NotesView';

vi.mock('../src/NotesCrepeEditor', () => ({
  NotesCrepeEditor: (props: {
    defaultMarkdown: string;
    onMarkdownChange?: (markdown: string) => void;
  }) =>
    createElement('textarea', {
      'data-testid': 'editor',
      defaultValue: props.defaultMarkdown,
      onChange: (event: { target: { value: string } }) =>
        props.onMarkdownChange?.(event.target.value),
    }),
}));

const encode = (text: string) => new TextEncoder().encode(text);

async function setup() {
  const adapter = new MemoryWorkspaceAdapter('desktop');
  await adapter.pickRoot();
  const vault = createLocalVault(adapter);
  await vault.open();
  await vault.createFolder('notes');
  adapter.seedFile('notes/a.md', encode('alpha'));
  adapter.seedFile('notes/b.md', encode('beta'));
  await vault.importFile('notes/a.md', 'notes/a.md', {
    name: 'a.md',
    mimeType: 'text/markdown',
  });
  await vault.importFile('notes/b.md', 'notes/b.md', {
    name: 'b.md',
    mimeType: 'text/markdown',
  });
  const importFile = vault.importFile.bind(vault);
  vault.importFile = async (source, target, meta) => {
    if (typeof source === 'string') return importFile(source, target, meta);
    const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(source);
    });
    adapter.seedFile('.test-import', new Uint8Array(bytes));
    return importFile('.test-import', target, meta);
  };
  const sync = createSyncEngine({ vault, getBindings: () => [] });
  let data: Record<string, unknown> = {
    version: 1,
    bookmarks: ['notes/a.md'],
    lastOpenedPath: 'notes/a.md',
  };
  const api = {
    settings: {
      ready: async () => {},
      isSet: () => true,
      get: () => '',
    },
    app: {
      getPlatform: () => 'desktop',
      getWorkspaceSnapshot: () => ({ workspaceRootPath: '/workspace' }),
      subscribeWorkspace: () => () => {},
      getVault: () => vault,
      getSyncEngine: () => sync,
      loadPluginData: async () => data,
      savePluginData: async (_id: string, next: Record<string, unknown>) => {
        data = next;
      },
      loadAssets: vi.fn(async () => {}),
      showError: vi.fn(),
      showSuccess: vi.fn(),
    },
  } as unknown as PluginApi;
  const view = render(
    createElement(NotesView, { api, t: key => key.split('.').pop()! }),
  );
  await waitFor(() =>
    expect(
      view.container.querySelector('.ext-notes-tree-row--dir'),
    ).not.toBeNull(),
  );
  const notesFolder = Array.from(
    view.container.querySelectorAll<HTMLButtonElement>(
      '.ext-notes-tree-row--dir',
    ),
  ).find(
    button =>
      button.querySelector('.ext-notes-tree-label')?.textContent === 'notes',
  );
  if (!notesFolder) throw new Error('notes folder not found');
  if (notesFolder.getAttribute('aria-expanded') !== 'true') {
    fireEvent.click(notesFolder);
  }
  await waitFor(() =>
    expect(
      Array.from(
        view.container.querySelectorAll<HTMLButtonElement>(
          '.ext-notes-tree-main',
        ),
      ).some(button => button.textContent === 'a.md'),
    ).toBe(true),
  );
  return { vault, view, getData: () => data };
}

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  );
});

describe('batch deleting notes', () => {
  it('selects multiple notes and restores them after batch delete', async () => {
    const env = await setup();
    fireEvent.click(env.view.getByRole('button', { name: 'selectNotes' }));
    const tree = env.view.container.querySelector(
      '.ext-notes-tree-pane',
    ) as HTMLElement;
    fireEvent.click(within(tree).getByRole('button', { name: 'a.md' }));
    fireEvent.click(within(tree).getByRole('button', { name: 'b.md' }));
    expect(env.view.container.textContent).toContain('selectedCount');

    fireEvent.click(env.view.getByRole('button', { name: 'deleteSelected' }));
    const dialog = env.view.getByRole('dialog');
    expect(dialog.textContent).toContain('deleteSelectedTitle');
    fireEvent.click(within(dialog).getByRole('button', { name: 'delete' }));

    await waitFor(async () => {
      expect((await env.vault.getByPath('notes/a.md'))?.deletedAt).toBeTruthy();
      expect((await env.vault.getByPath('notes/b.md'))?.deletedAt).toBeTruthy();
    });
    expect(
      env.view.queryByRole('button', { name: 'deleteSelected' }),
    ).toBeNull();
    expect(env.view.container.textContent).toContain('deletedCount');
    expect(env.getData().bookmarks).toEqual([]);

    const undo = await env.view.findByRole('button', { name: 'undoDelete' });
    await waitFor(() =>
      expect((undo as HTMLButtonElement).disabled).toBe(false),
    );
    fireEvent.click(undo);
    await waitFor(async () => {
      expect(
        (await env.vault.getByPath('notes/a.md'))?.deletedAt,
      ).toBeUndefined();
      expect(
        (await env.vault.getByPath('notes/b.md'))?.deletedAt,
      ).toBeUndefined();
    });
    expect(env.getData().bookmarks).toEqual(['notes/a.md']);
  });

  it('opens the merge sheet with folder selects', async () => {
    const env = await setup();
    fireEvent.click(env.view.getByRole('button', { name: 'merge' }));
    const dialog = await env.view.findByRole('dialog');
    expect(within(dialog).getByLabelText('mergeSource').tagName).toBe('SELECT');
    expect(within(dialog).getByLabelText('mergeTarget').tagName).toBe('SELECT');
  });
});
