/** @vitest-environment jsdom */
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { MergeNotesSheet } from '../src/MergeNotesSheet';

afterEach(() => {
  cleanup();
});

const t = (key: string) => key.split('.').pop()!;

describe('MergeNotesSheet', () => {
  it('renders source and target folders as selects', () => {
    const onConfirm = vi.fn();
    const view = render(
      createElement(MergeNotesSheet, {
        open: true,
        narrow: false,
        folders: ['notes', 'notes/10-Daily', 'notes/20-Review'],
        notePaths: [
          'notes/10-Daily/2026-04-01.md',
          'notes/10-Daily/2026-04-30.md',
        ],
        initialSource: 'notes/10-Daily',
        busy: false,
        t,
        onClose: () => {},
        onConfirm,
      }),
    );

    const source = view.getByLabelText('mergeSource') as HTMLSelectElement;
    const target = view.getByLabelText('mergeTarget') as HTMLSelectElement;
    expect(source.tagName).toBe('SELECT');
    expect(target.tagName).toBe('SELECT');
    expect(source.value).toBe('notes/10-Daily');
    expect(target.value).toBe('notes/20-Review');
    expect(Array.from(source.options).map(option => option.value)).toEqual([
      'notes',
      'notes/10-Daily',
      'notes/20-Review',
    ]);

    fireEvent.change(target, { target: { value: 'notes' } });
    expect(target.value).toBe('notes');
    fireEvent.change(target, { target: { value: 'notes/20-Review' } });
    fireEvent.click(view.getByRole('button', { name: 'mergeConfirm' }));
    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceFolder: 'notes/10-Daily',
        targetFolder: 'notes/20-Review',
        month: '2026-04',
      }),
    );
  });
});
