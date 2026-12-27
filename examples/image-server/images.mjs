/**
 * 이미지와 첨부 파일을 서버의 정해진 폴더에 저장하고 주소를 돌려주는 예제. 다른 패키지 없이 Node만 쓴다.
 *
 *   const images = createImageHandler({ dir: 'D:/files/images', publicPath: '/uploads' });
 *   createServer(async (req, res) => {
 *     if (await images(req, res)) return;
 *     ...
 *   });
 *
 * 에디터에는 uploadImage: '/api/images', uploadFile: '/api/files'만 적는다. 데모(corepack pnpm dev)가 이 파일을 쓴다.
 * 다른 언어로 만든 서버도 요청과 응답만 같으면 된다.
 *   요청: POST multipart/form-data, 파일은 file 칸
 *   응답: { "url": "/uploads/2026/12/....png" }, 실패하면 400 이상의 상태와 { "message": "이유" }
 */
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const TYPES = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp' };

/** 파일 이름이나 브라우저가 보낸 형식은 속일 수 있으므로 내용으로 판단한다. SVG는 스크립트를 담을 수 있어 받지 않는다. */
function extensionOf(data) {
  const text = data.toString('latin1', 0, 12);
  if (text.startsWith('\x89PNG\r\n\x1a\n')) return 'png';
  if (text.startsWith('\xff\xd8\xff')) return 'jpg';
  if (/^GIF8[79]a/.test(text)) return 'gif';
  if (/^RIFF[^]{4}WEBP/.test(text)) return 'webp';
  return text.startsWith('BM') ? 'bmp' : null;
}

class Rejected extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * dir: 저장할 폴더. publicPath: 저장한 것을 보여줄 주소의 앞부분
 * authorize: 올릴 수 있는 사용자인지 확인한다. 실제 서비스에서는 반드시 로그인을 확인한다.
 */
export function createImageHandler({ dir, uploadPath = '/api/images', filePath = '/api/files', publicPath = '/uploads', maxBytes = 10 * 1024 * 1024, maxFileBytes = 50 * 1024 * 1024, authorize = () => true }) {
  const root = resolve(dir);

  /** 요청에서 파일을 꺼낸다. */
  async function receive(req, max) {
    if (req.method !== 'POST') throw new Rejected(405, 'POST만 지원합니다');
    // 다른 사이트가 로그인된 사용자 몰래 올리지 못하게 한다.
    if (req.headers['sec-fetch-site'] === 'cross-site') throw new Rejected(403, '다른 사이트에서는 올릴 수 없습니다');
    if (!(await authorize(req))) throw new Rejected(401, '로그인이 필요합니다');
    const chunks = [];
    const limit = max + 10_000;
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      // 받는 도중에 끊으면 브라우저가 이유를 읽지 못한다. 나머지는 버리면서 끝까지 받고, 터무니없이 크면 끊는다.
      if (size <= limit) chunks.push(chunk);
      else chunks.length = 0;
      if (size > limit * 10) break;
    }
    if (size > limit) throw new Rejected(413, `${Math.floor(max / 1024 / 1024)}MB까지 올릴 수 있습니다`);
    const form = await new Response(Buffer.concat(chunks), { headers: { 'content-type': req.headers['content-type'] ?? '' } }).formData().catch(() => null);
    const file = form?.get('file');
    if (!file || typeof file === 'string') throw new Rejected(400, '파일이 없습니다');
    return { name: file.name, data: Buffer.from(await file.arrayBuffer()) };
  }

  /** 사용자가 준 이름을 쓰면 다른 파일을 덮어쓰거나 다른 폴더에 쓸 수 있으므로 새 이름을 만든다. */
  async function save(data, folder, extension) {
    const now = new Date();
    const path = `${folder}${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}`;
    const name = `${path}/${randomUUID()}${extension}`;
    await mkdir(join(root, path), { recursive: true });
    await writeFile(join(root, name), data, { flag: 'wx' });
    return `${publicPath}/${name}`;
  }

  async function uploadImage(req) {
    const { data } = await receive(req, maxBytes);
    const extension = extensionOf(data);
    if (!extension) throw new Rejected(415, '지원하지 않는 이미지 형식입니다');
    return { url: await save(data, '', `.${extension}`) };
  }

  /** 어떤 파일이든 받는 대신 확장자 없이 저장하고, 주소 끝에 원래 이름을 붙여 내려받을 때 쓴다. */
  async function uploadFile(req) {
    const { name, data } = await receive(req, maxFileBytes);
    return { url: `${await save(data, 'files/', '')}/${encodeURIComponent(name)}` };
  }

  async function show(path, res) {
    const [, file, fileName] = /^\/(files\/\d{4}\/\d{2}\/[\da-f-]{36})\/([^/]+)$/.exec(path) ?? [];
    if (file) {
      const info = await stat(join(root, file)).catch(() => null);
      if (!info) return void res.writeHead(404).end();
      // 올린 파일이 이 사이트의 페이지로 열려 스크립트가 실행되지 않도록 항상 내려받게 한다.
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': info.size,
        'Content-Disposition': `attachment; filename*=UTF-8''${fileName.replace(/[^\w.%-]/g, '_')}`,
        'X-Content-Type-Options': 'nosniff',
      });
      return void createReadStream(join(root, file)).on('error', () => res.destroy()).pipe(res);
    }
    // 우리가 만든 이름만 읽는다. 다른 경로는 폴더 밖을 가리킬 수 있다.
    const [, name, extension] = /^\/(\d{4}\/\d{2}\/[\da-f-]{36}\.(png|jpg|gif|webp|bmp))$/.exec(path) ?? [];
    const info = name && (await stat(join(root, name)).catch(() => null));
    if (!info) return void res.writeHead(404).end();
    res.writeHead(200, {
      'Content-Type': TYPES[extension],
      'Content-Length': info.size,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    });
    createReadStream(join(root, name)).on('error', () => res.destroy()).pipe(res);
  }

  /** 이미지나 첨부 파일 요청이면 처리하고 true를 돌려준다. */
  return async function handle(req, res) {
    const path = (req.url ?? '').split('?')[0];
    if (path.startsWith(`${publicPath}/`)) {
      await show(path.slice(publicPath.length), res);
      return true;
    }
    const upload = { [uploadPath]: uploadImage, [filePath]: uploadFile }[path];
    if (!upload) return false;
    const reply = (status, body) =>
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...(status >= 400 ? { Connection: 'close' } : {}) }).end(JSON.stringify(body));
    try {
      reply(200, await upload(req));
    } catch (error) {
      if (!(error instanceof Rejected)) console.error(error);
      reply(error.status ?? 500, { message: error instanceof Rejected ? error.message : '저장하지 못했습니다' });
    }
    return true;
  };
}
