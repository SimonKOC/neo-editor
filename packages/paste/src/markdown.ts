const MAX_LENGTH = 500_000;

/** 이것 하나만 있어도 Markdown이다. 다른 글에는 거의 나오지 않는다. */
const SURE = [
  /(?<![\w*/)\]])\*\*(?![\s*/])[^*\n]*[^\s*/,]\*\*(?![\w*/])/, // 굵게. 코드의 2**3과 f(**a, **b), 주소의 /**/는 아니다
  /\[[^[\]]{1,500}\]\(https?:\/\/[^\s)]{1,2000}\)/, // 링크와 그림
];
const TITLE = /^ {0,3}#{2,6} +\S/;
const TASK = /^\s*[-*+] \[[ xX]\] \S/;
const FENCE = /^ {0,3}(```|~~~)/;
const ITEM = /^\s*([-*+]|\d{1,9}[.)]) +\S/;
/** 표의 제목 아래 줄. |---|:-:| */
const isRule = (line: string) => line.includes('|') && line.includes('-') && /^[\s|:-]+$/.test(line) && line.trim().replace(/^\||\|$/g, '').split('|').every((cell) => /^:?-+:?$/.test(cell.trim()));

/** 다른 글에도 흔하므로 두 가지가 함께 있어야 한다. */
const MAYBE: ((lines: string[]) => boolean)[] = [
  (lines) => lines.some((line, i) => /^# +\S/.test(line) && lines[i + 1]?.trim() === ''), // 설정 파일의 # 설명은 바로 다음 줄이 이어진다
  (lines) => lines.some((line, i) => ITEM.test(line) && ITEM.test(lines[i + 1]?.trim() ? lines[i + 1] : lines[i + 2] ?? '')),
  (lines) => lines.some((line) => /(?<!`)`[^`]+`(?!`)/.test(line)),
  (lines) => lines.some((line) => /^ {0,3}(---+|\*\*\*+)\s*$/.test(line)),
];

/** 붙여넣은 글자가 Markdown인지. 잘못 바꾸는 것보다 놓치는 편이 나으므로 분명할 때만 true */
export function isMarkdown(text: string): boolean {
  if (text.length > MAX_LENGTH) return false;
  // 긴 글에서도 느려지지 않도록 줄마다 따로 확인한다.
  const lines = text.split(/\r\n?|\n/);
  return (
    lines.some((line, i) => TITLE.test(line) || TASK.test(line) || SURE.some((pattern) => pattern.test(line)) || (i > 0 && lines[i - 1].includes('|') && isRule(line))) ||
    lines.filter((line) => FENCE.test(line)).length > 1 ||
    MAYBE.filter((check) => check(lines)).length > 1
  );
}
