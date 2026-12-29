const MESSAGES = {
  'ocr-no-files': '글자를 읽는 데 필요한 파일을 불러오지 못했습니다. files에 적은 폴더를 확인하세요.',
  'ocr-unreadable': '열 수 없는 파일입니다.',
  'ocr-password': '암호가 걸린 PDF는 읽을 수 없습니다.',
};
/** code는 화면에서 언어에 맞는 문구로 바꿀 때 쓴다. */
export class OcrError extends Error {
  readonly code: keyof typeof MESSAGES;
  constructor(code: keyof typeof MESSAGES) {
    super(MESSAGES[code]);
    this.name = 'OcrError';
    this.code = code;
  }
}

/** 파일이 없으면 일꾼이 아무 말 없이 멈추므로 먼저 확인한다. HEAD를 받지 않는 서버도 있어 GET으로 묻고 내용은 받지 않는다. */
export async function checkFile(url: string): Promise<string> {
  const response = await fetch(url).catch(() => null);
  await response?.body?.cancel().catch(() => {});
  const type = response?.headers.get('content-type') ?? '';
  // 없는 주소에 첫 페이지를 돌려주는 사이트도 있다.
  if (!response?.ok || /text\/html/.test(type)) throw new OcrError('ocr-no-files');
  return type;
}
export async function checkScript(url: string): Promise<void> {
  if (!/javascript/.test(await checkFile(url))) throw new OcrError('ocr-no-files');
}

const countLetters = (text: string) => text.replace(/\s/g, '').length;
/** 스캔한 쪽에 찍힌 문서번호 같은 짧은 글인지. 이때는 그림에서도 읽어 본다. */
export const isShort = (text: string) => countLetters(text) < 200;
/** 그림에서 뚜렷하게 더 많이 읽었으면 그것을 쓴다. */
export const pickText = (text: string, read: string) => (!isUsable(text) || countLetters(read) > countLetters(text) * 1.5 ? read || text : text);

/** 줄 끝의 공백과 거듭된 빈 줄을 정리한다. */
export const cleanText = (text: string) =>
  text
    .replace(/\r\n?|\f/g, '\n')
    .replace(/[^\S\n]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

/**
 * PDF에 들어 있는 글을 그대로 써도 되는지. 글이 거의 없으면 스캔한 쪽이고,
 * 글자 정보가 깨진 PDF는 뜻 없는 문자가 나오므로 이때는 그림으로 보고 읽는다.
 */
export function isUsable(text: string): boolean {
  const letters = text.replace(/\s/g, '');
  const broken = letters.match(/[\p{Co}\p{Cn}\p{Cc}\uFFFD]/gu)?.length ?? 0;
  return letters.length >= 20 && broken / letters.length < 0.1;
}
