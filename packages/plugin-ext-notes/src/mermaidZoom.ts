/** Mermaid 图示缩放：行内缩放条 + 全屏查看（双指缩放 / 拖动平移）。纯 DOM，不依赖 React。 */

export const MERMAID_ZOOM = { min: 0.5, max: 4, step: 0.25 } as const;
const VIEWER_MAX_ZOOM = 8;
const VIEWER_CLASS = 'ext-notes-mermaid-viewer';

export function clampZoom(
  value: number,
  min: number = MERMAID_ZOOM.min,
  max: number = MERMAID_ZOOM.max,
): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(max, Math.max(min, value));
}

/** 取 SVG 原始尺寸（优先 viewBox） */
export function svgNaturalSize(
  svg: SVGSVGElement,
): { width: number; height: number } | null {
  const box = svg
    .getAttribute('viewBox')
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  if (box && box.length === 4 && box[2] > 0 && box[3] > 0) {
    return { width: box[2], height: box[3] };
  }
  const width = parseFloat(svg.getAttribute('width') ?? '');
  const height = parseFloat(svg.getAttribute('height') ?? '');
  if (width > 0 && height > 0) return { width, height };
  return null;
}

type Labels = {
  zoomIn: string;
  zoomOut: string;
  fit: string;
  fullscreen: string;
  close: string;
};

function labels(): Labels {
  const lang =
    (typeof document !== 'undefined' && document.documentElement.lang) ||
    (typeof navigator !== 'undefined' ? navigator.language : '') ||
    '';
  return lang.toLowerCase().startsWith('zh')
    ? {
        zoomIn: '放大',
        zoomOut: '缩小',
        fit: '适应宽度',
        fullscreen: '全屏查看',
        close: '关闭',
      }
    : {
        zoomIn: 'Zoom in',
        zoomOut: 'Zoom out',
        fit: 'Fit width',
        fullscreen: 'Full screen',
        close: 'Close',
      };
}

/** 阻止控件事件冒泡到编辑器（避免点击切回源码 / 抢焦点） */
function isolate(element: HTMLElement): void {
  for (const type of ['mousedown', 'pointerdown', 'click', 'touchstart']) {
    element.addEventListener(type, event => event.stopPropagation());
  }
}

function makeButton(
  className: string,
  label: string,
  text: string,
  onClick: () => void,
): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  button.setAttribute('aria-label', label);
  button.title = label;
  button.addEventListener('click', event => {
    event.preventDefault();
    onClick();
  });
  return button;
}

const ACTION_ATTR = 'data-ext-notes-mmd';
type InlineAction = 'zoom-in' | 'zoom-out' | 'fit' | 'fullscreen';

function markupButton(
  action: InlineAction,
  label: string,
  text: string,
  extraClass = '',
): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = ['ext-notes-mermaid-btn', extraClass]
    .filter(Boolean)
    .join(' ');
  button.setAttribute(ACTION_ATTR, action);
  button.setAttribute('aria-label', label);
  button.title = label;
  button.textContent = text;
  return button;
}

/**
 * 给已渲染的 mermaid 容器加缩放条（只生成标记，不绑监听）。
 * Crepe 预览会把元素序列化 + DOMPurify 后经 innerHTML 重建，直接绑的监听全部丢失；
 * 交互由 `installMermaidZoomHandlers` 在 document 上委托处理。
 * 结构：wrap > tools + canvas(svg)；缩放 1 = 适应宽度。
 */
export function attachMermaidZoom(wrap: HTMLElement): void {
  const svg = wrap.querySelector('svg');
  if (!svg) return;
  const text = labels();

  const canvas = document.createElement('div');
  canvas.className = 'ext-notes-mermaid-canvas';
  canvas.appendChild(svg);

  const tools = document.createElement('div');
  tools.className = 'ext-notes-mermaid-tools';
  tools.append(
    markupButton('zoom-out', text.zoomOut, '−'),
    markupButton('fit', text.fit, '100%', 'ext-notes-mermaid-percent'),
    markupButton('zoom-in', text.zoomIn, '+'),
    markupButton('fullscreen', text.fullscreen, '⤢'),
  );
  wrap.replaceChildren(tools, canvas);
  applyInlineZoom(wrap, 1);
}

/** 按 wrap 上记录的缩放重设 SVG 尺寸与按钮状态 */
export function applyInlineZoom(wrap: HTMLElement, next: number): void {
  const svg = wrap.querySelector<SVGSVGElement>(
    '.ext-notes-mermaid-canvas svg',
  );
  if (!svg) return;
  const zoom = clampZoom(next);
  wrap.dataset.zoom = String(zoom);
  const button = (action: InlineAction) =>
    wrap.querySelector<HTMLButtonElement>(`[${ACTION_ATTR}="${action}"]`);
  const percent = button('fit');
  if (percent) percent.textContent = `${Math.round(zoom * 100)}%`;
  const zoomOut = button('zoom-out');
  if (zoomOut) zoomOut.disabled = zoom <= MERMAID_ZOOM.min;
  const zoomIn = button('zoom-in');
  if (zoomIn) zoomIn.disabled = zoom >= MERMAID_ZOOM.max;

  const natural = svgNaturalSize(svg);
  if (zoom === 1 || !natural) {
    svg.style.width = '';
    svg.style.maxWidth = '100%';
    wrap.dataset.zoomed = 'false';
    return;
  }
  const canvas = svg.parentElement;
  const available = canvas?.clientWidth || natural.width;
  const base = Math.min(natural.width, available);
  svg.style.maxWidth = 'none';
  svg.style.width = `${Math.round(base * zoom)}px`;
  wrap.dataset.zoomed = 'true';
}

function actionTarget(event: Event): HTMLElement | null {
  const target = event.target;
  if (!(target instanceof Element)) return null;
  return target.closest<HTMLElement>(`.ext-notes-mermaid [${ACTION_ATTR}]`);
}

/**
 * 在 document 捕获阶段委托处理缩放条，返回卸载函数。
 * 捕获阶段先于 ProseMirror / 代码块组件，按下时截断冒泡，避免点击切回源码或抢焦点。
 */
export function installMermaidZoomHandlers(
  root: Document = document,
): () => void {
  const swallow = (event: Event) => {
    if (actionTarget(event)) event.stopPropagation();
  };
  const onClick = (event: Event) => {
    const button = actionTarget(event);
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    if ((button as HTMLButtonElement).disabled) return;
    const wrap = button.closest<HTMLElement>('.ext-notes-mermaid');
    if (!wrap) return;
    const zoom = Number(wrap.dataset.zoom) || 1;
    switch (button.getAttribute(ACTION_ATTR) as InlineAction) {
      case 'zoom-in':
        applyInlineZoom(wrap, zoom + MERMAID_ZOOM.step);
        break;
      case 'zoom-out':
        applyInlineZoom(wrap, zoom - MERMAID_ZOOM.step);
        break;
      case 'fit':
        applyInlineZoom(wrap, 1);
        break;
      case 'fullscreen': {
        const svg = wrap.querySelector<SVGSVGElement>(
          '.ext-notes-mermaid-canvas svg',
        );
        if (svg) openMermaidViewer(svg);
        break;
      }
    }
  };
  const pressTypes = ['pointerdown', 'mousedown', 'touchstart'] as const;
  for (const type of pressTypes) {
    root.addEventListener(type, swallow, true);
  }
  root.addEventListener('click', onClick, true);
  return () => {
    for (const type of pressTypes) {
      root.removeEventListener(type, swallow, true);
    }
    root.removeEventListener('click', onClick, true);
  };
}

/**
 * 复制 SVG 给全屏查看器。
 * Mermaid 的样式写在 SVG 内 `<style>`，选择器以 `#<svg id>` 限定，箭头 marker 也按 id 引用；
 * 去掉 id 会让节点 / 文字回落成默认黑色，故整体换成新 id（样式、marker、引用一起改）。
 */
export function cloneSvgWithFreshId(source: SVGSVGElement): SVGSVGElement {
  const oldId = source.getAttribute('id');
  if (!oldId) return source.cloneNode(true) as SVGSVGElement;
  const newId = `${oldId}-viewer`;
  const holder = document.createElement('div');
  holder.innerHTML = source.outerHTML.split(oldId).join(newId);
  const svg = holder.querySelector('svg');
  return (svg ?? source.cloneNode(true)) as SVGSVGElement;
}

/** 全屏查看：双指缩放、拖动平移、滚轮（Ctrl/⌘）缩放、双击复位、Esc 关闭 */
export function openMermaidViewer(source: SVGSVGElement): () => void {
  closeMermaidViewer();
  const text = labels();
  const natural = svgNaturalSize(source) ?? {
    width: source.getBoundingClientRect().width || 800,
    height: source.getBoundingClientRect().height || 600,
  };

  const overlay = document.createElement('div');
  overlay.className = VIEWER_CLASS;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  isolate(overlay);

  const bar = document.createElement('div');
  bar.className = 'ext-notes-mermaid-viewer-bar';

  const stage = document.createElement('div');
  stage.className = 'ext-notes-mermaid-viewer-stage';

  const svg = cloneSvgWithFreshId(source);
  svg.style.maxWidth = 'none';
  svg.style.width = `${natural.width}px`;
  svg.style.height = `${natural.height}px`;
  svg.style.transformOrigin = '0 0';
  stage.appendChild(svg);

  let scale = 1;
  let x = 0;
  let y = 0;
  let fitScale = 1;

  const percent = document.createElement('span');
  percent.className = 'ext-notes-mermaid-percent';

  function render() {
    svg.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    percent.textContent = `${Math.round((scale / fitScale) * 100)}%`;
  }

  function fit() {
    const width = stage.clientWidth || window.innerWidth;
    const height = stage.clientHeight || window.innerHeight;
    fitScale = Math.min(width / natural.width, height / natural.height) || 1;
    scale = fitScale;
    x = (width - natural.width * scale) / 2;
    y = (height - natural.height * scale) / 2;
    render();
  }

  /** 以舞台内 (cx, cy) 为中心缩放 */
  function zoomAt(next: number, cx: number, cy: number) {
    const clamped = clampZoom(
      next,
      fitScale * MERMAID_ZOOM.min,
      fitScale * VIEWER_MAX_ZOOM,
    );
    const ratio = clamped / scale;
    x = cx - (cx - x) * ratio;
    y = cy - (cy - y) * ratio;
    scale = clamped;
    render();
  }

  function zoomCenter(factor: number) {
    zoomAt(scale * factor, stage.clientWidth / 2, stage.clientHeight / 2);
  }

  const pointers = new Map<number, { x: number; y: number }>();
  let pinchDistance = 0;
  let lastTap = 0;

  function localPoint(event: PointerEvent | WheelEvent) {
    const rect = stage.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  stage.addEventListener('pointerdown', event => {
    stage.setPointerCapture?.(event.pointerId);
    pointers.set(event.pointerId, localPoint(event));
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchDistance = Math.hypot(a.x - b.x, a.y - b.y);
    }
    if (pointers.size === 1 && event.pointerType !== 'mouse') {
      const now = Date.now();
      if (now - lastTap < 300) fit();
      lastTap = now;
    }
  });

  stage.addEventListener('pointermove', event => {
    const prev = pointers.get(event.pointerId);
    if (!prev) return;
    const point = localPoint(event);
    pointers.set(event.pointerId, point);
    if (pointers.size === 1) {
      x += point.x - prev.x;
      y += point.y - prev.y;
      render();
      return;
    }
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDistance > 0) {
        zoomAt(
          scale * (distance / pinchDistance),
          (a.x + b.x) / 2,
          (a.y + b.y) / 2,
        );
      }
      pinchDistance = distance;
    }
  });

  const release = (event: PointerEvent) => {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinchDistance = 0;
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);

  stage.addEventListener(
    'wheel',
    event => {
      event.preventDefault();
      const point = localPoint(event);
      if (event.ctrlKey || event.metaKey) {
        zoomAt(scale * Math.exp(-event.deltaY / 300), point.x, point.y);
      } else {
        x -= event.deltaX;
        y -= event.deltaY;
        render();
      }
    },
    { passive: false },
  );
  stage.addEventListener('dblclick', () => fit());

  function close() {
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', fit);
    overlay.remove();
    if (activeClose === close) activeClose = null;
  }

  function onKey(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === '+' || event.key === '=') {
      zoomCenter(1.25);
    } else if (event.key === '-') {
      zoomCenter(0.8);
    } else if (event.key === '0') {
      fit();
    }
  }

  bar.append(
    makeButton('ext-notes-mermaid-btn', text.zoomOut, '−', () =>
      zoomCenter(0.8),
    ),
    percent,
    makeButton('ext-notes-mermaid-btn', text.zoomIn, '+', () =>
      zoomCenter(1.25),
    ),
    makeButton('ext-notes-mermaid-btn', text.fit, '⤢', () => fit()),
    makeButton(
      'ext-notes-mermaid-btn ext-notes-mermaid-close',
      text.close,
      '✕',
      close,
    ),
  );

  overlay.append(bar, stage);
  document.body.appendChild(overlay);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('resize', fit);
  requestAnimationFrame(fit);
  fit();
  activeClose = close;
  return close;
}

let activeClose: (() => void) | null = null;

/** 关闭当前查看器（插件卸载时也调用） */
export function closeMermaidViewer(): void {
  activeClose?.();
  activeClose = null;
}
