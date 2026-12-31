import type { PDFDocumentProxy } from 'pdfjs-dist';
import pdfWorkerSource from './pdfWorkerSource';

type PdfjsModule = typeof import('pdfjs-dist');

let pdfjsPromise: Promise<PdfjsModule> | null = null;
let workerObjectUrl: string | null = null;

function configureWorker(pdfjs: PdfjsModule): void {
  if (pdfjs.GlobalWorkerOptions.workerSrc) return;
  if (pdfWorkerSource) {
    const blob = new Blob([pdfWorkerSource], { type: 'text/javascript' });
    workerObjectUrl = URL.createObjectURL(blob);
    pdfjs.GlobalWorkerOptions.workerSrc = workerObjectUrl;
    return;
  }
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).toString();
}

/** 懒加载 pdfjs，并确保 worker 只配置一次 */
export function loadPdfjs(): Promise<PdfjsModule> {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then(pdfjs => {
      configureWorker(pdfjs);
      return pdfjs;
    });
  }
  return pdfjsPromise;
}

export type PdfReadFile = (path: string) => Promise<Uint8Array>;

export type OpenPdfOptions = {
  onProgress?: (loaded: number, total: number) => void;
};

export async function openPdfFromVault(
  path: string,
  readFile: PdfReadFile,
  options: OpenPdfOptions = {},
): Promise<PDFDocumentProxy> {
  const pdfjs = await loadPdfjs();
  const bytes = await readFile(path);
  const data = new Uint8Array(bytes).buffer;
  const task = pdfjs.getDocument({
    data,
    isEvalSupported: false,
  });
  if (options.onProgress) {
    task.onProgress = ({
      loaded,
      total,
    }: {
      loaded: number;
      total: number;
    }) => {
      options.onProgress?.(loaded, total);
    };
  }
  return task.promise;
}

/** @internal 测试用：重置懒加载缓存 */
export function __resetPdfjsForTests(): void {
  pdfjsPromise = null;
  if (workerObjectUrl) {
    URL.revokeObjectURL(workerObjectUrl);
    workerObjectUrl = null;
  }
}
