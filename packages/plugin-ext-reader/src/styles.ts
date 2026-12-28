const CSS_ATTR = 'data-ext-reader-css';

function cssBag(): Record<string, string> {
  return (
    (
      globalThis as typeof globalThis & {
        __pixuliExtReaderCssBag?: Record<string, string>;
      }
    ).__pixuliExtReaderCssBag ?? Object.create(null)
  );
}

/** 工作区切换后再 load 时模块不再求值，必须由此重新挂上样式 */
export function ensureStyle(): void {
  if (typeof document === 'undefined') return;
  for (const [name, css] of Object.entries(cssBag())) {
    if (document.querySelector(`style[${CSS_ATTR}="${name}"]`)) continue;
    const style = document.createElement('style');
    style.setAttribute(CSS_ATTR, name);
    style.textContent = css;
    document.head.appendChild(style);
  }
}

export function removeStyle(): void {
  if (typeof document === 'undefined') return;
  document
    .querySelectorAll(`style[${CSS_ATTR}]`)
    .forEach(node => node.remove());
}
