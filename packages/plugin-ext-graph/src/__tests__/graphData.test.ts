import { describe, expect, it } from 'vitest';
import { parseGraphPluginData } from '../graphData';

describe('graphData', () => {
  it('keeps a selected node path and ignores invalid payloads', () => {
    expect(parseGraphPluginData(null)).toEqual({ version: 1 });
    expect(
      parseGraphPluginData({ selectedPath: 'graph/words/allow/node.md' }),
    ).toEqual({
      version: 1,
      selectedPath: 'graph/words/allow/node.md',
    });
    expect(parseGraphPluginData({ selectedPath: null })).toEqual({
      version: 1,
      selectedPath: null,
    });
  });
});
