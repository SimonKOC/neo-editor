import { afterEach, expect, it, vi } from 'vitest';
import { textToHTML, toOcrReader } from '../src/ocr';

afterEach(() => vi.unstubAllGlobals());
const context = { onProgress: () => {}, signal: new AbortController().signal };
const file = new File(['x'], '영수증.png', { type: 'image/png' });

it('서버 주소를 주면 파일을 보내고 글을 받는다', async () => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ text: '합계 3,000원' }));
  vi.stubGlobal('fetch', fetch);
  expect(await toOcrReader('/api/ocr')(file, context)).toEqual({ text: '합계 3,000원' });
  const [url, init] = fetch.mock.lastCall!;
  expect([url, init.method, init.signal]).toEqual(['/api/ocr', 'POST', context.signal]);
  expect(((init.body as FormData).get('file') as File).name).toBe('영수증.png');
  fetch.mockImplementation(async () => Response.json({ message: '10MB까지 보낼 수 있습니다' }, { status: 413 }));
  await expect(toOcrReader('/api/ocr')(file, context)).rejects.toThrow('10MB까지 보낼 수 있습니다');
  fetch.mockImplementation(async () => new Response('<html>', { status: 200 }));
  await expect(toOcrReader('/api/ocr')(file, context)).rejects.toThrow('HTTP 200');
});

it('한 줄을 한 문단으로 만들고 태그는 글자로 넣는다', () => {
  expect(textToHTML('가\r\n<img onerror=x>\n\n나\n')).toBe('<p>가</p><p>&lt;img onerror=x&gt;</p><p><br></p><p>나</p>');
});
