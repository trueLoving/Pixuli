import { describe, expect, it } from 'vitest';
import {
  READER_HIT_CLASS,
  READER_HIT_CURRENT_CLASS,
  highlightTextLayer,
} from '../textHighlight';

describe('highlightTextLayer', () => {
  it('marks every match and highlights the current occurrence', () => {
    const root = document.createElement('div');
    root.innerHTML = '<span>Hello </span><span>world hello</span>';
    const count = highlightTextLayer(root, 'hello', 1);
    const marks = [...root.querySelectorAll(`mark.${READER_HIT_CLASS}`)];
    expect(count).toBe(2);
    expect(marks).toHaveLength(2);
    expect(marks[0]?.classList.contains(READER_HIT_CURRENT_CLASS)).toBe(false);
    expect(marks[1]?.classList.contains(READER_HIT_CURRENT_CLASS)).toBe(true);
    expect(root.textContent?.toLowerCase()).toBe('hello world hello');
  });

  it('clears previous highlights when query is empty', () => {
    const root = document.createElement('div');
    root.textContent = 'hello';
    highlightTextLayer(root, 'hello', 0);
    expect(root.querySelectorAll('mark')).toHaveLength(1);
    expect(highlightTextLayer(root, '  ', null)).toBe(0);
    expect(root.querySelectorAll('mark')).toHaveLength(0);
    expect(root.textContent).toBe('hello');
  });
});
