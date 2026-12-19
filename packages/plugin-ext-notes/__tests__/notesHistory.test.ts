/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { applyNotesHistoryButtons } from '../src/notesHistory';

function mountBar(count: number): HTMLElement {
  const root = document.createElement('div');
  const bar = document.createElement('div');
  bar.className = 'milkdown-top-bar';
  for (let i = 0; i < count; i += 1) {
    const button = document.createElement('button');
    button.className = 'top-bar-item';
    bar.appendChild(button);
  }
  root.appendChild(bar);
  return root;
}

describe('applyNotesHistoryButtons', () => {
  it('marks the first two toolbar buttons as undo and redo', () => {
    const root = mountBar(4);
    applyNotesHistoryButtons(root, {
      canUndo: true,
      canRedo: false,
      undoLabel: '撤销',
      redoLabel: '重做',
    });

    const buttons = root.querySelectorAll<HTMLButtonElement>('.top-bar-item');
    expect(buttons[0]?.dataset.extNotesHistory).toBe('undo');
    expect(buttons[0]?.disabled).toBe(false);
    expect(buttons[0]?.getAttribute('aria-label')).toBe('撤销');
    expect(buttons[1]?.dataset.extNotesHistory).toBe('redo');
    expect(buttons[1]?.disabled).toBe(true);
    expect(buttons[1]?.getAttribute('aria-label')).toBe('重做');
    expect(buttons[2]?.dataset.extNotesHistory).toBeUndefined();
  });
});
