// @vitest-environment node
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { WebsocketProvider } from 'y-websocket';
import * as Y from 'yjs';
import { createCollabServer, type CollabServerOptions } from '../src';

const ORIGIN = 'https://app.example.com';
const cleanup: (() => unknown)[] = [];
afterEach(async () => {
  for (const run of cleanup.splice(0).reverse()) await run();
});

async function start(options: Partial<CollabServerOptions> = {}) {
  const store = new Map<string, Uint8Array>();
  const collab = createCollabServer({
    allowedOrigins: [ORIGIN],
    authorize: (req) => ({ readOnly: req.url!.includes('role=reader') }),
    load: async (name) => store.get(name) ?? null,
    save: async (name, state) => void store.set(name, state),
    saveDelayMs: 20,
    onError: () => {},
    ...options,
  });
  const http: Server = createServer();
  http.on('upgrade', (req, socket, head) => void collab.handleUpgrade(req, socket, head, '/collab/'));
  await new Promise<void>((r) => http.listen(0, '127.0.0.1', r));
  cleanup.push(() => http.close(), () => collab.close());
  const url = `ws://127.0.0.1:${(http.address() as AddressInfo).port}/collab`;
  const join = (name: string, { role = 'writer', origin = ORIGIN } = {}) => {
    class Socket extends WebSocket {
      constructor(address: string, protocols?: string[]) {
        super(address, protocols, { origin });
        this.on('error', () => {});
      }
    }
    const doc = new Y.Doc();
    const provider = new WebsocketProvider(url, name, doc, { WebSocketPolyfill: Socket as any, params: { role }, disableBc: true });
    cleanup.push(() => provider.destroy());
    return { doc, provider, text: doc.getText('t') };
  };
  return { store, join };
}
const until = (check: () => void) => vi.waitFor(check, { timeout: 4000, interval: 15 });

it('두 사람의 편집을 합치고 커서를 알린다', async () => {
  const { join } = await start();
  const [a, b] = [join('문서'), join('문서')];
  await until(() => expect(a.provider.synced && b.provider.synced).toBe(true));
  a.text.insert(0, '가');
  b.text.insert(0, '나');
  await until(() => {
    expect(a.text.toString()).toHaveLength(2);
    expect(a.text.toString()).toBe(b.text.toString());
  });
  a.provider.awareness.setLocalStateField('user', { name: 'A' });
  await until(() => expect(b.provider.awareness.getStates().get(a.doc.clientID)?.user).toEqual({ name: 'A' }));
  a.provider.destroy();
  await until(() => expect(b.provider.awareness.getStates().has(a.doc.clientID)).toBe(false));
});

it('모두 나가면 저장하고 다시 열면 이어진다. 다른 문서와 섞이지 않는다', async () => {
  const { store, join } = await start({ saveDelayMs: 60_000 });
  const a = join('one');
  await until(() => expect(a.provider.synced).toBe(true));
  a.text.insert(0, '저장');
  await new Promise((r) => setTimeout(r, 50));
  a.provider.destroy();
  await until(() => expect(store.has('one')).toBe(true));
  const [again, other] = [join('one'), join('two')];
  await until(() => {
    expect(again.text.toString()).toBe('저장');
    expect(other.provider.synced).toBe(true);
  });
  expect(other.text.toString()).toBe('');
});

it('읽기 전용 접속은 볼 수만 있다', async () => {
  const { join } = await start();
  const writer = join('doc');
  const reader = join('doc', { role: 'reader' });
  await until(() => expect(writer.provider.synced && reader.provider.synced).toBe(true));
  reader.text.insert(0, '몰래');
  writer.text.insert(0, '정상');
  await until(() => expect(reader.text.toString()).toContain('정상'));
  await new Promise((r) => setTimeout(r, 50));
  expect(writer.text.toString()).toBe('정상');
});

it('인증하지 않았거나 다른 사이트에서 온 접속을 거절한다', async () => {
  const authorize = vi.fn(() => null);
  const { join } = await start({ authorize });
  const statuses: string[] = [];
  const blocked = [join('doc'), join('doc', { origin: 'https://evil.example' })];
  blocked.forEach(({ provider }) => provider.on('connection-close', () => statuses.push('closed')));
  await until(() => expect(statuses.length).toBeGreaterThanOrEqual(2));
  expect(blocked.some(({ provider }) => provider.synced)).toBe(false);
  expect(authorize).toHaveBeenCalled();
});

it('불러오기에 실패하면 빈 문서로 덮어쓰지 않는다', async () => {
  const save = vi.fn(async () => {});
  const { join } = await start({ load: async () => Promise.reject(new Error('DB 오류')), save });
  const a = join('doc');
  a.text.insert(0, '새 글');
  await new Promise((r) => setTimeout(r, 200));
  expect(a.provider.synced).toBe(false);
  expect(save).not.toHaveBeenCalled();
});

it('저장에 실패하면 모두 나간 뒤에도 다시 저장한다', async () => {
  const saved: Uint8Array[] = [];
  let calls = 0;
  const { join } = await start({
    save: async (_name, state) => {
      if (++calls <= 3) throw new Error('DB 오류');
      saved.push(state);
    },
  });
  const a = join('doc');
  await until(() => expect(a.provider.synced).toBe(true));
  a.text.insert(0, '글');
  await until(() => expect(calls).toBeGreaterThan(0));
  a.provider.destroy();
  await until(() => expect(saved).toHaveLength(1));
  const doc = new Y.Doc();
  Y.applyUpdate(doc, saved[0]);
  expect(doc.getText('t').toString()).toBe('글');
  await new Promise((r) => setTimeout(r, 300));
  expect(calls).toBe(4);
});
