/** 0~1로 나타낸 자를 영역 */
export interface CropArea {
  x: number;
  y: number;
  width: number;
  height: number;
}
export type ImageEdit = { rotate: 'left' | 'right' } | { crop: CropArea };

/** 브라우저가 한 번에 그릴 수 있는 크기에 여유를 둔다. */
const MAX_PIXELS = 40_000_000;

/** 이미지를 돌리거나 잘라 새 파일을 만든다. 읽을 수 없거나 다른 사이트가 막아 둔 이미지면 오류를 던진다. */
export async function editImage(src: string, edit: ImageEdit): Promise<{ file: File; width: number; height: number }> {
  const image = await load(src);
  const { naturalWidth, naturalHeight } = image;
  if (!naturalWidth || !naturalHeight) throw new Error('empty image');
  const { x, y, width, height } = 'crop' in edit ? edit.crop : { x: 0, y: 0, width: 1, height: 1 };
  const from = {
    x: Math.round(x * naturalWidth),
    y: Math.round(y * naturalHeight),
    width: Math.max(1, Math.round(width * naturalWidth)),
    height: Math.max(1, Math.round(height * naturalHeight)),
  };
  const scale = Math.min(1, Math.sqrt(MAX_PIXELS / (from.width * from.height)));
  const [w, h] = [Math.max(1, Math.round(from.width * scale)), Math.max(1, Math.round(from.height * scale))];
  const canvas = document.createElement('canvas');
  const turned = 'rotate' in edit;
  [canvas.width, canvas.height] = turned ? [h, w] : [w, h];
  const context = canvas.getContext('2d')!;
  if (turned) {
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate((edit.rotate === 'left' ? -1 : 1) * (Math.PI / 2));
    context.translate(-w / 2, -h / 2);
  }
  context.drawImage(image, from.x, from.y, from.width, from.height, 0, 0, w, h);
  // 사진을 PNG로 바꾸면 파일이 몇 배로 커진다. 투명할 수 있는 나머지는 PNG로 둔다.
  const type = /^data:image\/jpeg|\.jpe?g(?:[?#]|$)/i.test(src) ? 'image/jpeg' : 'image/png';
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.92));
  if (!blob) throw new Error('canvas failed');
  return { file: new File([blob], `image.${type === 'image/jpeg' ? 'jpg' : 'png'}`, { type }), width: canvas.width, height: canvas.height };
}

async function load(src: string): Promise<HTMLImageElement> {
  const { protocol, origin } = new URL(src, document.baseURI);
  if (!/^https?:$/.test(protocol) || origin === location.origin) return draw(src, false);
  // 다른 사이트의 이미지는 그 사이트가 허용해야 다시 저장할 수 있다.
  return draw(src, true).catch(async () => {
    // 화면에 그릴 때 허용 표시 없이 받아 둔 것을 브라우저가 다시 썼을 수 있으므로 새로 받아 본다.
    const url = URL.createObjectURL(await (await fetch(src, { cache: 'reload', credentials: 'omit' })).blob());
    return draw(url, false).finally(() => URL.revokeObjectURL(url));
  });
}

function draw(src: string, foreign: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    if (foreign) image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('cannot read image'));
    image.src = src;
  });
}
