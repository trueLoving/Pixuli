/** 顶栏前两项固定为撤销 / 重做，供桌面与移动端共用。 */
export const NOTES_HISTORY_BUTTON_COUNT = 2;

export type NotesHistoryButtonState = {
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string;
  redoLabel: string;
};

function decorateHistoryButton(
  button: HTMLButtonElement | undefined,
  kind: 'undo' | 'redo',
  enabled: boolean,
  label: string,
): void {
  if (!button) return;
  if (button.dataset.extNotesHistory !== kind) {
    button.dataset.extNotesHistory = kind;
  }
  if (button.disabled === enabled) button.disabled = !enabled;
  if (button.getAttribute('aria-label') !== label) {
    button.setAttribute('aria-label', label);
  }
  if (button.title !== label) button.title = label;
}

/** Crepe 顶栏会随编辑状态重绘，需在每次更新后补回禁用态与无障碍文案。 */
export function applyNotesHistoryButtons(
  root: ParentNode,
  state: NotesHistoryButtonState,
): void {
  const items = root.querySelectorAll<HTMLButtonElement>(
    '.milkdown-top-bar .top-bar-item',
  );
  decorateHistoryButton(items[0], 'undo', state.canUndo, state.undoLabel);
  decorateHistoryButton(items[1], 'redo', state.canRedo, state.redoLabel);
}
