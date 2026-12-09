import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { AssetItem } from '@pixuli/core/types';
import { MarkdownEditorPanel } from '../MarkdownEditorPanel';

vi.mock('../MarkdownCrepeEditor', () => ({
  MarkdownCrepeEditor: ({
    defaultMarkdown,
    onMarkdownChange,
  }: {
    defaultMarkdown: string;
    onMarkdownChange: (markdown: string) => void;
  }) => {
    // 模拟 Crepe 挂载后的首次序列化回写
    React.useEffect(() => {
      onMarkdownChange(defaultMarkdown);
    }, [defaultMarkdown, onMarkdownChange]);
    return (
      <textarea
        aria-label="markdown-editor"
        defaultValue={defaultMarkdown}
        onChange={event => onMarkdownChange(event.target.value)}
      />
    );
  },
}));

const asset = {
  id: '1',
  name: 'notes.md',
  type: 'text/markdown',
  localPath: 'notes.md',
} as AssetItem;

describe('MarkdownEditorPanel', () => {
  it('loads text, edits, and saves via writeFile', async () => {
    const writeFile = vi.fn().mockResolvedValue(undefined);
    const onSaved = vi.fn();
    const onClose = vi.fn();
    const workspace = {
      readFile: vi.fn().mockResolvedValue(new TextEncoder().encode('# hello')),
      writeFile,
      isLocalAvailable: () => true,
    };

    render(
      <MarkdownEditorPanel
        asset={asset}
        src={null}
        localPath="notes.md"
        workspace={workspace}
        t={key => key}
        onClose={onClose}
        onSaved={onSaved}
      />,
    );

    const textarea = await screen.findByLabelText('markdown-editor');
    expect(textarea).toHaveValue('# hello');

    await waitFor(() => {
      expect(
        screen.queryByText(/plugin\.kind\.markdown\.unsaved/),
      ).not.toBeInTheDocument();
    });

    fireEvent.change(textarea, { target: { value: '# edited' } });
    expect(
      await screen.findByText(/plugin\.kind\.markdown\.unsaved/),
    ).toBeTruthy();

    const fullscreenBtn = screen.getByRole('button', {
      name: 'plugin.kind.markdown.enterFullscreen',
    });
    fireEvent.click(fullscreenBtn);
    expect(
      screen.getByRole('button', {
        name: 'plugin.kind.markdown.exitFullscreen',
      }),
    ).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'common.save' }));

    await waitFor(() => {
      expect(writeFile).toHaveBeenCalled();
      expect(onSaved).toHaveBeenCalledWith({ path: 'notes.md' });
    });
    // 保存后留在编辑会话，不自动关闭
    expect(onClose).not.toHaveBeenCalled();
    expect(
      screen.queryByText(/plugin\.kind\.markdown\.unsaved/),
    ).not.toBeInTheDocument();
    const written = writeFile.mock.calls[0][1] as Uint8Array;
    expect(new TextDecoder().decode(written)).toBe('# edited');
  });
});
