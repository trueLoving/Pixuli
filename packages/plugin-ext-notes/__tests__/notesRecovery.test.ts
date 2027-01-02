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
import { rewriteNoteBytes, rewriteNoteLinks } from '../src/notesLinks';
import { diffNoteLines } from '../src/notesDiff';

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

vi.mock('../src/CreateNoteSheet', () => ({
  CreateNoteSheet: (props: {
    open: boolean;
    confirmLabel: string;
    onConfirm: (payload: { folder: string; title: string }) => void;
  }) =>
    props.open
      ? createElement(
          'button',
          {
            type: 'button',
            onClick: () =>
              props.onConfirm({ folder: 'archive/deep', title: '' }),
          },
          props.confirmLabel,
        )
      : null,
}));

const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

async function setup(content = 'original') {
  const adapter = new MemoryWorkspaceAdapter('desktop');
  await adapter.pickRoot();
  const vault = createLocalVault(adapter);
  await vault.open();
  await vault.createFolder('notes');
  adapter.seedFile('notes/a.md', new TextEncoder().encode(content));
  await vault.importFile('notes/a.md', 'notes/a.md', {
    name: 'a.md',
    mimeType: 'text/markdown',
  });
  // jsdom 的 File 与 Node 的 Response 不兼容，测试中用 FileReader 读取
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
  const loadAssets = vi.fn(async () => {});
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
      loadAssets,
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
  fireEvent.click(
    Array.from(
      view.container.querySelectorAll<HTMLButtonElement>(
        '.ext-notes-tree-main',
      ),
    ).find(button => button.textContent === 'a.md')!,
  );
  await waitFor(() =>
    expect((view.getByTestId('editor') as HTMLTextAreaElement).value).toBe(
      content,
    ),
  );
  return { adapter, vault, sync, view, loadAssets, getData: () => data };
}

function headerButton(
  view: Awaited<ReturnType<typeof setup>>['view'],
  name: string,
) {
  return within(
    view.container.querySelector<HTMLElement>('.ext-notes-editor-head')!,
  ).getByRole('button', { name });
}

function save(view: Awaited<ReturnType<typeof setup>>['view']) {
  fireEvent.keyDown(window, { key: 's', ctrlKey: true });
  return view;
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('rewriting note image paths', () => {
  it('rewrites inline, referenced and HTML images while preserving titles', () => {
    const source = [
      '![one](pic.png "Title")',
      '![two](<./my pic.png>)',
      '![three](../shared/a%20b.png?x=1#top)',
      '![four][ref]',
      '',
      '[ref]: images/ref.png',
      '<img alt="five" src="five.png">',
    ].join('\n');
    expect(rewriteNoteLinks(source, 'notes/a.md', 'archive/deep/a.md')).toBe(
      [
        '![one](../../notes/pic.png "Title")',
        '![two](<../../notes/my pic.png>)',
        '![three](../../shared/a%20b.png?x=1#top)',
        '![four][ref]',
        '',
        '[ref]: ../../notes/images/ref.png',
        '<img alt="five" src="../../notes/five.png">',
      ].join('\n'),
    );
  });

  it('keeps external images, absolute paths and code examples unchanged', () => {
    const source = [
      '![remote](https://example.com/a.png)',
      '![inline](data:image/png;base64,AAAA)',
      '![root](/root.png)',
      '`![code](code.png)`',
      '```md',
      '![fenced](fenced.png)',
      '```',
      '![outside](../../outside.png)',
    ].join('\r\n');
    expect(rewriteNoteLinks(source, 'notes/a.md', 'other/a.md')).toBe(source);
    const bytes = new TextEncoder().encode('![a](a.png)');
    expect(rewriteNoteBytes(bytes, 'notes/a.md', 'notes/b.md')).toBe(bytes);
  });

  it('moves and copies notes while keeping image references valid', async () => {
    const env = await setup('![pic](pic.png)');
    fireEvent.click(headerButton(env.view, 'copy'));
    fireEvent.click(env.view.getByRole('button', { name: 'copyConfirm' }));
    await waitFor(async () => {
      const copies = (await env.vault.list()).filter(entry =>
        entry.relativePath.startsWith('archive/deep/'),
      );
      expect(copies).toHaveLength(1);
      expect(decode(await env.adapter.readFile(copies[0].relativePath))).toBe(
        '![pic](../../notes/pic.png)',
      );
    });
    expect(decode(await env.adapter.readFile('notes/a.md'))).toBe(
      '![pic](pic.png)',
    );

    await waitFor(() =>
      expect(
        (env.view.getByLabelText('titlePlaceholder') as HTMLInputElement).value,
      ).not.toBe('a.md'),
    );
    const original = env.view.container.querySelector<HTMLButtonElement>(
      '.ext-notes-tree-row--dir[aria-expanded="false"]',
    );
    if (original) fireEvent.click(original);
    await waitFor(() => {
      const buttons = Array.from(
        env.view.container.querySelectorAll<HTMLButtonElement>(
          '.ext-notes-tree-main',
        ),
      );
      expect(buttons.some(button => button.textContent === 'a.md')).toBe(true);
    });
    const button = Array.from(
      env.view.container.querySelectorAll<HTMLButtonElement>(
        '.ext-notes-tree-main',
      ),
    ).find(item => item.textContent === 'a.md')!;
    fireEvent.click(
      within(button.parentElement!).getByRole('button', { name: 'move' }),
    );
    fireEvent.click(env.view.getByRole('button', { name: 'moveConfirm' }));
    await waitFor(async () => {
      expect(await env.adapter.exists('archive/deep/a.md')).toBe(true);
      expect(decode(await env.adapter.readFile('archive/deep/a.md'))).toBe(
        '![pic](../../notes/pic.png)',
      );
    });
  });
});

describe('notes save status and conflicts', () => {
  it('saves content without reloading the library and refreshes after renaming', async () => {
    const env = await setup();
    fireEvent.change(env.view.getByTestId('editor'), {
      target: { value: 'edited' },
    });
    expect(
      env.view.container.querySelector('.ext-notes-save-status')?.textContent,
    ).toBe('dirty');
    save(env.view);
    await waitFor(async () =>
      expect(decode(await env.adapter.readFile('notes/a.md'))).toBe('edited'),
    );
    await waitFor(() =>
      expect(
        env.view.container.querySelector('.ext-notes-save-status')?.textContent,
      ).toBe('saved'),
    );
    expect(env.loadAssets).not.toHaveBeenCalled();

    fireEvent.change(env.view.getByLabelText('titlePlaceholder'), {
      target: { value: 'renamed' },
    });
    save(env.view);
    await waitFor(() => expect(env.loadAssets).toHaveBeenCalledTimes(1));
    expect(await env.adapter.exists('notes/renamed.md')).toBe(true);
  });

  it('shows a failed save and retries it', async () => {
    const env = await setup();
    const write = vi
      .spyOn(env.vault, 'writeContent')
      .mockRejectedValueOnce(new Error('disk full'));
    fireEvent.change(env.view.getByTestId('editor'), {
      target: { value: 'edited' },
    });
    save(env.view);
    await waitFor(() =>
      expect(
        env.view.container.querySelector('.ext-notes-save-status')?.textContent,
      ).toContain('saveFailed'),
    );
    fireEvent.click(env.view.getByRole('button', { name: 'retrySave' }));
    await waitFor(() =>
      expect(
        env.view.container.querySelector('.ext-notes-save-status')?.textContent,
      ).toBe('saved'),
    );
    expect(write).toHaveBeenCalledTimes(2);
    expect(decode(await env.adapter.readFile('notes/a.md'))).toBe('edited');
  });

  it('compares conflicts and opens either version', async () => {
    const env = await setup();
    await env.vault.writeContent(
      'notes/a.md',
      new TextEncoder().encode('external'),
    );
    fireEvent.change(env.view.getByTestId('editor'), {
      target: { value: 'mine' },
    });
    save(env.view);
    await waitFor(() =>
      expect(
        env.view.container.querySelector('.ext-notes-conflict'),
      ).not.toBeNull(),
    );

    fireEvent.click(env.view.getByRole('button', { name: 'compareConflict' }));
    const dialog = await env.view.findByRole('dialog');
    expect(
      dialog.querySelector('.ext-notes-diff-line.ext-notes-diff--removed')
        ?.textContent,
    ).toContain('external');
    expect(
      dialog.querySelector('.ext-notes-diff-line.ext-notes-diff--added')
        ?.textContent,
    ).toContain('mine');
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'openConflictOriginal' }),
    );
    await waitFor(() =>
      expect(
        (env.view.getByTestId('editor') as HTMLTextAreaElement).value,
      ).toBe('external'),
    );
    expect(env.view.container.querySelector('.ext-notes-conflict')).toBeNull();
  });

  it('opens the conflict copy', async () => {
    const env = await setup();
    await env.vault.writeContent(
      'notes/a.md',
      new TextEncoder().encode('external'),
    );
    fireEvent.change(env.view.getByTestId('editor'), {
      target: { value: 'mine' },
    });
    save(env.view);
    fireEvent.click(
      await env.view.findByRole('button', { name: 'openConflictCopy' }),
    );
    await waitFor(() =>
      expect(
        (env.view.getByLabelText('titlePlaceholder') as HTMLInputElement).value,
      ).toContain('conflictSuffix'),
    );
    expect((env.view.getByTestId('editor') as HTMLTextAreaElement).value).toBe(
      'mine',
    );
  });

  it('computes line differences', () => {
    expect(diffNoteLines('a\nb\nc', 'a\nx\nc')).toEqual([
      { type: 'same', text: 'a' },
      { type: 'removed', text: 'b' },
      { type: 'added', text: 'x' },
      { type: 'same', text: 'c' },
    ]);
  });
});

describe('undo deleting notes', () => {
  it('restores the deleted note, its bookmark and reopens it', async () => {
    const env = await setup();
    fireEvent.click(headerButton(env.view, 'delete'));
    fireEvent.click(
      within(env.view.getByRole('dialog')).getByRole('button', {
        name: 'delete',
      }),
    );
    const undo = await env.view.findByRole('button', { name: 'undoDelete' });
    await waitFor(() =>
      expect((undo as HTMLButtonElement).disabled).toBe(false),
    );
    expect(env.view.queryByTestId('editor')).toBeNull();
    expect(env.getData().bookmarks).toEqual([]);

    fireEvent.click(undo);
    await waitFor(() =>
      expect(
        (env.view.getByTestId('editor') as HTMLTextAreaElement).value,
      ).toBe('original'),
    );
    expect(
      (await env.vault.getByPath('notes/a.md'))?.deletedAt,
    ).toBeUndefined();
    expect(env.getData().bookmarks).toEqual(['notes/a.md']);
    expect(env.view.queryByRole('button', { name: 'undoDelete' })).toBeNull();
  });

  it('does not overwrite a new file at the deleted path', async () => {
    const env = await setup();
    fireEvent.click(headerButton(env.view, 'delete'));
    fireEvent.click(
      within(env.view.getByRole('dialog')).getByRole('button', {
        name: 'delete',
      }),
    );
    const undo = await env.view.findByRole('button', { name: 'undoDelete' });
    await waitFor(() =>
      expect((undo as HTMLButtonElement).disabled).toBe(false),
    );
    env.adapter.seedFile('notes/a.md', new TextEncoder().encode('replacement'));
    await env.vault.importFile('notes/a.md', 'notes/a.md');

    fireEvent.click(undo);
    await waitFor(() =>
      expect(env.view.container.textContent).toContain('undoDeleteFailed'),
    );
    expect(decode(await env.adapter.readFile('notes/a.md'))).toBe(
      'replacement',
    );
  });
});
