import { afterEach, describe, expect, it, vi } from 'vitest';

const getDocument = vi.fn();

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: (...args: unknown[]) => getDocument(...args),
}));

import { __resetPdfjsForTests, openPdfFromVault } from '../pdfEngine';

describe('openPdfFromVault', () => {
  afterEach(() => {
    getDocument.mockReset();
    __resetPdfjsForTests();
  });

  it('reads vault bytes and opens the document', async () => {
    const readFile = vi.fn(async () => new Uint8Array([1, 2, 3, 4]));
    const doc = { numPages: 2 };
    getDocument.mockReturnValue({ promise: Promise.resolve(doc) });

    const result = await openPdfFromVault('docs/a.pdf', readFile);

    expect(result).toBe(doc);
    expect(readFile).toHaveBeenCalledWith('docs/a.pdf');
    expect(getDocument).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.any(ArrayBuffer),
        isEvalSupported: false,
      }),
    );
  });

  it('forwards pdf loading progress', async () => {
    const readFile = vi.fn(async () => new Uint8Array([1, 2, 3, 4]));
    const doc = { numPages: 1 };
    const task: {
      promise: Promise<typeof doc>;
      onProgress?: (progress: { loaded: number; total: number }) => void;
    } = { promise: Promise.resolve(doc) };
    getDocument.mockReturnValue(task);
    const onProgress = vi.fn();

    await openPdfFromVault('docs/a.pdf', readFile, { onProgress });
    task.onProgress?.({ loaded: 40, total: 80 });
    expect(onProgress).toHaveBeenCalledWith(40, 80);
  });
});
