import { describe, expect, it } from 'vitest';
import { resolveAssetErrorMessage } from '../resolveAssetErrorMessage';

describe('resolveAssetErrorMessage', () => {
  const t = (key: string, options?: Record<string, unknown>) =>
    options?.provider ? `${key}:${String(options.provider)}` : key;

  it('splits key|provider', () => {
    expect(resolveAssetErrorMessage('errors.x|GitHub', t)).toBe(
      'errors.x:GitHub',
    );
  });

  it('translates errors.* keys', () => {
    expect(resolveAssetErrorMessage('errors.network', t)).toBe(
      'errors.network',
    );
  });

  it('passes through raw messages', () => {
    expect(resolveAssetErrorMessage('boom', t)).toBe('boom');
  });
});
