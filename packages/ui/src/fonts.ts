/** 글꼴 이름만 주거나, 목록에 보일 이름과 CSS font-family 값을 따로 준다. */
export type FontOption = string | { label: string; family: string };
export interface Font {
  label: string;
  family: string;
}

export const DEFAULT_FONTS: readonly Font[] = [
  { label: '맑은 고딕', family: "'Malgun Gothic', sans-serif" },
  { label: '굴림', family: 'Gulim, sans-serif' },
  { label: '굴림체', family: 'GulimChe, monospace' },
  { label: '돋움', family: 'Dotum, sans-serif' },
  { label: '돋움체', family: 'DotumChe, monospace' },
  { label: '바탕', family: 'Batang, serif' },
  { label: '바탕체', family: 'BatangChe, monospace' },
  { label: '궁서', family: 'Gungsuh, serif' },
  { label: 'Arial', family: 'Arial, sans-serif' },
  { label: 'Courier New', family: "'Courier New', monospace" },
  { label: 'Georgia', family: 'Georgia, serif' },
  { label: 'Tahoma', family: 'Tahoma, sans-serif' },
  { label: 'Times New Roman', family: "'Times New Roman', serif" },
  { label: 'Verdana', family: 'Verdana, sans-serif' },
];

/** 그 글꼴이 없는 PC에서도 한글이 읽기 좋게 나오도록 대체 글꼴을 붙인다. */
const withFallback = (name: string) => `'${name}', 'Malgun Gothic', sans-serif`;

export const toFont = (font: FontOption): Font => (typeof font === 'string' ? { label: font, family: withFallback(font) } : font);

/** font-family 값의 첫 번째 글꼴 이름 */
export const firstFamily = (family: string) => family.split(',')[0].replace(/["']/g, '').trim();

/** 저장된 글꼴은 따옴표나 대체 글꼴, 한글/영문 이름이 다를 수 있으므로 첫 번째 이름으로 찾는다. */
export function findFont(fonts: readonly Font[], family: string): Font | undefined {
  const name = firstFamily(family).toLowerCase();
  return fonts.find((font) => firstFamily(font.family).toLowerCase() === name || font.label.toLowerCase() === name);
}

type FontWindow = Window & { queryLocalFonts?: () => Promise<{ family: string }[]> };

/** 설치된 글꼴을 읽는 기능은 PC용 Chrome과 Edge의 HTTPS(또는 localhost) 페이지에만 있다. */
export const canReadLocalFonts = () => typeof (window as FontWindow).queryLocalFonts === 'function';

export async function isLocalFontsAllowed(): Promise<boolean> {
  try {
    return (await navigator.permissions.query({ name: 'local-fonts' as PermissionName })).state === 'granted';
  } catch {
    return false;
  }
}

let cache: Promise<Font[]> | null = null;

/** 허용한 적이 없으면 브라우저가 권한을 묻는다. 그때는 버튼을 누른 직후에 불러야 한다. */
export function readLocalFonts(): Promise<Font[]> {
  cache ??= (window as FontWindow).queryLocalFonts!().then((list) => {
    // 굵기마다 따로 오므로 이름으로 합친다. @로 시작하는 세로쓰기용과 CSS에 그대로 쓸 수 없는 이름은 뺀다.
    const names = [...new Set(list.map((font) => font.family))].filter((name) => /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _.&+()-]*$/u.test(name));
    if (!names.length) throw new Error('no local fonts');
    return names.sort((a, b) => a.localeCompare(b)).map(toFont);
  });
  cache.catch(() => (cache = null)); // 다시 시도할 수 있게 한다
  return cache;
}
