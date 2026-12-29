import { describe, expect, it } from 'vitest';
import {
  parseNodeMarkdown,
  serializeNodeMarkdown,
  slugifyNodeId,
  uniqueNodeId,
} from '../nodeMarkdown';

describe('nodeMarkdown', () => {
  it('round-trips word frontmatter and body', () => {
    const raw = serializeNodeMarkdown({
      id: 'allow',
      type: 'word',
      body: 'allow',
      links: ['lease-rule'],
      primary: 'lease-rule',
    });
    expect(parseNodeMarkdown(raw, { id: 'allow', type: 'word' })).toEqual({
      id: 'allow',
      type: 'word',
      body: 'allow',
      links: ['lease-rule'],
      primary: 'lease-rule',
    });
  });

  it('keeps sentence body and drops copied example links', () => {
    const parsed = parseNodeMarkdown(
      '---\nid: lease-rule\ntype: sentence\nlinks:\n  - allow\n---\nAllowing short-term leases.\n',
      { id: 'lease-rule', type: 'sentence' },
    );
    expect(parsed).toMatchObject({
      id: 'lease-rule',
      type: 'sentence',
      body: 'Allowing short-term leases.',
      links: [],
      primary: null,
    });
  });

  it('falls back to path identity when frontmatter is missing', () => {
    expect(
      parseNodeMarkdown('short-term lease', {
        id: 'short-term-lease',
        type: 'phrase',
      }),
    ).toEqual({
      id: 'short-term-lease',
      type: 'phrase',
      body: 'short-term lease',
      links: [],
      primary: null,
    });
  });

  it('slugifies node ids and avoids collisions', () => {
    expect(slugifyNodeId('Allowing short-term leases.')).toBe(
      'allowing-short-term-leases',
    );
    expect(slugifyNodeId('短期租赁')).toBe('短期租赁');
    expect(uniqueNodeId('allow', ['allow', 'allow-2'])).toBe('allow-3');
  });
});
