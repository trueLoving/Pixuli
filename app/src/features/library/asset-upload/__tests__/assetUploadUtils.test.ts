import { describe, expect, it } from 'vitest';
import { fileTypeLabel, looksLikeImageFile } from '../assetUploadUtils';

const translate = (key: string) => key;

describe('assetUploadUtils', () => {
  it('treats image mime and common image extensions as images', () => {
    expect(
      looksLikeImageFile(new File(['x'], 'photo.jpg', { type: 'image/jpeg' })),
    ).toBe(true);
    expect(looksLikeImageFile(new File(['x'], 'icon.SVG', { type: '' }))).toBe(
      true,
    );
    expect(
      looksLikeImageFile(
        new File(['x'], 'archive.zip', { type: 'application/zip' }),
      ),
    ).toBe(false);
  });

  it('labels unknown files as other', () => {
    expect(
      fileTypeLabel(
        new File(['x'], 'archive.zip', { type: 'application/zip' }),
        translate,
      ),
    ).toBe('image.upload.typeOther');
    expect(
      fileTypeLabel(new File(['x'], 'notes.bin', { type: '' }), translate),
    ).toBe('image.upload.typeOther');
  });
});
