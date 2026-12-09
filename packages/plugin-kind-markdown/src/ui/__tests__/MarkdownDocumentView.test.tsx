import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarkdownDocumentView } from '../MarkdownDocumentView';

vi.mock('../MarkdownCrepeEditor', () => ({
  MarkdownCrepeEditor: ({
    defaultMarkdown,
    surface,
  }: {
    defaultMarkdown: string;
    surface?: string;
  }) => (
    <div data-testid="crepe-preview" data-surface={surface}>
      {defaultMarkdown}
    </div>
  ),
}));

describe('MarkdownDocumentView', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads local workspace file without fetch', async () => {
    const readFile = vi
      .fn()
      .mockResolvedValue(new TextEncoder().encode('# Local\n\nBody'));
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MarkdownDocumentView
        src="blob:http://localhost/ignored"
        localPath="docs/readme.md"
        readFile={readFile}
        isLocalAvailable={() => true}
        variant="modal"
        loadingLabel="loading"
        errorLabel="failed"
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('crepe-preview')).toHaveTextContent('# Local');
    });
    expect(screen.getByTestId('crepe-preview')).toHaveAttribute(
      'data-surface',
      'preview',
    );
    expect(screen.getByTestId('crepe-preview')).toHaveTextContent('Body');
    expect(readFile).toHaveBeenCalledWith('docs/readme.md');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('renders fetched markdown content for remote urls', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        text: async () => '# Hello\n\nWorld',
      }),
    );

    render(
      <MarkdownDocumentView
        src="https://example.com/readme.md"
        variant="modal"
        loadingLabel="loading"
        errorLabel="failed"
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent('loading');
    await waitFor(() => {
      expect(screen.getByTestId('crepe-preview')).toHaveTextContent('# Hello');
    });
    expect(screen.getByTestId('crepe-preview')).toHaveTextContent('World');
  });

  it('shows error when fetch fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
      }),
    );

    render(
      <MarkdownDocumentView
        src="https://example.com/missing.md"
        variant="modal"
        loadingLabel="loading"
        errorLabel="failed"
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('failed');
    });
  });

  it('does not load file content in inspector', async () => {
    const readFile = vi.fn();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MarkdownDocumentView
        src="blob:http://localhost/ignored"
        localPath="docs/readme.md"
        readFile={readFile}
        isLocalAvailable={() => true}
        variant="inspector"
        inspectorHintLabel="Open preview to view"
      />,
    );

    expect(screen.getByText('Open preview to view')).toBeInTheDocument();
    expect(screen.getByText('MD')).toBeInTheDocument();
    expect(screen.queryByTestId('crepe-preview')).not.toBeInTheDocument();
    expect(readFile).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
