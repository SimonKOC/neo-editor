import type { Read } from './index';
import { cleanText, isUsable, OcrError } from './text';

/** 글이 들어 있는 쪽은 그 글을 꺼내고, 스캔한 쪽은 그림으로 그려 글자를 읽는다. */
export async function readPdf(file: File, base: string, read: Read, onProgress: (ratio: number) => void, signal: AbortSignal): Promise<string> {
  const response = await fetch(`${base}pdf.worker.min.mjs`, { method: 'HEAD' }).catch(() => null);
  if (!response?.ok || !/javascript/.test(response.headers.get('content-type') ?? '')) throw new OcrError('ocr-no-files');
  const { getDocument, PDFWorker } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  // 페이지가 따로 쓰는 PDF.js의 설정을 건드리지 않도록 일꾼을 직접 만든다.
  const port = new Worker(`${base}pdf.worker.min.mjs`, { type: 'module' });
  const worker = PDFWorker.create({ port });
  const task = getDocument({ data: await file.arrayBuffer(), worker, cMapUrl: `${base}cmaps/`, standardFontDataUrl: `${base}standard_fonts/`, wasmUrl: `${base}wasm/` });
  try {
    const pdf = await task.promise.catch((error: Error) => {
      throw new OcrError(error.name === 'PasswordException' ? 'ocr-password' : 'ocr-unreadable');
    });
    const pages: string[] = [];
    for (let i = 0; i < pdf.numPages && !signal.aborted; i++) {
      const page = await pdf.getPage(i + 1);
      const { items } = await page.getTextContent();
      const text = cleanText(items.map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : '')).join(''));
      if (isUsable(text)) pages.push(text);
      else {
        const { width, height } = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(300 / 72, 3500 / Math.max(width, height)) });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        await page.render({ canvas, viewport }).promise;
        const found = signal.aborted ? '' : cleanText(await read(canvas, (ratio) => onProgress((i + ratio) / pdf.numPages)));
        pages.push(found || text);
      }
      page.cleanup();
      onProgress((i + 1) / pdf.numPages);
    }
    return pages.filter(Boolean).join('\n\n');
  } finally {
    await task.destroy().catch(() => {});
    worker.destroy();
    port.terminate();
  }
}
