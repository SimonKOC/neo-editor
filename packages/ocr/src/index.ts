import { eraseLines } from './lines';
import { readPdf } from './pdf';
import type { PSM } from 'tesseract.js';
import { checkFile, checkScript, cleanText, OcrError } from './text';

export { OcrError } from './text';

export interface OcrOptions {
  /** `neo-editor-ocr` 명령으로 복사한 폴더의 주소. 예: '/ocr' */
  files: string;
  /** 읽을 언어. 기본은 한국어와 영어. 다른 언어는 그 언어의 `언어.traineddata.gz`를 폴더에 더 넣는다. */
  languages?: string[];
}
export interface OcrContext {
  /** 0부터 1까지 */
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}
export type Read = (image: ImageBitmap | HTMLCanvasElement, onProgress: (ratio: number) => void) => Promise<string>;

/** 이미지나 PDF에서 글자를 읽는 함수를 만든다. 모든 일을 브라우저 안에서 하며 파일을 밖으로 보내지 않는다. */
export function createOcr({ files, languages = ['kor', 'eng'] }: OcrOptions) {
  return async (file: File, { onProgress = () => {}, signal }: OcrContext = {}): Promise<{ text: string }> => {
    signal?.throwIfAborted();
    const base = new URL(`${files.replace(/\/$/, '')}/`, document.baseURI).href;
    const engine = createEngine(base, languages);
    const stop = new AbortController();
    const aborted = new Promise<never>((_resolve, reject) => {
      signal?.addEventListener('abort', () => reject(signal.reason), { signal: stop.signal });
    });
    const read = async () => {
      const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      if (isPdf) return readPdf(file, base, engine.read, onProgress, stop.signal);
      const image = await createImageBitmap(file).catch(() => {
        throw new OcrError('ocr-unreadable');
      });
      return cleanText(await engine.read(image, onProgress));
    };
    try {
      return { text: await Promise.race([read(), aborted]) };
    } finally {
      stop.abort();
      engine.close();
    }
  };
}

const PSM_AUTO = '3' as PSM;
const PSM_BLOCK = '6' as PSM;

/** 글자를 읽는 일꾼. 처음 읽을 때 만들고 여러 쪽에 이어서 쓴다. */
function createEngine(base: string, languages: string[]) {
  let report: (ratio: number) => void = () => {};
  let isClosed = false;
  let end: (error: Error) => void = () => {};
  /** 일꾼을 없애면 읽던 일이 끝나지 않고 남으므로, 닫을 때 함께 끝낸다. */
  const ended = new Promise<never>((_resolve, reject) => (end = reject));
  ended.catch(() => {});
  const start = async () => {
    await Promise.all([checkScript(`${base}worker.min.js`), ...languages.map((language) => checkFile(`${base}${language}.traineddata.gz`))]);
    const { createWorker, OEM } = await import('tesseract.js');
    const worker = await createWorker(languages, OEM.LSTM_ONLY, {
      workerPath: `${base}worker.min.js`,
      corePath: base,
      langPath: base,
      workerBlobURL: false,
      logger: ({ status, progress }) => status === 'recognizing text' && report(progress),
      errorHandler: () => end(new OcrError('ocr-no-files')), // 언어 데이터를 읽지 못하면 약속(promise)은 끝나지 않고 여기로만 온다
    }).catch(() => {
      throw new OcrError('ocr-no-files');
    });
    if (isClosed) await worker.terminate();
    return worker;
  };
  let worker: ReturnType<typeof start> | undefined;
  const read: Read = async (image, onProgress) => {
    const { recognize, setParameters } = await Promise.race([(worker ??= start()), ended]);
    const canvas = prepare(image);
    // 배치를 자동으로 나누면 단이 나뉜 글을 순서대로 읽지만 글을 통째로 놓칠 때가 있고, 한 덩어리로 보면 그 반대다.
    // 둘 다 읽어, 한 덩어리로 봤을 때 뚜렷하게 더 잘 읽었으면 그것을 쓴다. 확실하지 않은 글자는 잡음으로 보고 점수를 깎는다.
    const attempts: { text: string; score: number }[] = [];
    for (const [i, mode] of [PSM_AUTO, PSM_BLOCK].entries()) {
      report = (ratio) => onProgress((i + ratio) / 2);
      await setParameters({ tessedit_pageseg_mode: mode });
      const { text, blocks } = (await Promise.race([recognize(canvas, {}, { text: true, blocks: true }), ended])).data;
      const words = (blocks ?? []).flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines.flatMap((line) => line.words)));
      attempts.push({ text, score: words.reduce((sum, word) => sum + (word.text.length * (word.confidence - 60)) / 40, 0) });
    }
    const [auto, block] = attempts;
    return block.score > auto.score + Math.abs(auto.score) * 0.05 ? block.text : auto.text;
  };
  const close = () => {
    isClosed = true;
    end(new DOMException('closed', 'AbortError'));
    worker?.then((made) => made.terminate(), () => {});
  };
  return { read, close };
}

/** 글자가 작으면 잘 읽지 못하므로 키우고, 너무 크면 느리므로 줄인다. 투명한 바탕은 흰색으로 채우고 표의 선은 지운다. */
function prepare(image: ImageBitmap | HTMLCanvasElement): HTMLCanvasElement {
  const long = Math.max(image.width, image.height);
  // 세로로 긴 화면 캡처는 긴 변에 맞춰 줄이면 글자를 읽을 수 없으므로 넓이로 정한다.
  const scale = long < 2000 ? Math.min(3, 2000 / long) : Math.min(1, Math.sqrt(16_000_000 / (image.width * image.height)), 16_000 / long);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  eraseLines(pixels.data, canvas.width, canvas.height);
  context.putImageData(pixels, 0, 0);
  return canvas;
}
