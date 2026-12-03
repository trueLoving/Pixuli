import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AssetItem } from '@pixuli/core/types';
import { MarkdownEditorPanel } from '../MarkdownEditorPanel';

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
        onClose={() => undefined}
        onSaved={onSaved}
      />,
    );

    const textarea = await screen.findByRole('textbox');
    expect(textarea).toHaveValue('# hello');

    fireEvent.change(textarea, { target: { value: '# edited' } });
    fireEvent.click(screen.getByRole('button', { name: 'common.save' }));

    await waitFor(() => {
      expect(writeFile).toHaveBeenCalled();
      expect(onSaved).toHaveBeenCalledWith({ path: 'notes.md' });
    });
    const written = writeFile.mock.calls[0][1] as Uint8Array;
    expect(new TextDecoder().decode(written)).toBe('# edited');
  });
});
