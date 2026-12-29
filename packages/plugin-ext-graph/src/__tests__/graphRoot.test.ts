import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GRAPH_ROOT,
  nodePath,
  normalizeGraphRoot,
  parseNodePath,
} from '../graphRoot';

describe('graphRoot', () => {
  it('normalizes graph roots and rejects traversal', () => {
    expect(normalizeGraphRoot('')).toBe(DEFAULT_GRAPH_ROOT);
    expect(normalizeGraphRoot('/english/')).toBe('english');
    expect(normalizeGraphRoot('notes/../secret')).toBe(DEFAULT_GRAPH_ROOT);
  });

  it('parses node.md paths under the graph root', () => {
    expect(nodePath('english', 'word', 'allow')).toBe(
      'english/words/allow/node.md',
    );
    expect(parseNodePath('english', 'english/words/allow/node.md')).toEqual({
      type: 'word',
      id: 'allow',
    });
    expect(parseNodePath('english', 'english/schema.json')).toBeNull();
    expect(parseNodePath('english', 'other/words/allow/node.md')).toBeNull();
  });
});
