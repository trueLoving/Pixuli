/** @vitest-environment jsdom */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const platform = { current: 'desktop' as 'desktop' | 'mobile' };

vi.mock('../pluginApp', () => ({
  requireReaderPluginApp: () => ({
    getPlatform: () => platform.current,
    getVault: () => ({
      adapter: {
        readFile: async () => new Uint8Array([1, 2, 3]),
      },
    }),
  }),
}));

vi.mock('../pdfEngine', () => ({
  openPdfFromVault: async () => fakeDoc,
  loadPdfjs: async () => ({
    setLayerDimensions() {},
    TextLayer: class {
      cancel() {}
      async render() {}
    },
  }),
}));

vi.mock('../outline', () => ({
  flattenPdfOutline: async () => [{ title: 'Intro', page: 1, depth: 0 }],
}));

const fakeDoc = {
  numPages: 3,
  destroy: async () => {},
  getPage: async (pageNumber: number) => ({
    getViewport: ({ scale }: { scale: number }) => ({
      width: (pageNumber === 2 ? 280 : 200) * scale,
      height: (pageNumber === 2 ? 200 : 280) * scale,
    }),
    render: () => ({
      promise: Promise.resolve(),
      cancel() {},
    }),
    getTextContent: async () => ({
      items: [{ str: pageNumber === 2 ? 'hello hello' : `page ${pageNumber}` }],
    }),
  }),
};

import { PdfReaderPane } from '../ui/PdfReaderPane';

const messages: Record<string, string> = {
  pageOf: '{page} / {total}',
  hitOf: '{current} / {total}',
};

function t(key: string) {
  return messages[key] ?? key;
}

class FakeObserver {
  observe() {}
  disconnect() {}
  unobserve() {}
}

describe('PdfReaderPane', () => {
  beforeEach(() => {
    platform.current = 'desktop';
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockReturnValue({
        matches: false,
        addEventListener() {},
        removeEventListener() {},
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function renderPane() {
    return render(
      <PdfReaderPane
        path="docs/a.pdf"
        title="a.pdf"
        initialPage={1}
        bookmarkedPages={[]}
        invertPages={false}
        t={t}
        locale={key => key}
        onBack={() => {}}
        onPageChange={() => {}}
        onToggleBookmark={() => {}}
        onJumpBookmark={() => {}}
        onToggleInvert={() => {}}
      />,
    );
  }

  it('jumps pages only after the page field is committed', async () => {
    renderPane();
    const input = await screen.findByLabelText('jumpPage');
    fireEvent.change(input, { target: { value: '3' } });
    expect(input).toHaveValue('3');
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => {
      expect(screen.getByText('3 / 3')).toBeInTheDocument();
    });
  });

  it('opens search, lists every hit, and moves to the next match', async () => {
    renderPane();
    fireEvent.click(await screen.findByLabelText('search'));
    const field = await screen.findByPlaceholderText('searchPlaceholder');
    fireEvent.change(field, { target: { value: 'hello' } });
    expect(await screen.findByText('1 / 2')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('nextHit'));
    expect(await screen.findByText('2 / 2')).toBeInTheDocument();
  });

  it('uses a slim toolbar and bottom tools on mobile', async () => {
    platform.current = 'mobile';
    renderPane();
    expect(await screen.findByLabelText('more')).toBeInTheDocument();
    expect(screen.getByLabelText('outline')).toBeInTheDocument();
    expect(screen.queryByLabelText('zoomIn')).toBeNull();
    fireEvent.click(screen.getByLabelText('more'));
    expect(screen.getByText('zoomIn')).toBeInTheDocument();
    expect(screen.getByText('immersive')).toBeInTheDocument();
    expect(screen.getByText('nightPages')).toBeInTheDocument();
  });

  it('sizes mixed pages from each page viewport', async () => {
    const { container } = renderPane();
    await screen.findByLabelText('jumpPage');
    await waitFor(() => {
      const pages = container.querySelectorAll('.reader-page-inner');
      expect(pages.length).toBeGreaterThan(1);
      expect((pages[1] as HTMLElement).style.width).not.toBe(
        (pages[0] as HTMLElement).style.width,
      );
    });
  });

  it('toggles night reading from the toolbar', async () => {
    const onToggleInvert = vi.fn();
    const { rerender } = render(
      <PdfReaderPane
        path="docs/a.pdf"
        title="a.pdf"
        initialPage={1}
        bookmarkedPages={[]}
        invertPages={false}
        t={t}
        locale={key => key}
        onBack={() => {}}
        onPageChange={() => {}}
        onToggleBookmark={() => {}}
        onJumpBookmark={() => {}}
        onToggleInvert={onToggleInvert}
      />,
    );
    fireEvent.click(await screen.findByLabelText('nightPages'));
    expect(onToggleInvert).toHaveBeenCalledTimes(1);
    rerender(
      <PdfReaderPane
        path="docs/a.pdf"
        title="a.pdf"
        initialPage={1}
        bookmarkedPages={[]}
        invertPages
        t={t}
        locale={key => key}
        onBack={() => {}}
        onPageChange={() => {}}
        onToggleBookmark={() => {}}
        onJumpBookmark={() => {}}
        onToggleInvert={onToggleInvert}
      />,
    );
    expect(document.querySelector('.reader-pane--invert')).toBeTruthy();
    expect(screen.getByLabelText('dayPages')).toBeInTheDocument();
  });
});
