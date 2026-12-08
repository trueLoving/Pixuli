import { beforeEach, describe, expect, it, vi } from 'vitest';

const writeFile = vi.fn();
const appendFile = vi.fn();
const readFile = vi.fn();
const readFileInChunks = vi.fn();

vi.mock('@capacitor/filesystem', () => ({
  Directory: { Data: 'DATA' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: {
    writeFile,
    appendFile,
    readFile,
    readFileInChunks,
  },
}));

describe('mobilePluginFileIo', () => {
  beforeEach(() => {
    vi.resetModules();
    writeFile.mockReset();
    appendFile.mockReset();
    readFile.mockReset();
    readFileInChunks.mockReset();
    writeFile.mockResolvedValue(undefined);
    appendFile.mockResolvedValue(undefined);
  });

  it('writes large text in chunks via write + append', async () => {
    const { writeMobilePluginText, MOBILE_PLUGIN_IO_CHUNK } = await import(
      '../mobilePluginFileIo'
    );
    const text = 'a'.repeat(MOBILE_PLUGIN_IO_CHUNK + 100);
    await writeMobilePluginText('plugins/ext.notes/main.mjs', text);
    expect(writeFile).toHaveBeenCalledTimes(1);
    expect(appendFile).toHaveBeenCalledTimes(1);
    expect(writeFile.mock.calls[0][0].data).toHaveLength(
      MOBILE_PLUGIN_IO_CHUNK,
    );
    expect(appendFile.mock.calls[0][0].data).toHaveLength(100);
  });

  it('reads via readFileInChunks when available', async () => {
    readFileInChunks.mockImplementation((_options, callback) => {
      callback({ data: 'hello ' });
      callback({ data: 'world' });
      callback({ data: '' });
      return Promise.resolve('cb-1');
    });
    const { readMobilePluginText } = await import('../mobilePluginFileIo');
    await expect(
      readMobilePluginText('plugins/ext.notes/main.mjs'),
    ).resolves.toBe('hello world');
    expect(readFile).not.toHaveBeenCalled();
  });
});
