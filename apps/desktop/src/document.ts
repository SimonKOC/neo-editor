import contentCss from '../../../packages/ui/src/content.css?inline';

const GENERATOR = 'Neo Editor';
const escape = (text: string) => text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);

/** 저장할 파일의 내용. 브라우저에서 열어도 편집할 때와 같은 모양으로 보인다. */
export function toFile(title: string, html: string): string {
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="${GENERATOR}">
<title>${escape(title)}</title>
<style>
body { max-width: 900px; margin: 0 auto; padding: 24px; }
${contentCss.trim()}
</style>
</head>
<body>
<div class="oe-content">${html}</div>
</body>
</html>
`;
}

/** isOurs가 false면 다른 프로그램이 만든 파일이다. 덮어쓰면 머리말이나 스타일을 잃는다. */
export function fromFile(data: ArrayBuffer): { html: string; isOurs: boolean } {
  const page = new DOMParser().parseFromString(decode(data), 'text/html');
  const content = page.querySelector('body > .oe-content');
  const isOurs = page.querySelector<HTMLMetaElement>('meta[name="generator"]')?.content === GENERATOR && !!content && page.body.children.length === 1;
  return { html: (isOurs ? content! : page.body).innerHTML, isOurs };
}

/** 예전 프로그램이 만든 EUC-KR 파일도 읽는다. */
function decode(data: ArrayBuffer): string {
  const [a, b] = new Uint8Array(data, 0, Math.min(2, data.byteLength));
  if (a === 0xff && b === 0xfe) return new TextDecoder('utf-16le').decode(data);
  if (a === 0xfe && b === 0xff) return new TextDecoder('utf-16be').decode(data);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    return new TextDecoder('euc-kr').decode(data);
  }
}
