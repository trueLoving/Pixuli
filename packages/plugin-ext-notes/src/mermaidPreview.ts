/** Crepe CodeMirror `renderPreview`：渲染 ```mermaid 代码块。 */
import { attachMermaidZoom } from './mermaidZoom';

type MermaidApi = {
  initialize: (config: Record<string, unknown>) => void;
  render: (
    id: string,
    text: string,
  ) => Promise<{ svg: string; bindFunctions?: (element: Element) => void }>;
};

let mermaidPromise: Promise<MermaidApi> | null = null;
let lastTheme: 'dark' | 'default' | null = null;

function isDarkTheme(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.classList.contains('dark');
}

async function getMermaid(): Promise<MermaidApi> {
  if (!mermaidPromise) {
    mermaidPromise = import('mermaid').then(mod => {
      const api = (mod.default ?? mod) as MermaidApi;
      const theme = isDarkTheme() ? 'dark' : 'default';
      api.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme,
      });
      lastTheme = theme;
      return api;
    });
  }
  const api = await mermaidPromise;
  const theme = isDarkTheme() ? 'dark' : 'default';
  if (theme !== lastTheme) {
    api.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme,
    });
    lastTheme = theme;
  }
  return api;
}

function uniqueRenderId(): string {
  return `ext-notes-mmd-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 9)}`;
}

/**
 * Milkdown code-block preview hook。
 * - `mermaid`：异步 `applyPreview`
 * - 其它语言：返回 `null`（无预览）
 */
export function renderMermaidPreview(
  language: string,
  content: string,
  applyPreview: (value: null | string | HTMLElement) => void,
): void | null {
  if (language.toLowerCase() !== 'mermaid') {
    return null;
  }
  const source = content.trim();
  if (!source) {
    return null;
  }

  void (async () => {
    try {
      const mermaid = await getMermaid();
      const { svg, bindFunctions } = await mermaid.render(
        uniqueRenderId(),
        source,
      );
      const wrap = document.createElement('div');
      wrap.className = 'ext-notes-mermaid';
      wrap.innerHTML = svg;
      bindFunctions?.(wrap);
      attachMermaidZoom(wrap);
      applyPreview(wrap);
    } catch (err) {
      const pre = document.createElement('pre');
      pre.className = 'ext-notes-mermaid-error';
      pre.textContent =
        err instanceof Error ? err.message : String(err ?? 'Mermaid error');
      applyPreview(pre);
    }
  })();
}
