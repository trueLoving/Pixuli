/** F1 → 0，F12 → 11；其它键返回 null */
export function activityViewIndexFromFunctionKey(key: string): number | null {
  const match = /^F([1-9]|1[0-2])$/.exec(key);
  if (!match) return null;
  return Number(match[1]) - 1;
}

export function pickActivityItemAtIndex<T>(
  items: readonly T[],
  index: number,
): T | undefined {
  if (index < 0 || index >= items.length) return undefined;
  return items[index];
}
