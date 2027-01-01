import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  BookOpen,
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  List,
  Maximize,
  Moon,
  MoreHorizontal,
  RectangleVertical,
  Rows3,
  Search,
  ZoomIn,
  ZoomOut,
} from '../ui/icons';

const cssPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../ui/ReaderActivity.css',
);

describe('reader icons', () => {
  it('renders inline svg icons used by the activity bar and reader toolbar', () => {
    const icons = [
      BookOpen,
      Bookmark,
      BookmarkCheck,
      ChevronDown,
      ChevronLeft,
      ChevronRight,
      ChevronUp,
      List,
      Maximize,
      Moon,
      MoreHorizontal,
      RectangleVertical,
      Rows3,
      Search,
      ZoomIn,
      ZoomOut,
    ];
    for (const Icon of icons) {
      const { container, unmount } = render(<Icon size={16} aria-hidden />);
      const svg = container.querySelector('svg');
      expect(svg).toBeTruthy();
      expect(svg?.getAttribute('width')).toBe('16');
      expect(svg?.getAttribute('xmlns')).toBe('http://www.w3.org/2000/svg');
      expect(svg?.querySelector('path, circle, line, rect')).toBeTruthy();
      unmount();
    }
  });

  it('keeps icon buttons unpadded so mobile WebView does not clip svg', () => {
    const css = fs.readFileSync(cssPath, 'utf8');
    expect(css).toMatch(/\.reader-icon-btn\s*\{[^}]*padding:\s*0;/s);
    expect(css).toMatch(/\.reader-icon-btn\s*\{[^}]*overflow:\s*visible;/s);
    expect(css).toMatch(/\.reader-icon-btn svg\s*\{[^}]*width:\s*1rem;/s);
  });

  it('uses a bottom sheet and larger touch targets on narrow readers', () => {
    const css = fs.readFileSync(cssPath, 'utf8');
    expect(css).toMatch(/\.reader-side--sheet/);
    expect(css).toMatch(/\.reader-bottom-bar/);
    expect(css).toMatch(
      /\.reader-pane--narrow \.reader-icon-btn\s*\{[^}]*min-height:\s*2\.75rem;/s,
    );
    expect(css).toMatch(/\.reader-page \.textLayer/);
    expect(css).toMatch(/\.reader-pane--invert \.reader-page-canvas/);
    expect(css).toMatch(/\.reader-page-skeleton/);
    expect(css).toMatch(/\.reader-scroller--page/);
    expect(css).toMatch(/\.reader-page-stage/);
    expect(css).toMatch(
      /\.reader-scroller--page\s*\{[^}]*overflow:\s*hidden;/s,
    );
  });
});
