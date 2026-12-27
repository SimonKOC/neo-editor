/** 재생기 주소를 사람이 여는 주소로 바꾼다. */
function linkOf(src: string): { href: string; image?: string } {
  const [, id, start] = /^https:\/\/www\.youtube-nocookie\.com\/embed\/([\w-]{11})(?:\?start=(\d+))?/.exec(src) ?? [];
  if (id) return { href: `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ''}`, image: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` };
  const vimeo = /^https:\/\/player\.vimeo\.com\/video\/(\d+)(?:\?h=([\da-f]+))?/.exec(src);
  if (vimeo) return { href: `https://vimeo.com/${vimeo[1]}${vimeo[2] ? `/${vimeo[2]}` : ''}` };
  const naver = /^https:\/\/tv\.naver\.com\/embed\/(\d+)/.exec(src);
  if (naver) return { href: `https://tv.naver.com/v/${naver[1]}` };
  return { href: new URL(src, document.baseURI).href };
}

/** 메일, Word, 인쇄처럼 재생할 수 없는 곳을 위해 동영상을 링크로 바꾼다. withImage면 유튜브의 대표 그림도 넣는다. */
export function replaceVideos(root: ParentNode, withImage = true): void {
  for (const video of root.querySelectorAll('iframe[src], video[src]')) {
    const doc = video.ownerDocument;
    const { href, image } = linkOf(video.getAttribute('src')!);
    const align = video.getAttribute('data-align');
    const link = (child: Node | string) => {
      const p = doc.createElement('p');
      if (align === 'center' || align === 'right') p.setAttribute('style', `text-align:${align}`);
      const a = doc.createElement('a');
      a.setAttribute('href', href);
      a.setAttribute('target', '_blank');
      a.append(child);
      p.append(a);
      return p;
    };
    const parts = [link(`▶ 동영상 보기: ${href}`)];
    if (image && withImage) {
      const img = doc.createElement('img');
      for (const [name, value] of Object.entries({ src: image, alt: '', width: 320, height: 180 })) img.setAttribute(name, String(value));
      parts.unshift(link(img));
    }
    video.replaceWith(...parts);
  }
}
