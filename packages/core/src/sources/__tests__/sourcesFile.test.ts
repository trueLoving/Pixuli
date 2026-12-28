import { describe, expect, it } from 'vitest';
import {
  buildSourcesFile,
  parseSourcesFileText,
  stringifySourcesFile,
} from '../sourcesFile';

const entry = {
  id: 'src_1',
  label: 'owner/repo',
  pluginId: 'github',
  config: {
    owner: 'owner',
    repo: 'repo',
    branch: 'main',
    token: 'secret-token',
    path: 'images',
  },
  createdAt: 1,
  updatedAt: 2,
};

describe('sources file', () => {
  it('round-trips the connection book including token and selection', () => {
    const file = buildSourcesFile([entry], 'src_1');
    const text = stringifySourcesFile(file);
    expect(JSON.parse(text)).toMatchObject({
      kind: 'pixuli-sources',
      schemaVersion: 1,
      selectedSourceId: 'src_1',
    });
    expect(parseSourcesFileText(text)).toEqual(file);
    expect(parseSourcesFileText(text)?.items[0]?.config.token).toBe(
      'secret-token',
    );
  });

  it('accepts the legacy array format', () => {
    const parsed = parseSourcesFileText(JSON.stringify([entry]));
    expect(parsed?.items).toHaveLength(1);
    expect(parsed?.selectedSourceId).toBeNull();
  });

  it('keeps an empty list as an authoritative empty book', () => {
    const parsed = parseSourcesFileText(
      JSON.stringify({
        kind: 'pixuli-sources',
        schemaVersion: 1,
        selectedSourceId: null,
        items: [],
      }),
    );
    expect(parsed?.items).toEqual([]);
  });

  it('returns null for invalid content', () => {
    expect(parseSourcesFileText('{')).toBeNull();
    expect(parseSourcesFileText('{"items":"no"}')).toBeNull();
  });
});
