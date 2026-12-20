/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  NOTES_TOOLBAR_MORE_ATTR,
  NOTES_TOOLBAR_OVERFLOW_CLASS,
  applyNotesToolbarOverflow,
  countVisibleToolbarSlots,
  resetNotesToolbarOverflow,
} from '../src/notesToolbarOverflow';

describe('notes toolbar overflow', () => {
  it('keeps every slot when they fit on one row', () => {
    expect(countVisibleToolbarSlots([32, 32, 80, 32], 200, 36)).toBe(4);
  });

  it('reserves room for more and keeps a prefix of slots', () => {
    expect(countVisibleToolbarSlots([40, 40, 40, 40, 40], 130, 36)).toBe(2);
  });

  it('always leaves at least one slot off the first row when overflowing', () => {
    expect(countVisibleToolbarSlots([200, 40], 180, 36)).toBe(1);
  });
});

function mockMobileLayout(slotWidth: number): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: query.includes('max-width: 720px'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function mockRect(this: HTMLElement) {
      const width = this.classList.contains('ext-notes-toolbar-more-btn')
        ? 36
        : slotWidth;
      return {
        width,
        height: 36,
        top: 0,
        left: 0,
        right: width,
        bottom: 36,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      } as DOMRect;
    },
  );
}

function mountToolbar(slotCount: number, barWidth: number): HTMLElement {
  const root = document.createElement('div');
  root.className = 'ext-notes-crepe ext-notes-crepe--editor';
  const bar = document.createElement('div');
  bar.className = 'milkdown-top-bar';
  Object.defineProperty(bar, 'clientWidth', {
    configurable: true,
    value: barWidth,
  });
  const inner = document.createElement('div');
  inner.className = 'top-bar-inner';
  for (let i = 0; i < slotCount; i += 1) {
    const button = document.createElement('button');
    button.className = 'top-bar-item';
    inner.appendChild(button);
  }
  bar.appendChild(inner);
  root.appendChild(bar);
  document.body.appendChild(root);
  return root;
}

describe('applyNotesToolbarOverflow', () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  it('hides overflow slots and shows more on a narrow bar', async () => {
    mockMobileLayout(40);
    const root = mountToolbar(5, 130);
    applyNotesToolbarOverflow(root, { moreLabel: '更多' });
    await Promise.resolve();

    const more = root.querySelector(`[${NOTES_TOOLBAR_MORE_ATTR}]`);
    expect(more).toBeTruthy();
    expect((more as HTMLButtonElement).hidden).toBe(false);
    expect(more?.getAttribute('aria-label')).toBe('更多');
    const hidden = root.querySelectorAll(`.${NOTES_TOOLBAR_OVERFLOW_CLASS}`);
    expect(hidden.length).toBeGreaterThan(0);
    expect(
      root
        .querySelectorAll('.top-bar-item')[0]
        ?.classList.contains(NOTES_TOOLBAR_OVERFLOW_CLASS),
    ).toBe(false);
  });

  it('opens remaining slots above the first row', async () => {
    mockMobileLayout(40);
    const root = mountToolbar(5, 130);
    applyNotesToolbarOverflow(root, { moreLabel: '更多' });
    await Promise.resolve();

    root
      .querySelector<HTMLButtonElement>(`[${NOTES_TOOLBAR_MORE_ATTR}]`)
      ?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await Promise.resolve();

    expect(
      root
        .querySelector('.milkdown-top-bar')
        ?.classList.contains('ext-notes-toolbar--more-open'),
    ).toBe(true);
    expect(
      root.querySelectorAll(`.${NOTES_TOOLBAR_OVERFLOW_CLASS}`).length,
    ).toBe(0);
    expect(root.querySelector('.ext-notes-toolbar-more-break')).toBeTruthy();
    expect(
      (root.querySelector('.ext-notes-toolbar-more-break') as HTMLElement)
        .hidden,
    ).toBe(false);
    expect(root.querySelector('.ext-notes-toolbar-more-backdrop')).toBeTruthy();
  });

  it('restores the desktop toolbar when the viewport is wide', async () => {
    mockMobileLayout(40);
    const root = mountToolbar(5, 130);
    applyNotesToolbarOverflow(root, { moreLabel: '更多' });
    await Promise.resolve();

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: () => ({
        matches: false,
        media: '',
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }),
    });
    applyNotesToolbarOverflow(root, { moreLabel: '更多' });
    await Promise.resolve();
    resetNotesToolbarOverflow(root);

    expect(root.querySelector(`[${NOTES_TOOLBAR_MORE_ATTR}]`)).toBeNull();
    expect(
      root.querySelectorAll(`.${NOTES_TOOLBAR_OVERFLOW_CLASS}`).length,
    ).toBe(0);
  });
});
