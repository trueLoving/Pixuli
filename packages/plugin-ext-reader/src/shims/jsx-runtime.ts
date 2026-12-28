const React = (globalThis as typeof globalThis & { PixuliReact?: any })
  .PixuliReact;

if (!React?.createElement) {
  throw new Error('PixuliReact.createElement is missing');
}

export const Fragment = React.Fragment;

export function jsx(
  type: unknown,
  props: Record<string, unknown> | null,
  key?: string,
) {
  const next = props ? { ...props } : {};
  if (key !== undefined) next.key = key;
  const { children, ...rest } = next;
  if (children === undefined) return React.createElement(type, rest);
  return Array.isArray(children)
    ? React.createElement(type, rest, ...children)
    : React.createElement(type, rest, children);
}

export function jsxs(
  type: unknown,
  props: Record<string, unknown> | null,
  key?: string,
) {
  return jsx(type, props, key);
}

export function jsxDEV(
  type: unknown,
  props: Record<string, unknown> | null,
  key?: string,
) {
  return jsx(type, props, key);
}
