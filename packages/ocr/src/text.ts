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
