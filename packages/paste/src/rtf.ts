/**
 * Word는 그림을 HTML에는 읽을 수 없는 file:// 주소로, RTF에는 원본으로 넣는다.
 * RTF에 나온 순서대로 PNG/JPEG를 꺼내고, 브라우저가 못 읽는 형식은 null로 자리를 남긴다.
 */
export function extractRtfImages(rtf: string): (string | null)[] {
  const images: (string | null)[] = [];
  let at = 0;
  while ((at = rtf.indexOf('{\\pict', at)) >= 0) {
    const start = at;
    at += 6;
    // 같은 그림의 구형 대체본(WMF)은 건너뛴다.
    if (/\{\\nonshppict\s*$/.test(rtf.slice(Math.max(0, start - 20), start))) continue;
    const end = groupEnd(rtf, start);
    const body = removeGroups(rtf.slice(start + 1, end));
    const type = /\\pngblip/.test(body) ? 'png' : /\\jpegblip/.test(body) ? 'jpeg' : null;
    const hex = body.replace(/\\[a-z]+-?\d* ?/gi, '').replace(/[^\da-f]/gi, '');
    images.push(type && hex ? `data:image/${type};base64,${hexToBase64(hex)}` : null);
    at = end;
  }
  return images;
}

function groupEnd(text: string, start: number): number {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return i;
  }
  return text.length;
}

function removeGroups(body: string): string {
  let out = '';
  for (let i = 0; i < body.length; i++) {
    if (body[i] === '{') {
      i = groupEnd(body, i);
      out += ' '; // 앞의 제어어와 뒤의 데이터가 붙지 않게 한다
    } else out += body[i];
  }
  return out;
}

function hexToBase64(hex: string): string {
  let binary = '';
  for (let i = 0; i + 1 < hex.length; i += 2) binary += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
  return btoa(binary);
}
