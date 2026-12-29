import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import AssetUpload from '../AssetUpload';
import { LARGE_LIBRARY_UPLOAD_WARN_BYTES } from '../libraryUploadAccept';
import zhImage from '@/i18n/locales/zh-CN/image.json';
import enImage from '@/i18n/locales/en-US/image.json';

const showInfo = vi.fn();

vi.mock('@/ui/feedback/toast', () => ({
  showInfo: (...args: unknown[]) => showInfo(...args),
  showLoading: vi.fn(() => 'toast'),
  updateLoadingToError: vi.fn(),
  updateLoadingToSuccess: vi.fn(),
}));

const translate = (key: string) => {
  const path = key.split('.');
  let current: unknown = zhImage;
  for (const part of path) {
    if (!current || typeof current !== 'object') return key;
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === 'string' ? current : key;
};

function renderUpload(initialFiles?: File[]) {
  return render(
    <AssetUpload
      onUploadAsset={vi.fn(async () => undefined)}
      onUploadMultipleAssets={vi.fn(async () => undefined)}
      loading={false}
      t={translate}
      initialFiles={initialFiles}
    />,
  );
}

describe('AssetUpload ingest', () => {
  beforeEach(() => {
    showInfo.mockReset();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:mock'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });
  });

  it('keeps the file picker unrestricted and explains fallback preview', () => {
    const { container } = renderUpload();
    const input = container.querySelector('input[type="file"]');
    expect(input).toBeTruthy();
    expect(input).not.toHaveAttribute('accept');
    expect(input).not.toBeDisabled();
    expect(
      screen.getByText(zhImage.image.upload.supportedFormats),
    ).toBeInTheDocument();
  });

  it('accepts a file without a matching Kind plugin', async () => {
    renderUpload([
      new File(['payload'], 'archive.zip', { type: 'application/zip' }),
    ]);
    expect(await screen.findByText('archive.zip')).toBeInTheDocument();
    expect(
      screen.getByText(zhImage.image.upload.typeOther),
    ).toBeInTheDocument();
    const addMore = screen
      .getByText(zhImage.image.upload.addMore)
      .closest('button')
      ?.parentElement?.querySelector('input[type="file"]');
    expect(addMore).toBeTruthy();
    expect(addMore).not.toHaveAttribute('accept');
  });

  it('skips hidden files and still accepts unmatched files', async () => {
    renderUpload([
      new File(['x'], '.env'),
      new File(['payload'], 'notes.bin', { type: 'application/octet-stream' }),
    ]);
    expect(await screen.findByText('notes.bin')).toBeInTheDocument();
    expect(screen.queryByText('.env')).not.toBeInTheDocument();
    expect(showInfo).toHaveBeenCalledWith(
      zhImage.image.upload.skippedHidden.replace('{count}', '1'),
    );
  });

  it('warns on oversized files and still opens the confirm form', async () => {
    const large = new File(['x'], 'large.bin');
    Object.defineProperty(large, 'size', {
      value: LARGE_LIBRARY_UPLOAD_WARN_BYTES + 1,
    });
    renderUpload([large]);
    expect(await screen.findByText('large.bin')).toBeInTheDocument();
    await waitFor(() => {
      expect(showInfo).toHaveBeenCalledWith(
        zhImage.image.upload.largeFileWarn
          .replace('{count}', '1')
          .replace('{size}', '50 MB'),
      );
    });
  });

  it('keeps upload locale keys for unrestricted ingest', () => {
    expect(zhImage.image.upload.supportedFormats).toContain('任意文件');
    expect(enImage.image.upload.supportedFormats).toMatch(/Any file/i);
    expect(zhImage.image.upload.skippedHidden).toContain('{count}');
    expect(enImage.image.upload.largeFileWarn).toContain('{size}');
  });
});
