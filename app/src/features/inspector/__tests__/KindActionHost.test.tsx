import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { AssetItem } from '@pixuli/core/types';
import { KindActionHost } from '../KindActionHost';
import { uiRegistry } from '@/plugins/uiRegistry';

const asset = {
  id: '1',
  name: 'notes.sample',
  type: 'application/octet-stream',
  url: '',
  localPath: 'notes.sample',
} as AssetItem;

describe('KindActionHost', () => {
  afterEach(() => {
    uiRegistry.unregisterKindAction('test.sample');
  });

  it('renders nothing when closed or action missing', () => {
    const { container, rerender } = render(
      <KindActionHost
        actionId={null}
        assets={[asset]}
        open={false}
        onClose={() => undefined}
        t={k => k}
      />,
    );
    expect(container).toBeEmptyDOMElement();

    rerender(
      <KindActionHost
        actionId="missing"
        assets={[asset]}
        open
        onClose={() => undefined}
        t={k => k}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('renders plugin editor panel by action id', () => {
    uiRegistry.registerKindAction({
      id: 'test.sample',
      match: () => true,
      labelKey: 'test.sample',
      panel: 'editor',
      component: ({ onClose }: { onClose: () => void }) => (
        <button type="button" onClick={onClose}>
          plugin-editor
        </button>
      ),
    });

    render(
      <KindActionHost
        actionId="test.sample"
        assets={[asset]}
        open
        onClose={() => undefined}
        t={k => k}
      />,
    );
    expect(screen.getByRole('button', { name: 'plugin-editor' })).toBeTruthy();
  });

  it('renders plugin process panel by action id', () => {
    uiRegistry.registerKindAction({
      id: 'test.sample',
      match: () => true,
      labelKey: 'test.sample',
      panel: 'process',
      selection: 'both',
      component: ({ onClose }: { onClose: () => void }) => (
        <button type="button" onClick={onClose}>
          plugin-process
        </button>
      ),
    });

    render(
      <KindActionHost
        actionId="test.sample"
        assets={[asset]}
        open
        onClose={() => undefined}
        t={k => k}
      />,
    );
    expect(screen.getByRole('button', { name: 'plugin-process' })).toBeTruthy();
  });
});
