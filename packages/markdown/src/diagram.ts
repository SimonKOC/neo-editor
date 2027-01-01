import type { Mermaid } from 'mermaid';

const SCALE = 2; // 선명한 화면과 인쇄에서 흐려지지 않게 두 배로 그린다
const MAX_SIDE = 8000; // 이보다 크면 그리지 못하는 브라우저가 있다
/** 본문보다 넓은 도표는 여기까지 줄인다. */
const MAX_WIDTH = 640;

let engine: Promise<Mermaid> | undefined;

/** 도표가 있는 문서를 처음 읽을 때만 받는다. 페이지가 직접 쓰는 mermaid의 설정과 섞이지 않게 따로 만든다. */
function load(): Promise<Mermaid> {
  engine ??= import('mermaid').then(({ createMermaid }) => {
    const mermaid = createMermaid();
    mermaid.initialize({ output: { cssVariables: false }, fontFamily: '"Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif' });
    return mermaid;
  });
  engine.catch(() => (engine = undefined)); // 받지 못했으면 다음에 다시 받는다
  return engine;
}

/** 메일과 Word에서도 보이도록 Mermaid 도표를 PNG로 그린다. 그릴 수 없으면 오류를 던진다. */
export async function drawDiagram(source: string): Promise<{ src: string; width: number; height: number }> {
  const { svg, width, height } = await (await load()).render('neo-editor-diagram', source);
  const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  // 너비가 100%로 적혀 있으면 브라우저마다 다른 크기로 그린다.
  root.setAttribute('width', String(width));
  root.setAttribute('height', String(height));
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(root))}`;
  await image.decode();
  const scale = Math.min(SCALE, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff'; // 어두운 화면과 메일에서도 글자가 보이게 한다
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const shown = Math.min(1, MAX_WIDTH / width);
  return { src: canvas.toDataURL('image/png'), width: Math.round(width * shown), height: Math.round(height * shown) };
}
