/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import {
  MERMAID_ZOOM,
  attachMermaidZoom,
  clampZoom,
  cloneSvgWithFreshId,
  closeMermaidViewer,
  installMermaidZoomHandlers,
  svgNaturalSize,
} from '../src/mermaidZoom';

let uninstall: (() => void) | null = null;

function renderedWrap(): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'ext-notes-mermaid';
  wrap.innerHTML =
    '<svg viewBox="0 0 400 200" style="max-width: 400px"><g></g></svg>';
  document.body.appendChild(wrap);
  return wrap;
}

function button(root: ParentNode, label: string): HTMLButtonElement {
  const found = root.querySelector<HTMLButtonElement>(
    `button[aria-label="${label}"]`,
  );
  if (!found) throw new Error(`button not found: ${label}`);
  return found;
}

afterEach(() => {
  uninstall?.();
  uninstall = null;
  closeMermaidViewer();
  document.body.innerHTML = '';
});

describe('mermaid zoom', () => {
  it('clamps zoom into range', () => {
    expect(clampZoom(10)).toBe(MERMAID_ZOOM.max);
    expect(clampZoom(0.1)).toBe(MERMAID_ZOOM.min);
    expect(clampZoom(Number.NaN)).toBe(1);
  });

  it('reads natural size from viewBox', () => {
    const svg = renderedWrap().querySelector('svg')!;
    expect(svgNaturalSize(svg)).toEqual({ width: 400, height: 200 });
  });

  /** 模拟 Crepe：预览元素经 innerHTML 重建，直接绑定的监听全部丢失 */
  function rebuiltLikeCrepe(): HTMLElement {
    const source = renderedWrap();
    attachMermaidZoom(source);
    const container = document.createElement('div');
    container.innerHTML = source.outerHTML;
    source.remove();
    document.body.appendChild(container);
    return container.querySelector<HTMLElement>('.ext-notes-mermaid')!;
  }

  it('zooms inline after the preview is rebuilt from HTML', () => {
    uninstall = installMermaidZoomHandlers();
    const wrap = rebuiltLikeCrepe();
    const svg = wrap.querySelector('svg')!;

    button(wrap, 'Zoom in').click();
    button(wrap, 'Zoom in').click();
    expect(svg.style.width).toBe('600px');
    expect(svg.style.maxWidth).toBe('none');
    expect(wrap.dataset.zoomed).toBe('true');

    button(wrap, 'Fit width').click();
    expect(svg.style.width).toBe('');
    expect(svg.style.maxWidth).toBe('100%');
  });

  it('opens full screen from a rebuilt preview and closes on Escape', () => {
    uninstall = installMermaidZoomHandlers();
    const wrap = rebuiltLikeCrepe();
    button(wrap, 'Full screen').click();
    const viewer = document.querySelector('.ext-notes-mermaid-viewer');
    expect(viewer).not.toBeNull();
    expect(viewer!.querySelector('svg')).not.toBe(wrap.querySelector('svg'));

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.querySelector('.ext-notes-mermaid-viewer')).toBeNull();
  });

  it('keeps clicks on the zoom bar away from the editor', () => {
    uninstall = installMermaidZoomHandlers();
    const wrap = rebuiltLikeCrepe();
    let reachedEditor = false;
    wrap.parentElement!.addEventListener('mousedown', () => {
      reachedEditor = true;
    });
    button(wrap, 'Zoom in').dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true }),
    );
    expect(reachedEditor).toBe(false);
  });

  it('keeps mermaid styles working in the full-screen copy', () => {
    const wrap = document.createElement('div');
    wrap.innerHTML =
      '<svg id="mmd-1" viewBox="0 0 10 10"><style>#mmd-1 .node rect{fill:#eee}</style>' +
      '<defs><marker id="mmd-1_pointEnd"></marker></defs>' +
      '<path marker-end="url(#mmd-1_pointEnd)"></path></svg>';
    const copy = cloneSvgWithFreshId(wrap.querySelector('svg')!);
    expect(copy.id).toBe('mmd-1-viewer');
    expect(copy.querySelector('style')!.textContent).toContain(
      '#mmd-1-viewer .node rect',
    );
    expect(copy.querySelector('marker')!.id).toBe('mmd-1-viewer_pointEnd');
    expect(copy.querySelector('path')!.getAttribute('marker-end')).toBe(
      'url(#mmd-1-viewer_pointEnd)',
    );
  });

  it('does nothing once handlers are uninstalled', () => {
    installMermaidZoomHandlers()();
    const wrap = rebuiltLikeCrepe();
    button(wrap, 'Zoom in').click();
    expect(wrap.querySelector('svg')!.style.width).toBe('');
  });
});
