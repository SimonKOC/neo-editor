export interface OcrContext {
  /** 진행 정도를 0부터 1까지로 알린다. */
  onProgress: (ratio: number) => void;
  /** 사용자가 취소하면 중단된다. */
  signal: AbortSignal;
}
/** 이미지나 PDF에서 읽은 글을 돌려준다. 실패하면 이유를 메시지로 담은 오류를 던진다. */
export type OcrReader = (file: File, context: OcrContext) => Promise<{ text: string }>;

/** 서버 주소를 주면 multipart/form-data의 file로 보내고 { text }를 받는다. 요청과 응답은 doc/06-manual.md의 "글자 읽기"에 있다. */
export function toOcrReader(target: string | OcrReader): OcrReader {
  if (typeof target === 'function') return target;
  return async (file, { signal }) => {
    const body = new FormData();
    body.append('file', file, file.name);
    const response = await fetch(target, { method: 'POST', body, signal });
    const result = await response.json().catch(() => null);
    if (!response.ok || typeof result?.text !== 'string') throw new Error(typeof result?.message === 'string' ? result.message : `HTTP ${response.status}`);
    return { text: result.text };
  };
}

/** 한 줄을 한 문단으로 만든다. 글자로만 넣으므로 태그가 섞여 있어도 실행되지 않는다. */
export function textToHTML(text: string): string {
  const box = document.createElement('div');
  for (const line of text.trim().split(/\r?\n/)) {
    const p = box.appendChild(document.createElement('p'));
    if (line.trim()) p.textContent = line;
    else p.append(document.createElement('br'));
  }
  return box.innerHTML;
}
