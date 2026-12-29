import { describe, expect, it } from 'vitest';
import { createLocalVault, MemoryWorkspaceAdapter } from '@pixuli/core/vault';
import {
  createGraphNode,
  exampleOf,
  linkSentence,
  loadGraph,
  saveGraphNode,
  setPrimarySentence,
  unlinkSentence,
} from '../graphStore';

async function openVault() {
  const adapter = new MemoryWorkspaceAdapter('desktop');
  const vault = createLocalVault(adapter);
  await vault.open();
  return vault;
}

describe('graphStore', () => {
  it('creates sentence, word and phrase nodes under the graph root', async () => {
    const vault = await openVault();
    const sentence = await createGraphNode(
      vault,
      'english',
      'sentence',
      'Allowing short-term leases.',
    );
    const word = await createGraphNode(vault, 'english', 'word', 'allow');
    const phrase = await createGraphNode(
      vault,
      'english',
      'phrase',
      'short-term lease',
    );

    expect(sentence.path).toBe(
      'english/sentences/allowing-short-term-leases/node.md',
    );
    expect(word.path).toBe('english/words/allow/node.md');
    expect(phrase.path).toBe('english/phrases/short-term-lease/node.md');
    expect(await vault.adapter.exists('english/schema.json')).toBe(true);

    const nodes = await loadGraph(vault, 'english');
    expect(nodes.map(node => node.id)).toEqual([
      'allowing-short-term-leases',
      'allow',
      'short-term-lease',
    ]);
  });

  it('links a word to a sentence and reads the example from primary', async () => {
    const vault = await openVault();
    const sentence = await createGraphNode(
      vault,
      'graph',
      'sentence',
      'Allowing short-term leases.',
    );
    let word = await createGraphNode(vault, 'graph', 'word', 'allow');
    word = await linkSentence(vault, word, sentence.id);

    let nodes = await loadGraph(vault, 'graph');
    word = nodes.find(node => node.id === 'allow')!;
    expect(word.links).toEqual([sentence.id]);
    expect(word.primary).toBe(sentence.id);
    expect(exampleOf(nodes, word)?.body).toBe('Allowing short-term leases.');

    const updated = await saveGraphNode(
      vault,
      nodes.find(node => node.id === sentence.id)!,
      { body: 'The lease allows short-term stays.' },
    );
    expect(updated.body).toBe('The lease allows short-term stays.');

    nodes = await loadGraph(vault, 'graph');
    word = nodes.find(node => node.id === 'allow')!;
    expect(exampleOf(nodes, word)?.body).toBe(
      'The lease allows short-term stays.',
    );
    expect(word.body).toBe('allow');
  });

  it('can switch primary sentence and unlink', async () => {
    const vault = await openVault();
    const first = await createGraphNode(
      vault,
      'graph',
      'sentence',
      'First sentence.',
    );
    const second = await createGraphNode(
      vault,
      'graph',
      'sentence',
      'Second sentence.',
    );
    let phrase = await createGraphNode(vault, 'graph', 'phrase', 'first look');
    phrase = await linkSentence(vault, phrase, first.id);
    phrase = await linkSentence(vault, phrase, second.id);
    phrase = await setPrimarySentence(vault, phrase, second.id);
    expect(phrase.primary).toBe(second.id);

    phrase = await unlinkSentence(vault, phrase, second.id);
    expect(phrase.links).toEqual([first.id]);
    expect(phrase.primary).toBe(first.id);

    phrase = await unlinkSentence(vault, phrase, first.id);
    expect(phrase.links).toEqual([]);
    expect(phrase.primary).toBeNull();
  });
});
