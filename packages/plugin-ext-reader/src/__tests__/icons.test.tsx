import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  BookOpen,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  List,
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
      ChevronLeft,
      ChevronRight,
      List,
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
      expect(svg?.querySelector('path, circle, line')).toBeTruthy();
      unmount();
    }
  });

  it('keeps icon buttons unpadded so mobile WebView does not clip svg', () => {
    const css = fs.readFileSync(cssPath, 'utf8');
    expect(css).toMatch(/\.reader-icon-btn\s*\{[^}]*padding:\s*0;/s);
    expect(css).toMatch(/\.reader-icon-btn\s*\{[^}]*overflow:\s*visible;/s);
    expect(css).toMatch(/\.reader-icon-btn svg\s*\{[^}]*width:\s*1rem;/s);
  });
});
