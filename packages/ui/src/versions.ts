/** 목록에 보이는 버전. 본문은 고를 때 따로 읽는다. */
export interface Version {
  id: string;
  /** 남긴 시각(ms) */
  savedAt: number;
  author?: string;
  name?: string;
}
export interface NewVersion {
  html: string;
  savedAt: number;
  author?: string;
  name?: string;
}
/** 버전을 직접 저장할 때 준다. 실패하면 이유를 메시지로 담은 오류를 던진다. */
export interface VersionStore {
  list: () => Promise<Version[]>;
  read: (id: string) => Promise<string>;
  add: (version: NewVersion) => Promise<unknown>;
}
export interface VersionsOptions {
  /** 이 브라우저에 저장할 때의 이름. 문서와 사용자마다 달라야 한다. 예: `${userId}:post-15` */
  key: string;
  /** 문서마다 남겨 둘 개수. 넘으면 오래된 것부터 지운다. 기본 50 */
  max?: number;
}

const text = (value: unknown) => (typeof value === 'string' && value ? value : undefined);

/** 서버에서 온 값에서 버전만 고른다. 시각은 숫자(ms)나 ISO 문자열 */
function readList(value: unknown): Version[] {
  return (Array.isArray(value) ? value : []).flatMap((item) => {
    const savedAt = new Date(item?.savedAt ?? NaN).getTime();
    if (!['string', 'number'].includes(typeof item?.id) || Number.isNaN(savedAt)) return [];
    return [{ id: String(item.id), savedAt, author: text(item.author), name: text(item.name) }];
  });
}

/** 요청과 응답은 doc/06-manual.md의 "이전 버전 저장"에 있다. */
function serverStore(address: string): VersionStore {
  const request = async (init?: RequestInit, query = '') => {
    const response = await fetch(address + (query && (address.includes('?') ? '&' : '?') + query), init);
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(typeof result?.message === 'string' ? result.message : `HTTP ${response.status}`);
    return result;
  };
  return {
    list: async () => readList((await request())?.versions),
    read: async (id) => {
      const html = (await request(undefined, `id=${encodeURIComponent(id)}`))?.html;
      if (typeof html !== 'string') throw new Error('html');
      return html;
    },
    add: (version) => request({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(version) }),
  };
}

const LIST = 'list';
const HTML = 'html';

/** 이미지가 든 글은 localStorage에 들어가지 않아 IndexedDB를 쓴다. 목록을 빨리 읽도록 본문은 따로 둔다. */
function browserStore({ key, max = 50 }: VersionsOptions): VersionStore {
  async function access<T>(mode: IDBTransactionMode, run: (tx: IDBTransaction, done: (value: T) => void) => void): Promise<T> {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('neo-editor-versions', 1);
      open.onupgradeneeded = () => {
        open.result.createObjectStore(LIST, { keyPath: 'id', autoIncrement: true }).createIndex('key', 'key');
        open.result.createObjectStore(HTML);
      };
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      return await new Promise<T>((resolve, reject) => {
        const tx = db.transaction([LIST, HTML], mode);
        let result: T;
        run(tx, (value) => (result = value));
        tx.oncomplete = () => resolve(result);
        tx.onabort = tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }
  return {
    list: () =>
      access('readonly', (tx, done) => {
        const all = tx.objectStore(LIST).index('key').getAll(key);
        all.onsuccess = () => done(readList(all.result));
      }),
    read: (id) =>
      access('readonly', (tx, done) => {
        const found = tx.objectStore(HTML).get(Number(id));
        found.onsuccess = () => (typeof found.result === 'string' ? done(found.result) : tx.abort());
      }),
    add: ({ html, ...rest }) =>
      access<void>('readwrite', (tx) => {
        const list = tx.objectStore(LIST);
        const added = list.add({ key, ...rest });
        added.onsuccess = () => {
          tx.objectStore(HTML).add(html, added.result);
          const ids = list.index('key').getAllKeys(key);
          ids.onsuccess = () => {
            for (const id of ids.result.slice(0, Math.max(0, ids.result.length - Math.max(1, max)))) {
              list.delete(id);
              tx.objectStore(HTML).delete(id);
            }
          };
        };
      }),
  };
}

export class VersionKeeper {
  private readonly store: VersionStore;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(target: string | VersionsOptions | VersionStore, private readonly author?: string) {
    this.store = typeof target === 'string' ? serverStore(target) : 'list' in target ? target : browserStore(target);
  }

  /** 새것이 앞에 오는 목록 */
  async list(): Promise<Version[]> {
    return [...(await this.store.list())].sort((a, b) => b.savedAt - a.savedAt);
  }

  read(id: string): Promise<string> {
    return this.store.read(id);
  }

  /** 마지막 버전과 같으면 남기지 않고 false를 돌려준다. 이름을 붙였으면 같아도 남긴다. */
  save(html: string, name?: string): Promise<boolean> {
    const savedAt = Date.now();
    // 이어서 불러도 앞의 것을 남긴 다음 비교한다.
    const next = this.queue.then(async () => {
      if (!html) return false;
      if (!name) {
        const [latest] = await this.list();
        if (latest && (await this.read(latest.id)) === html) return false;
      }
      await this.store.add({ html, savedAt, ...(this.author && { author: this.author }), ...(name && { name }) });
      return true;
    });
    this.queue = next.catch(() => {});
    return next;
  }
}
