/** @vitest-environment jsdom */
import { createElement } from 'react';
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { NotesCrepeEditor } from '../src/NotesCrepeEditor';

afterEach(() => cleanup());

it('highlights and scrolls to search matches in the editor', async () => {
  const scroll = vi.fn();
  Element.prototype.scrollIntoView = scroll;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  if (!window.matchMedia) {
    window.matchMedia = (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
    })) as unknown as typeof window.matchMedia;
  }
  const props = {
    defaultMarkdown: 'Hello **needle** and NEEDLE',
  };
  const view = render(
    createElement(NotesCrepeEditor, { ...props, searchHighlight: 'needle' }),
  );
  await waitFor(
    () => {
      expect(
        Array.from(
          view.container.querySelectorAll('.ext-notes-search-match'),
        ).map(node => node.textContent),
      ).toEqual(['needle', 'NEEDLE']);
      expect(scroll).toHaveBeenCalled();
    },
    { timeout: 5000 },
  );
  view.rerender(
    createElement(NotesCrepeEditor, { ...props, searchHighlight: '' }),
  );
  await waitFor(() =>
    expect(
      view.container.querySelectorAll('.ext-notes-search-match'),
    ).toHaveLength(0),
  );
});
