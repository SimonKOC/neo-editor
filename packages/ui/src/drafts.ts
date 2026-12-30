export interface AutosaveOptions {
  /** 문서와 사용자마다 달라야 한다. 예: `${userId}:post-15` */
  key: string;
  /** 입력을 멈춘 뒤 저장할 때까지의 시간(ms). 기본 1500 */
  delay?: number;
  /** 임시 저장본을 남겨 두는 날 수. 기본 7 */
  maxAgeDays?: number;
}

export interface Draft {
  html: string;
  savedAt: number;
}

interface Hooks {
  read: () => string;
  /** null이면 저장에 실패했다. */
  onSaved: (savedAt: number | null) => void;
  /** 복구할 수 있는 글이 생기거나 없어졌다. */
  onOffer: (draft: Draft | null) => void;
}

interface Entry {
  drafts: Draft[];
  expires: number;
}

/** 작성 중인 글을 이 브라우저에 보관한다. 이미지가 든 문서는 localStorage에 들어가지 않아 IndexedDB를 쓴다. */
export class DraftKeeper {
  private readonly key: string;
  private readonly delay: number;
  private readonly maxAge: number;
  private baseline: string;
  private own: Draft | null = null;
  /** 이전에 저장된 글. 사용자가 고를 때까지 새 글과 함께 보관한다. */
  private offers: Draft[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private queue: Promise<unknown>;
  private stopped = false;

  constructor(options: AutosaveOptions, private readonly hooks: Hooks) {
    this.key = options.key;
    this.delay = options.delay ?? 1500;
    this.maxAge = (options.maxAgeDays ?? 7) * 86_400_000;
    this.baseline = hooks.read();
    this.queue = this.load().catch(() => this.hooks.onSaved(null));
    document.addEventListener('visibilitychange', this.onHide);
    window.addEventListener('pagehide', this.onHide);
  }

  /** 사용자가 편집했다. */
  touch(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.save(), this.delay);
  }

  /** 다른 문서를 불러왔다. */
  loaded(): void {
    this.cancel();
    this.baseline = this.hooks.read();
    const before = this.offers.length;
    this.offers = this.offers.filter((draft) => draft.html !== this.baseline);
    if (this.offers.length === before) return;
    this.write();
    this.offer();
  }

  /** 복구할 글을 꺼낸다. 남은 이전 글은 버린다. */
  take(): Draft | null {
    const draft = this.offers[0] ?? null;
    this.offers = [];
    this.offer();
    return draft;
  }

  discard(): void {
    this.offers.shift();
    this.write();
    this.offer();
  }

  /** 서버에 저장했으므로 임시 저장본을 지운다. 그 사이에 더 쓴 내용은 다시 보관한다. */
  clear(saved = this.hooks.read()): Promise<void> {
    this.cancel();
    this.baseline = saved;
    this.own = null;
    this.offers = [];
    this.offer();
    if (this.hooks.read() !== saved) this.touch();
    return this.write();
  }

  destroy(): void {
    this.onHide(true);
    this.stopped = true;
    document.removeEventListener('visibilitychange', this.onHide);
    window.removeEventListener('pagehide', this.onHide);
  }

  private readonly onHide = (force: unknown) => {
    const hidden = force === true || (force as Event).type === 'pagehide' || document.visibilityState === 'hidden';
    if (!hidden || this.timer === undefined) return;
    this.save();
    // 페이지가 바로 닫히면 IndexedDB에 다 쓰지 못하므로, 곧바로 기록되는 곳에도 남긴다.
    try {
      if (this.own) localStorage.setItem(PREFIX + this.key, JSON.stringify(this.entry()));
    } catch {
      // 큰 문서는 들어가지 않는다. IndexedDB에 쓰는 것이 끝나기를 기대한다.
    }
  };

  private cancel(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  private save(): void {
    this.cancel();
    const html = this.hooks.read();
    this.own = html && html !== this.baseline ? { html, savedAt: Date.now() } : null;
    const { own } = this;
    void this.write().then(() => own && own === this.own && !this.stopped && this.hooks.onSaved(own.savedAt));
  }

  private offer(): void {
    if (!this.stopped) this.hooks.onOffer(this.offers[0] ?? null);
  }

  private async load(): Promise<void> {
    const now = Date.now();
    const entry = await access<Entry | undefined>('readwrite', (store) => {
      // 오래된 글은 다른 문서의 것도 함께 지운다.
      const all = store.openCursor();
      all.onsuccess = () => {
        const cursor = all.result;
        if (!cursor) return;
        if ((cursor.value as Entry).expires < now) cursor.delete();
        cursor.continue();
      };
      return store.get(this.key);
    });
    const latest = takeUrgent(this.key, now) ?? entry;
    if (this.stopped || !latest || latest.expires < now) return;
    this.offers = latest.drafts.filter((draft) => draft.html !== this.baseline);
    this.offer();
  }

  private entry(): Entry {
    const drafts = [...(this.own ? [this.own] : []), ...this.offers].slice(0, 2);
    return { drafts, expires: Date.now() + this.maxAge };
  }

  /** 저장 순서가 뒤바뀌지 않게 하나씩 처리한다. */
  private write(): Promise<void> {
    const next = this.queue.then(async () => {
      const entry = this.entry();
      await access('readwrite', (store) => (entry.drafts.length ? store.put(entry, this.key) : store.delete(this.key)));
      removeUrgent(this.key);
    });
    this.queue = next.catch(() => {
      if (!this.stopped) this.hooks.onSaved(null);
    });
    return next.then(() => {}, () => {
      this.own = null;
    });
  }
}

const STORE = 'drafts';
const PREFIX = 'neo-editor-draft:';

/** 페이지를 떠나며 급히 남긴 글. IndexedDB에 저장되면 지워지므로, 있으면 그것이 최신이다. */
function takeUrgent(key: string, now: number): Entry | null {
  let found: Entry | null = null;
  try {
    for (const name of Object.keys(localStorage)) {
      if (!name.startsWith(PREFIX)) continue;
      const entry = JSON.parse(localStorage.getItem(name)!) as Entry;
      if (entry.expires < now) localStorage.removeItem(name);
      else if (name === PREFIX + key) found = entry;
    }
  } catch {
    // 저장소를 막아 둔 브라우저
  }
  return found;
}

function removeUrgent(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    // 저장소를 막아 둔 브라우저
  }
}

/** 이 저장소의 값에는 expires가 있어야 한다. 지난 것은 임시 저장을 불러올 때 지운다. */
export async function access<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open('neo-editor', 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = run(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = tx.onerror = () => reject(tx.error ?? request.error);
    });
  } finally {
    db.close();
  }
}
