import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import * as decoding from 'lib0/decoding';
import * as encoding from 'lib0/encoding';
import { WebSocketServer, type WebSocket } from 'ws';
import { applyAwarenessUpdate, Awareness, encodeAwarenessUpdate, removeAwarenessStates } from 'y-protocols/awareness';
import { messageYjsSyncStep1, readSyncMessage, readSyncStep1, writeSyncStep1, writeUpdate } from 'y-protocols/sync';
import * as Y from 'yjs';

export interface CollabServerOptions {
  /** 접속한 사람이 이 문서를 열 수 있는지 확인한다. null이면 거절한다. 반드시 구현한다. */
  authorize: (req: IncomingMessage, documentName: string) => Access | null | Promise<Access | null>;
  /** 저장한 상태(Uint8Array)를 불러온다. 없으면 null */
  load?: (documentName: string) => Promise<Uint8Array | null>;
  /** 문서 전체 상태를 저장한다. 편집이 멈추면, 그리고 마지막 사람이 나가면 불린다. */
  save?: (documentName: string, state: Uint8Array) => Promise<void>;
  /** 접속을 허용할 웹사이트. 다른 사이트가 로그인된 사용자 몰래 접속하는 것을 막는다. */
  allowedOrigins: string[];
  saveDelayMs?: number;
  maxMessageBytes?: number;
  onError?: (error: unknown) => void;
}
export interface Access {
  readOnly?: boolean;
}

const SYNC = 0;
const AWARENESS = 1;
const QUERY_AWARENESS = 3;

interface Room {
  name: string;
  doc: Y.Doc;
  awareness: Awareness;
  /** 접속마다 그 사람이 쓰는 커서 ID */
  clients: Map<WebSocket, Set<number>>;
  ready: Promise<void>;
  timer?: ReturnType<typeof setTimeout>;
  dirty: boolean;
  /** 이어서 저장에 실패한 횟수 */
  failures: number;
  saving: Promise<void>;
}

/** y-websocket 클라이언트와 함께 쓰는 공동 편집 서버 */
export function createCollabServer(options: CollabServerOptions) {
  if (typeof options.authorize !== 'function') throw new Error('createCollabServer: authorize가 필요합니다');
  if (!Array.isArray(options.allowedOrigins)) throw new Error('createCollabServer: allowedOrigins가 필요합니다');
  const report = options.onError ?? console.error;
  // 브라우저를 닫는 등 상대가 끊은 것은 오류가 아니다.
  const reportSocket = (error: NodeJS.ErrnoException) => ['ECONNRESET', 'EPIPE'].includes(error.code ?? '') || report(error);
  const wss = new WebSocketServer({ noServer: true, maxPayload: options.maxMessageBytes ?? 20 * 1024 * 1024 });
  const rooms = new Map<string, Room>();
  let closed = false;

  function getRoom(name: string): Room {
    const existing = rooms.get(name);
    if (existing) return existing;
    const doc = new Y.Doc();
    const awareness = new Awareness(doc);
    awareness.setLocalState(null);
    const room: Room = { name, doc, awareness, clients: new Map(), dirty: false, failures: 0, saving: Promise.resolve(), ready: Promise.resolve() };
    rooms.set(name, room);
    room.ready = (async () => {
      const state = await options.load?.(name);
      if (state) Y.applyUpdate(doc, state);
      doc.on('update', (update: Uint8Array) => {
        const encoder = message(SYNC);
        writeUpdate(encoder, update);
        broadcast(room, encoding.toUint8Array(encoder));
        room.dirty = true;
        clearTimeout(room.timer);
        room.timer = setTimeout(() => void persist(room), options.saveDelayMs ?? 2000);
      });
    })();
    awareness.on('update', ({ added, updated, removed }: Record<string, number[]>, origin: WebSocket | null) => {
      const ids = origin && room.clients.get(origin);
      if (ids) {
        added.forEach((id) => ids.add(id));
        removed.forEach((id) => ids.delete(id));
      }
      broadcast(room, awarenessMessage(room, [...added, ...updated, ...removed]));
    });
    return room;
  }

  /** 저장이 겹치지 않게 차례로 실행한다. 실패하면 간격을 늘려 가며(최대 1분) 성공할 때까지 다시 저장한다. */
  function persist(room: Room): Promise<void> {
    clearTimeout(room.timer);
    room.saving = room.saving.then(async () => {
      if (!room.dirty || !options.save) return;
      room.dirty = false;
      try {
        await options.save(room.name, Y.encodeStateAsUpdate(room.doc));
        room.failures = 0;
      } catch (error) {
        room.dirty = true;
        report(error);
        if (closed) return;
        clearTimeout(room.timer);
        const delay = Math.min(60_000, (options.saveDelayMs ?? 2000) * 2 ** Math.min(room.failures++, 10));
        room.timer = setTimeout(() => void persist(room).then(() => release(room)), delay);
      }
    });
    return room.saving;
  }

  async function leave(room: Room, ws: WebSocket) {
    const ids = room.clients.get(ws);
    if (!ids) return;
    room.clients.delete(ws);
    removeAwarenessStates(room.awareness, [...ids], null);
    if (room.clients.size) return;
    await persist(room);
    release(room);
  }

  /** 아무도 없는 문서를 메모리에서 지운다. 다시 들어왔거나 저장에 실패했으면 남긴다. */
  function release(room: Room) {
    if (room.clients.size || (room.dirty && options.save) || rooms.get(room.name) !== room) return;
    rooms.delete(room.name);
    room.awareness.destroy();
    room.doc.destroy();
  }

  async function connect(ws: WebSocket, name: string, access: Access) {
    ws.binaryType = 'arraybuffer';
    const room = getRoom(name);
    room.clients.set(ws, new Set());
    const queue: ArrayBuffer[] = [];
    let open = false;
    ws.on('message', (data: ArrayBuffer) => (open ? receive(room, ws, new Uint8Array(data), access) : queue.push(data)));
    ws.on('close', () => void leave(room, ws));
    ws.on('error', reportSocket);
    try {
      await room.ready;
    } catch (error) {
      // 불러오지 못했는데 빈 문서로 시작하면 원본을 덮어쓸 수 있으므로 접속을 끊는다.
      report(error);
      if (rooms.get(name) === room) rooms.delete(name);
      return ws.close(1011, 'load failed');
    }
    open = true;
    const encoder = message(SYNC);
    writeSyncStep1(encoder, room.doc);
    send(ws, encoding.toUint8Array(encoder));
    if (room.awareness.getStates().size) send(ws, awarenessMessage(room, [...room.awareness.getStates().keys()]));
    queue.forEach((data) => receive(room, ws, new Uint8Array(data), access));
  }

  function receive(room: Room, ws: WebSocket, data: Uint8Array, access: Access) {
    try {
      const decoder = decoding.createDecoder(data);
      const type = decoding.readVarUint(decoder);
      if (type === SYNC) {
        const encoder = message(SYNC);
        const empty = encoding.length(encoder);
        if (access.readOnly) {
          // 내용을 달라는 요청에만 답하고, 고치는 메시지는 버린다.
          if (decoding.readVarUint(decoder) === messageYjsSyncStep1) readSyncStep1(decoder, encoder, room.doc);
        } else readSyncMessage(decoder, encoder, room.doc, ws);
        if (encoding.length(encoder) > empty) send(ws, encoding.toUint8Array(encoder));
      } else if (type === AWARENESS) {
        applyAwarenessUpdate(room.awareness, decoding.readVarUint8Array(decoder), ws);
      } else if (type === QUERY_AWARENESS) {
        send(ws, awarenessMessage(room, [...room.awareness.getStates().keys()]));
      }
    } catch (error) {
      report(error);
      ws.close(1003, 'invalid message');
    }
  }

  return {
    /** http 서버의 'upgrade' 이벤트에 연결한다. 문서 이름은 basePath 뒤의 경로다. */
    async handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer, basePath = '/') {
      const refuse = (status: string) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
      socket.on('error', reportSocket);
      try {
        if (!options.allowedOrigins.includes(req.headers.origin ?? '')) return refuse('403 Forbidden');
        const path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
        const name = path.startsWith(basePath) ? path.slice(basePath.length) : '';
        if (!name || name.length > 200) return refuse('404 Not Found');
        const access = await options.authorize(req, name);
        if (!access) return refuse('401 Unauthorized');
        wss.handleUpgrade(req, socket, head, (ws) => void connect(ws, name, access));
      } catch (error) {
        report(error);
        refuse('500 Internal Server Error');
      }
    },
    /** 저장하지 않은 문서를 저장하고 모든 접속을 끊는다. 서버를 끄기 전에 부른다. */
    async close() {
      closed = true;
      wss.close();
      const all = [...rooms.values()];
      // 먼저 끊어야 저장하는 동안 들어온 편집을 잃지 않는다. 끊긴 사람의 편집은 그 브라우저에 남아 다시 접속할 때 합쳐진다.
      for (const room of all) for (const ws of room.clients.keys()) ws.terminate();
      await Promise.all(all.map(persist));
    },
  };
}

function message(type: number) {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, type);
  return encoder;
}

function awarenessMessage(room: Room, ids: number[]) {
  const encoder = message(AWARENESS);
  encoding.writeVarUint8Array(encoder, encodeAwarenessUpdate(room.awareness, ids));
  return encoding.toUint8Array(encoder);
}

function send(ws: WebSocket, data: Uint8Array) {
  if (ws.readyState === ws.OPEN) ws.send(data);
}

function broadcast(room: Room, data: Uint8Array) {
  for (const ws of room.clients.keys()) send(ws, data);
}
