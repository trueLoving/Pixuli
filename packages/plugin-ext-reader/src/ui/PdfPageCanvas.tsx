import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { useEffect, useRef, useState } from 'react';

export function PdfPageCanvas({
  page,
  scale,
}: {
  page: PDFPageProxy;
  scale: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || scale <= 0) return;

    let renderTask: { cancel: () => void; promise: Promise<unknown> } | null =
      null;
    const viewport = page.getViewport({ scale });
    const context = canvas.getContext('2d');
    if (!context) return;

    const outputScale = window.devicePixelRatio || 1;
    canvas.width = Math.ceil(viewport.width * outputScale);
    canvas.height = Math.ceil(viewport.height * outputScale);
    canvas.style.width = `${Math.ceil(viewport.width)}px`;
    canvas.style.height = `${Math.ceil(viewport.height)}px`;

    renderTask = page.render({
      canvasContext: context,
      viewport,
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

  return <canvas ref={canvasRef} className="reader-page-canvas" />;
}

export function PdfLazyPage({
  doc,
  pageNumber,
  scale,
  active,
}: {
  doc: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  active: boolean;
}) {
  const [page, setPage] = useState<PDFPageProxy | null>(null);

  useEffect(() => {
    if (!active) {
      setPage(null);
      return;
    }
    let cancelled = false;
    void doc.getPage(pageNumber).then(next => {
      if (!cancelled) setPage(next);
    });
    return () => {
      cancelled = true;
    };
  }, [active, doc, pageNumber]);

  if (!page) return null;
  return <PdfPageCanvas page={page} scale={scale} />;
}
