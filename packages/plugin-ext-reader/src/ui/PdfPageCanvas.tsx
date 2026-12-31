import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { loadPdfjs } from '../pdfEngine';
import { highlightTextLayer } from '../textHighlight';

export function PdfPageCanvas({
  page,
  scale,
  query,
  currentOccurrence,
}: {
  page: PDFPageProxy;
  scale: number;
  query: string;
  currentOccurrence: number | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const [textReady, setTextReady] = useState(0);
  const viewport = page.getViewport({ scale });
  const cssWidth = Math.ceil(viewport.width);
  const cssHeight = Math.ceil(viewport.height);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || scale <= 0) return;

    let renderTask: { cancel: () => void; promise: Promise<unknown> } | null =
      null;
    const pageViewport = page.getViewport({ scale });
    let context: CanvasRenderingContext2D | null = null;
    try {
      context = canvas.getContext('2d');
    } catch {
      return;
    }
    if (!context) return;

    const outputScale = window.devicePixelRatio || 1;
    canvas.width = Math.ceil(pageViewport.width * outputScale);
    canvas.height = Math.ceil(pageViewport.height * outputScale);
    canvas.style.width = `${Math.ceil(pageViewport.width)}px`;
    canvas.style.height = `${Math.ceil(pageViewport.height)}px`;

    renderTask = page.render({
      canvasContext: context,
      viewport: pageViewport,
      transform:
        outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined,
    });

    void renderTask.promise.catch(() => {
      /* cancelled or transient */
    });

    return () => {
      try {
        renderTask?.cancel();
      } catch {
        /* ignore */
      }
    };
  }, [page, scale]);

  useEffect(() => {
    const container = textRef.current;
    if (!container || scale <= 0) return;
    let cancelled = false;
    let layer: { cancel: () => void; render: () => Promise<unknown> } | null =
      null;
    container.replaceChildren();
    setTextReady(0);

    void (async () => {
      const pdfjs = await loadPdfjs();
      if (cancelled || !textRef.current) return;
      const pageViewport = page.getViewport({ scale });
      pdfjs.setLayerDimensions(textRef.current, pageViewport);
      const textContent = await page.getTextContent();
      if (cancelled || !textRef.current) return;
      layer = new pdfjs.TextLayer({
        textContentSource: textContent,
        container: textRef.current,
        viewport: pageViewport,
      });
      await layer.render();
      if (!cancelled) setTextReady(value => value + 1);
    })().catch(() => {
      /* cancelled or missing text */
    });

    return () => {
      cancelled = true;
      try {
        layer?.cancel();
      } catch {
        /* ignore */
      }
    };
  }, [page, scale]);

  useEffect(() => {
    const container = textRef.current;
    if (!container || textReady === 0) return;
    highlightTextLayer(container, query, currentOccurrence);
  }, [currentOccurrence, query, textReady]);

  const wrapStyle = {
    width: cssWidth,
    height: cssHeight,
    '--scale-factor': String(scale),
  } as CSSProperties;

  return (
    <div className="reader-page-inner" style={wrapStyle}>
      <canvas ref={canvasRef} className="reader-page-canvas" />
      <div ref={textRef} className="textLayer" />
    </div>
  );
}

export function PdfLazyPage({
  doc,
  pageNumber,
  scale,
  active,
  query,
  currentOccurrence,
  placeholderWidth,
  placeholderHeight,
  onMetrics,
}: {
  doc: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  active: boolean;
  query: string;
  currentOccurrence: number | null;
  placeholderWidth: number;
  placeholderHeight: number;
  onMetrics?: (pageNumber: number, width: number, height: number) => void;
}) {
  const [page, setPage] = useState<PDFPageProxy | null>(null);

  useEffect(() => {
    if (!active) {
      setPage(null);
      return;
    }
    let cancelled = false;
    void doc.getPage(pageNumber).then(next => {
      if (cancelled) return;
      const viewport = next.getViewport({ scale: 1 });
      onMetrics?.(pageNumber, viewport.width, viewport.height);
      setPage(next);
    });
    return () => {
      cancelled = true;
    };
  }, [active, doc, onMetrics, pageNumber]);

  if (!page) {
    return (
      <div
        className="reader-page-placeholder"
        style={{ width: placeholderWidth, height: placeholderHeight }}
      />
    );
  }
  return (
    <PdfPageCanvas
      page={page}
      scale={scale}
      query={query}
      currentOccurrence={currentOccurrence}
    />
  );
}
