import type { Template } from './templates';

/** 사용자가 추가한 템플릿을 직접 저장할 때 준다. 실패하면 이유를 메시지로 담은 오류를 던진다. */
export interface TemplateStore {
  /** 새것이 앞에 오는 목록 */
  load: () => Promise<Template[]>;
  add: (template: Template) => Promise<unknown>;
  remove: (name: string) => Promise<unknown>;
}
export interface UserTemplatesOptions {
  /** 이 브라우저에 저장할 때의 이름. 한 브라우저를 여러 사용자가 쓰면 사용자마다 다르게 준다. */
  key: string;
}

const PREFIX = 'neo-editor-templates:';
/** 서버에서 온 값이나 저장된 값에서 템플릿만 고른다. */
const readList = (value: unknown): Template[] => (Array.isArray(value) ? value.filter(isTemplate) : []);
const isTemplate = (value: any): value is Template => typeof value?.name === 'string' && typeof value.html === 'string';

function browserStore(name: string): TemplateStore {
  const key = PREFIX + name;
  // 다른 탭에서 바꿨을 수 있어 그때마다 읽는다
  const load = async () => {
    try {
      return readList(JSON.parse(localStorage.getItem(key) ?? '[]'));
    } catch {
      return []; // 저장소를 막아 둔 브라우저이거나 읽을 수 없는 값
    }
  };
  const save = (items: Template[]) => (items.length ? localStorage.setItem(key, JSON.stringify(items)) : localStorage.removeItem(key));
  return {
    load,
    add: async ({ name, html }) => save([{ name, html }, ...(await load())]),
    remove: async (removed) => save((await load()).filter((item) => item.name !== removed)),
  };
}

/** 요청과 응답은 doc/06-manual.md의 "템플릿 저장"에 있다. */
function serverStore(address: string): TemplateStore {
  const request = async (init?: RequestInit, query = '') => {
    const response = await fetch(address + (query && (address.includes('?') ? '&' : '?') + query), init);
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(typeof result?.message === 'string' ? result.message : `HTTP ${response.status}`);
    return result;
  };
  return {
    load: async () => readList((await request())?.templates),
    add: ({ name, html }) => request({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, html }) }),
    remove: (name) => request({ method: 'DELETE' }, `name=${encodeURIComponent(name)}`),
  };
}

export function createTemplateStore(target: string | UserTemplatesOptions | TemplateStore = { key: 'default' }): TemplateStore {
  if (typeof target === 'string') return serverStore(target);
  return 'load' in target ? target : browserStore(target.key);
}
