import { mergeAttributes, Node } from '@tiptap/core';
import { safeUrl } from './safe-url';

export interface VideoSource {
  /** 재생기 주소나 동영상 파일의 주소 */
  src: string;
  /** 다른 사이트의 재생기를 iframe으로 보여주는지. 아니면 동영상 파일이다. */
  embed: boolean;
  vertical: boolean;
}

export const VIDEO_WIDTH = 560;

/** '90', '90s', '1m30s'를 초로 바꾼다. */
function seconds(value: string | null): number {
  const [, h, m, s] = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(value ?? '') ?? [];
  return Number(h ?? 0) * 3600 + Number(m ?? 0) * 60 + Number(s ?? 0);
}

/**
 * 아는 동영상 사이트의 주소면 재생기 주소로 바꾼다. 다른 사이트의 iframe은 무엇을 실행할지 알 수 없으므로 받지 않는다.
 * 주소를 다시 만들어 돌려주므로, 원래 주소에 붙은 다른 값은 남지 않는다.
 */
function readEmbed(input: string): VideoSource | null {
  let url: URL;
  try {
    url = new URL(input.startsWith('//') ? `https:${input}` : input);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol)) return null;
  const host = url.hostname.toLowerCase().replace(/^(www|m)\./, '');
  const path = url.pathname;
  if (['youtube.com', 'youtu.be', 'youtube-nocookie.com'].includes(host)) {
    const id = (host === 'youtu.be' ? path.slice(1) : path === '/watch' ? url.searchParams.get('v') : /^\/(?:embed|shorts|live|v)\/([^/]+)/.exec(path)?.[1])?.replace(/\/$/, '');
    if (!/^[\w-]{11}$/.test(id ?? '')) return null;
    const start = seconds(url.searchParams.get('start') ?? url.searchParams.get('t'));
    return { src: `https://www.youtube-nocookie.com/embed/${id}${start ? `?start=${start}` : ''}`, embed: true, vertical: path.startsWith('/shorts/') };
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const [, id, hash] = /^\/(?:video\/)?(\d+)(?:\/([\da-f]+))?\/?$/.exec(path) ?? [];
    const key = hash ?? /^[\da-f]+$/.exec(url.searchParams.get('h') ?? '')?.[0];
    return id ? { src: `https://player.vimeo.com/video/${id}${key ? `?h=${key}` : ''}`, embed: true, vertical: false } : null;
  }
  if (host === 'tv.naver.com') {
    const id = /^\/(?:v|embed)\/(\d+)\/?$/.exec(path)?.[1];
    return id ? { src: `https://tv.naver.com/embed/${id}`, embed: true, vertical: false } : null;
  }
  return null;
}

export const isVideoFrame = (src: string | null) => !!readEmbed(src ?? '');

/** 사용자가 적은 주소나 붙여넣은 공유 코드(<iframe>)를 읽는다. 쓸 수 없으면 null */
export function readVideo(input: string): VideoSource | null {
  const code = /<iframe[^>]*\ssrc\s*=\s*["']([^"']+)["']/i.exec(input)?.[1].replace(/&amp;/g, '&');
  let value = (code ?? input).trim();
  if (!code && /^[\w-]+(\.[\w-]+)+\//.test(value)) value = `https://${value}`; // youtu.be/...처럼 적은 주소
  const embed = readEmbed(value);
  if (embed || code) return embed;
  const file = /\s/.test(value) ? '' : safeUrl(value);
  return /\.(mp4|m4v|webm|ogv|mov)([?#]|$)/i.test(file) ? { src: file, embed: false, vertical: false } : null;
}

/** 저장된 글이나 공동 편집에서 온 값을 확인한다. */
function check(src: unknown): VideoSource | null {
  if (typeof src !== 'string') return null;
  const file = safeUrl(src);
  return readEmbed(src) ?? (file ? { src: file, embed: false, vertical: false } : null);
}

const size = (value: unknown, otherwise: number) => {
  const px = Math.round(Number(value));
  return px > 0 ? Math.min(4000, Math.max(24, px)) : otherwise;
};
const ALIGN: Record<string, string> = { center: '; margin-left: auto; margin-right: auto', right: '; margin-left: auto; margin-right: 0' };
const isAlign = (value: unknown): value is string => typeof value === 'string' && Object.hasOwn(ALIGN, value);

/** 유튜브 동영상의 대표 그림 */
const poster = (src: string) => {
  const id = /^https:\/\/www\.youtube-nocookie\.com\/embed\/([\w-]{11})/.exec(src)?.[1];
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
};
const siteOf = (src: string) => ({ 'www.youtube-nocookie.com': 'YouTube', 'player.vimeo.com': 'Vimeo', 'tv.naver.com': 'NAVER TV' })[/^https:\/\/([^/]+)/.exec(src)?.[1] ?? ''] ?? '';

const frameAttrs = (src: string) => ({
  src,
  title: `${siteOf(src)} 동영상`,
  allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture',
  allowfullscreen: 'true',
  // 유튜브는 어느 사이트에서 여는지 모르면 재생하지 않는다.
  referrerpolicy: 'strict-origin-when-cross-origin',
});

export const Video = Node.create({
  name: 'video',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    const px = (name: 'width' | 'height') => ({
      default: null,
      rendered: false,
      parseHTML: (el: HTMLElement) => Number(/^\s*(\d+)(px)?\s*$/.exec(el.getAttribute(name) ?? '')?.[1]) || null,
    });
    return {
      src: { default: '', rendered: false, parseHTML: (el) => check(el.getAttribute('src') ?? el.querySelector('source')?.getAttribute('src'))?.src ?? '' },
      width: px('width'),
      height: px('height'),
      align: {
        default: null,
        rendered: false,
        parseHTML: (el) => (isAlign(el.dataset.align) ? el.dataset.align : null),
      },
    };
  },
  parseHTML: () => [
    { tag: 'iframe[src]', getAttrs: (el) => (isVideoFrame(el.getAttribute('src')) ? null : false) },
    { tag: 'video', getAttrs: (el) => (check(el.getAttribute('src') ?? el.querySelector('source')?.getAttribute('src')) ? null : false) },
  ],
  renderHTML({ node, HTMLAttributes }) {
    const { src, embed } = check(node.attrs.src) ?? { src: '', embed: false };
    const width = size(node.attrs.width, VIDEO_WIDTH);
    const height = size(node.attrs.height, Math.round((width * 9) / 16));
    const { align } = node.attrs;
    return [
      embed ? 'iframe' : 'video',
      mergeAttributes(HTMLAttributes, embed ? frameAttrs(src) : { src, controls: 'true', preload: 'metadata' }, {
        width,
        height,
        ...(isAlign(align) ? { 'data-align': align } : {}),
        style: `display: block; width: ${width}px; max-width: 100%; height: auto; aspect-ratio: ${width} / ${height}; border: 0${isAlign(align) ? ALIGN[align] : ''}`,
      }),
    ];
  },
  renderText: () => '',
  /** 재생기는 클릭을 가로채 선택할 수 없으므로, 편집 중에는 대표 그림만 보여준다. 읽기 전용에서는 누르면 재생한다. */
  addNodeView() {
    return ({ node, editor }) => {
      const dom = document.createElement('div');
      dom.className = 'oe-video';
      const box = document.createElement('div');
      box.dataset.video = '';
      dom.append(box);
      let shown = '';
      const render = (attrs: Record<string, unknown>) => {
        const { src, embed } = check(attrs.src) ?? { src: '', embed: false };
        const width = size(attrs.width, VIDEO_WIDTH);
        box.style.width = `${width}px`;
        box.style.aspectRatio = `${width} / ${size(attrs.height, Math.round((width * 9) / 16))}`;
        dom.dataset.align = isAlign(attrs.align) ? attrs.align : '';
        if (shown === src) return;
        shown = src;
        const image = poster(src);
        box.style.backgroundImage = image ? `url("${image}")` : '';
        box.dataset.video = siteOf(src);
        box.replaceChildren();
        if (!embed && src) box.append(Object.assign(document.createElement('video'), { src, preload: 'metadata', muted: true }));
      };
      render(node.attrs);
      box.addEventListener('click', () => {
        const source = check(shown);
        if (editor.isEditable || !source || box.querySelector('iframe, [controls]')) return;
        const player = document.createElement(source.embed ? 'iframe' : 'video');
        const attrs = source.embed
          ? { ...frameAttrs(source.src), src: `${source.src}${source.src.includes('?') ? '&' : '?'}autoplay=1` }
          : { src: source.src, controls: '', autoplay: '' };
        for (const [name, value] of Object.entries(attrs)) player.setAttribute(name, value);
        box.replaceChildren(player);
      });
      return {
        dom,
        update: (next) => {
          if (next.type !== node.type) return false;
          render(next.attrs);
          return true;
        },
        ignoreMutation: () => true,
      };
    };
  },
});
