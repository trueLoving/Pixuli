import { describe, expect, it } from 'vitest';
import {
  filesOverUploadWarnSize,
  filterUploadableLibraryFiles,
  isUploadableLibraryFile,
  LARGE_LIBRARY_UPLOAD_WARN_BYTES,
} from '../libraryUploadAccept';

function fileWithPath(name: string, relative: string, size = 1): File {
  const file = new File([new Uint8Array(size)], name, {
    type: 'application/octet-stream',
  });
  Object.defineProperty(file, 'webkitRelativePath', {
    value: relative,
  });
  return file;
}

describe('libraryUploadAccept', () => {
  it('accepts files without a matching Kind plugin', () => {
    const { accepted, rejected } = filterUploadableLibraryFiles([
      new File(['x'], 'a.jpg', { type: 'image/jpeg' }),
      new File(['x'], 'notes.bin', { type: 'application/octet-stream' }),
      new File(['x'], 'archive.zip', { type: 'application/zip' }),
      new File(['x'], 'doc.pdf', { type: 'application/pdf' }),
    ]);
    expect(accepted.map(file => file.name).sort()).toEqual([
      'a.jpg',
      'archive.zip',
      'doc.pdf',
      'notes.bin',
    ]);
    expect(rejected).toEqual([]);
  });

  it('rejects hidden files and reserved workspace paths', () => {
    expect(isUploadableLibraryFile(new File(['x'], '.DS_Store'))).toBe(false);
    expect(isUploadableLibraryFile(new File(['x'], '.env'))).toBe(false);
    expect(
      isUploadableLibraryFile(
        fileWithPath('settings.json', 'workspace/.pixuli/settings.json'),
      ),
    ).toBe(false);
    expect(
      isUploadableLibraryFile(fileWithPath('config', 'repo/.git/config')),
    ).toBe(false);
    expect(
      isUploadableLibraryFile(
        fileWithPath('manifest.json', 'notes/.metadata/manifest.json'),
      ),
    ).toBe(false);
    expect(
      isUploadableLibraryFile(fileWithPath('photo.jpg', 'album/photo.jpg')),
    ).toBe(true);
  });

  it('keeps unmatched files and rejects hidden ones in the same batch', () => {
    const { accepted, rejected } = filterUploadableLibraryFiles([
      new File(['x'], 'archive.zip', { type: 'application/zip' }),
      new File(['x'], '.env'),
      new File(['x'], 'notes.docx', {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }),
      fileWithPath('settings.json', 'workspace/.pixuli/settings.json'),
    ]);
    expect(accepted.map(file => file.name).sort()).toEqual([
      'archive.zip',
      'notes.docx',
    ]);
    expect(rejected.map(file => file.name).sort()).toEqual([
      '.env',
      'settings.json',
    ]);
  });

  it('rejects empty names, parent segments, and backslash reserved paths', () => {
    expect(isUploadableLibraryFile(new File(['x'], ''))).toBe(false);
    expect(
      isUploadableLibraryFile(
        fileWithPath('secret.txt', 'album/../secret.txt'),
      ),
    ).toBe(false);
    expect(
      isUploadableLibraryFile(
        fileWithPath('settings.json', 'workspace\\.pixuli\\settings.json'),
      ),
    ).toBe(false);
  });

  it('flags oversized files without rejecting them', () => {
    const small = new File(['x'], 'small.bin');
    const exact = new File(['x'], 'exact.bin');
    const large = new File(['x'], 'large.bin');
    Object.defineProperty(exact, 'size', {
      value: LARGE_LIBRARY_UPLOAD_WARN_BYTES,
    });
    Object.defineProperty(large, 'size', {
      value: LARGE_LIBRARY_UPLOAD_WARN_BYTES + 1,
    });
    expect(isUploadableLibraryFile(large)).toBe(true);
    expect(
      filesOverUploadWarnSize([small, exact, large]).map(file => file.name),
    ).toEqual(['large.bin']);
  });
});
