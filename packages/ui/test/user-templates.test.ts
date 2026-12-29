import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createTemplateStore } from '../src/user-templates';

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

it('이 브라우저에 저장하고, 새것이 앞에 온다', async () => {
  await createTemplateStore().add({ name: '가', html: '<p>1</p>' });
  await createTemplateStore().add({ name: '나', html: '<p>2</p>' });
  const store = createTemplateStore();
  expect((await store.load()).map(({ name }) => name)).toEqual(['나', '가']);
  await store.remove('나');
  expect(await store.load()).toEqual([{ name: '가', html: '<p>1</p>' }]);
});

it('key가 다르면 서로 보이지 않는다', async () => {
  await createTemplateStore({ key: '김하늘' }).add({ name: '가', html: '' });
  expect(await createTemplateStore({ key: '이바다' }).load()).toEqual([]);
  expect(await createTemplateStore({ key: '김하늘' }).load()).toHaveLength(1);
});

it('서버 주소를 주면 서버에 저장하고, 실패한 이유를 알린다', async () => {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ templates: [{ name: '가', html: '<p>1</p>' }, { name: 1 }] }));
  vi.stubGlobal('fetch', fetch);
  const store = createTemplateStore('/api/templates');
  expect(await store.load()).toEqual([{ name: '가', html: '<p>1</p>' }]);
  await store.add({ name: '나', html: '<p>2</p>' });
  expect(fetch.mock.lastCall![1]).toMatchObject({ method: 'POST', body: '{"name":"나","html":"<p>2</p>"}' });
  await store.remove('나 & 다');
  expect(fetch.mock.lastCall).toEqual(['/api/templates?name=%EB%82%98%20%26%20%EB%8B%A4', { method: 'DELETE' }]);
  expect(localStorage).toHaveLength(0);
  fetch.mockImplementation(async () => Response.json({ message: '로그인이 필요합니다' }, { status: 401 }));
  await expect(store.add({ name: '다', html: '' })).rejects.toThrow('로그인이 필요합니다');
});

it('저장된 값이 깨졌으면 빈 목록으로 본다', async () => {
  localStorage.setItem('neo-editor-templates:default', '{');
  expect(await createTemplateStore().load()).toEqual([]);
});
