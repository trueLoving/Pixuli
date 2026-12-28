export type NoteDiffLine = {
  type: 'same' | 'removed' | 'added';
  text: string;
};

const MAX_DIFF_CELLS = 1_000_000;

export function diffNoteLines(original: string, copy: string): NoteDiffLine[] {
  const a = original.split(/\r\n|\n|\r/);
  const b = copy.split(/\r\n|\n|\r/);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    start += 1;
  }
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA -= 1;
    endB -= 1;
  }

  const out: NoteDiffLine[] = a
    .slice(0, start)
    .map(text => ({ type: 'same', text }));
  const n = endA - start;
  const m = endB - start;

  if ((n + 1) * (m + 1) > MAX_DIFF_CELLS) {
    for (let i = start; i < endA; i += 1) {
      out.push({ type: 'removed', text: a[i] });
    }
    for (let j = start; j < endB; j += 1) {
      out.push({ type: 'added', text: b[j] });
    }
  } else {
    const width = m + 1;
    const table = new Uint32Array((n + 1) * width);
    for (let i = n - 1; i >= 0; i -= 1) {
      for (let j = m - 1; j >= 0; j -= 1) {
        table[i * width + j] =
          a[start + i] === b[start + j]
            ? table[(i + 1) * width + j + 1] + 1
            : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (a[start + i] === b[start + j]) {
        out.push({ type: 'same', text: a[start + i] });
        i += 1;
        j += 1;
      } else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) {
        out.push({ type: 'removed', text: a[start + i] });
        i += 1;
      } else {
        out.push({ type: 'added', text: b[start + j] });
        j += 1;
      }
    }
    while (i < n) {
      out.push({ type: 'removed', text: a[start + i] });
      i += 1;
    }
    while (j < m) {
      out.push({ type: 'added', text: b[start + j] });
      j += 1;
    }
  }

  for (let i = endA; i < a.length; i += 1) {
    out.push({ type: 'same', text: a[i] });
  }
  return out;
}
