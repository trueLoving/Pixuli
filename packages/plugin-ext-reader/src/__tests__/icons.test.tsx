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
      expect(svg?.querySelector('path, circle, line')).toBeTruthy();
      unmount();
    }
  });
});
