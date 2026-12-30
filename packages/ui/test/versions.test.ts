import { afterEach, expect, it, vi } from 'vitest';
import { VersionKeeper, type NewVersion, type VersionStore } from '../src/versions';

afterEach(() => vi.unstubAllGlobals());

function memory() {
  const saved: NewVersion[] = [];
  const store: VersionStore = {
    list: async () => saved.map(({ html, ...rest }, i) => ({ id: String(i), ...rest })),
    read: async (id) => saved[Number(id)].html,
    add: async (version) => void saved.push(version),
  };
  return { saved, store };
}

it('마지막 버전과 같거나 빈 글은 남기지 않고, 이름을 붙이면 남긴다', async () => {
  const { saved, store } = memory();
  const keeper = new VersionKeeper(store, '김하늘');
  // 기다리지 않고 이어서 불러도 같은 글이 두 번 남지 않는다.
  expect(await Promise.all([keeper.save('<p>가</p>'), keeper.save('<p>가</p>'), keeper.save('')])).toEqual([true, false, false]);
  expect(await keeper.save('<p>가</p>', '검토본')).toBe(true);
  expect(saved.map(({ html, author, name }) => ({ html, author, name }))).toEqual([{ html: '<p>가</p>', author: '김하늘', name: undefined }, { html: '<p>가</p>', author: '김하늘', name: '검토본' }]);
});

it('실패하면 알리고, 다음에는 다시 남긴다', async () => {
  const { store } = memory();
  const add = vi.spyOn(store, 'add').mockRejectedValueOnce(new Error('꽉 참'));
  const keeper = new VersionKeeper(store);
  await expect(keeper.save('<p>가</p>')).rejects.toThrow('꽉 참');
  expect(await keeper.save('<p>가</p>')).toBe(true);
  expect(add).toHaveBeenCalledTimes(2);
});

it('서버 주소를 주면 목록과 본문을 따로 받고, 잘못된 항목은 버린다', async () => {
  const calls: [string, RequestInit | undefined][] = [];
  const answer = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 403, json: async () => body });
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    calls.push([url, init]);
    if (init?.method === 'POST') return answer({ message: '권한이 없습니다' }, false);
    if (url.includes('id=')) return answer({ html: '<p>옛글</p>' });
    return answer({ versions: [{ id: 1, savedAt: '2026-12-01T00:00:00Z' }, { id: 'b', savedAt: 1798000000000, name: '최종', author: 3 }, { id: 'c' }, null] });
  });
  const keeper = new VersionKeeper('/api/versions?post=15');
  expect(await keeper.list()).toEqual([{ id: 'b', savedAt: 1798000000000, name: '최종', author: undefined }, { id: '1', savedAt: Date.parse('2026-12-01T00:00:00Z'), name: undefined, author: undefined }]);
  expect(await keeper.read('a&b')).toBe('<p>옛글</p>');
  expect(calls.at(-1)![0]).toBe('/api/versions?post=15&id=a%26b');
  await expect(keeper.save('<p>새글</p>')).rejects.toThrow('권한이 없습니다');
  expect(JSON.parse(String(calls.at(-1)![1]!.body))).toMatchObject({ html: '<p>새글</p>' });
});
