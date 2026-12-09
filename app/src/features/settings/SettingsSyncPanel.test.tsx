import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { SettingsSyncPanel } from './SettingsSyncPanel';
import { exportJsonFile } from '@/features/settings/exportJsonFile';
import { useSourceStore } from '@/features/settings/sourceStore';
import { pluginRuntime } from '@/plugins/runtime';
import { useUIStore } from '@/stores/uiStore';

vi.mock('@/features/settings/exportJsonFile', () => ({
  exportJsonFile: vi.fn(async () => 'file'),
}));

const githubSource = {
  id: 'gh-1',
  label: 'alpha/repo',
  pluginId: 'github' as const,
  config: {
    owner: 'alpha',
    repo: 'repo',
    branch: 'main',
    token: 'token-alpha',
    path: 'images',
  },
  createdAt: 1,
  updatedAt: 1,
};

const giteeSource = {
  id: 'gt-1',
  label: 'beta/repo',
  pluginId: 'gitee' as const,
  config: {
    owner: 'beta',
    repo: 'repo',
    branch: 'master',
    token: 'token-beta',
    path: 'images',
  },
  createdAt: 2,
  updatedAt: 2,
};

function tokenInput(): HTMLInputElement {
  const input = document.querySelector('input[type="password"]');
  if (!(input instanceof HTMLInputElement)) {
    throw new Error('token input missing');
  }
  return input;
}

function sourceCard(name: string): HTMLElement {
  const heading = screen.getByRole('heading', { name });
  const card = heading.closest('article');
  if (!card) {
    throw new Error(`missing card for ${name}`);
  }
  return card;
}

describe('SettingsSyncPanel edit', () => {
  beforeEach(async () => {
    useSourceStore.setState({
      sources: [githubSource, giteeSource],
      selectedSourceId: 'gh-1',
    });
    useUIStore.setState({
      editingSourceId: null,
      editingSourcePluginId: null,
      editingSourceRepoConfig: null,
      settingsSyncAddOpen: false,
    });
    // 面板依赖已启用的 storage 插件；Gitee builtin 默认关，测试源需要先启用
    await pluginRuntime.setEnabled('gitee', true);
  });

  it('opens another source when its edit icon is clicked during an edit', () => {
    render(<SettingsSyncPanel t={key => key} />);

    const editButtons = screen.getAllByRole('button', {
      name: 'sidebar.editSource',
    });
    expect(editButtons).toHaveLength(2);

    fireEvent.click(editButtons[0]);
    expect(tokenInput().value).toBe('token-alpha');

    const stillThere = screen.getAllByRole('button', {
      name: 'sidebar.editSource',
    });
    expect(stillThere[1]).toBeEnabled();
    fireEvent.click(stillThere[1]);

    expect(useUIStore.getState().editingSourceId).toBe('gt-1');
    expect(tokenInput().value).toBe('token-beta');
    expect(screen.getByText('Gitee · beta/repo')).toBeInTheDocument();

    const editingCard = sourceCard('beta/repo');
    const syncCard = sourceCard('alpha/repo');
    expect(editingCard).toHaveAttribute('aria-current', 'true');
    expect(editingCard.className).toContain('border-[var(--pix-violet)]');
    expect(editingCard).toHaveTextContent('settings.editingSource');
    expect(syncCard).not.toHaveAttribute('aria-current');
    expect(syncCard.className).not.toContain('border-[var(--pix-violet)]');
    expect(syncCard).toHaveTextContent('settings.currentSyncTarget');
  });

  it('exports the current sources and replaces them on import', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const inputs: HTMLInputElement[] = [];
    const createElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation(
      (tagName, options) => {
        const element = createElement(tagName, options);
        if (tagName === 'input') {
          inputs.push(element as HTMLInputElement);
        }
        return element;
      },
    );

    render(<SettingsSyncPanel t={key => key} />);
    fireEvent.click(
      screen.getByRole('button', { name: 'settings.exportConfig' }),
    );
    await waitFor(() => {
      expect(exportJsonFile).toHaveBeenCalledWith(
        'pixuli-user-config.json',
        expect.stringContaining('"kind": "pixuli-user-config"'),
      );
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'settings.importConfig' }),
    );
    const input = inputs.at(-1);
    expect(input).toBeDefined();
    const file = new File(
      [
        JSON.stringify({
          version: '1.0',
          kind: 'pixuli-settings',
          selectedSourceId: 'gt-9',
          sources: [{ ...giteeSource, id: 'gt-9', label: 'gamma/repo' }],
        }),
      ],
      'pixuli-settings.json',
      { type: 'application/json' },
    );
    Object.defineProperty(input, 'files', { value: [file] });
    fireEvent.change(input!);

    await waitFor(() => {
      expect(
        useSourceStore.getState().sources.map(source => source.id),
      ).toEqual(['gt-9']);
    });
    expect(useSourceStore.getState().selectedSourceId).toBe('gt-9');
    expect(confirm).toHaveBeenCalled();
  });
});
