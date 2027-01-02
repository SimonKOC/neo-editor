import { exportDocx, importDocx } from '@neo-editor/docx';
import { importMarkdown } from '@neo-editor/markdown';
import { createOcr } from '@neo-editor/ocr';
import { NeoEditor, type EditorTab, type ToolbarItem } from '@neo-editor/ui';
import { getVersion } from '@tauri-apps/api/app';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { ask, showBusy } from './ask';
import { fromFile, toFile } from './document';

/** 탭이 저장될 파일. stamp는 마지막으로 읽거나 쓴 때의 파일 상태다. */
interface SavedFile {
  path: string;
  stamp: string | null;
}
const KEY = 'desktop';
const FILES = 'neo-editor-desktop:files';
const LOST = { images: '그림', shapes: '도형', notes: '각주', equations: '수식', diagrams: '도표' };
const files = new Map<string, SavedFile>(Object.entries(JSON.parse(localStorage.getItem(FILES) ?? '{}')));
const keepFiles = () => localStorage.setItem(FILES, JSON.stringify(Object.fromEntries(files)));

const fileName = (path: string) => path.split(/[\\/]/).pop()!;
const baseName = (path: string) => fileName(path).replace(/\.[^.]+$/, '');
const samePath = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
/** 파일 이름에 쓸 수 없는 글자를 바꾼다. */
const safeName = (title: string) => title.replace(/[\\/:*?"<>|]/g, '_').replace(/[. ]+$/, '') || '새 글';
const icon = (body: string) => `<svg viewBox="0 0 20 20">${body}</svg>`;

const tabs = await NeoEditor.createTabs('#editor', {
  key: KEY, // 갑자기 꺼져도 열었던 탭과 쓰던 글이 돌아온다
  confirmClose: (tab) => confirmClose(tab).catch(report),
  // 이미지는 올릴 서버가 없으므로 문서 안에 넣는다 (uploadImage 생략).
  editor: {
    // 전체 화면은 창 최대화와 겹치므로 뺀다.
    toolbar: ['custom:open', 'custom:save', '|', ...NeoEditor.defaultToolbar.filter((name) => name !== 'fullscreen')],
    customTools: {
      open: { label: '열기', title: '열기 (Ctrl+O)', icon: icon('<path d="M2.5 15.5v-11h5l1.5 2h7v2.5"/><path class="oe-i-accent" d="M2.5 15.5 5 9h13l-2.5 6.5z"/>'), run: () => void run('open') },
      save: { label: '저장', title: '저장 (Ctrl+S)', icon: icon('<path d="M3.5 3.5h10.5l2.5 2.5v10.5h-13z"/><path class="oe-i-accent" d="M6.5 3.5v4h6v-4M6 16.5v-5.5h8v5.5"/>'), run: () => void run('save') },
    },
    height: '100vh',
    heightIncludesToolbar: true,
    resizable: false,
    radius: 0,
    theme: 'auto',
    characterCount: true,
    ocr: createOcr({ files: '/ocr' }),
    pasteMarkdown: importMarkdown,
  },
});

function showTitle(): void {
  const { title } = tabs.getActive();
  document.title = title; // PDF로 저장할 때의 이름이 된다
  void invoke('set_title', { title: `${title} - Neo Editor` });
}

/** 저장했으면 true. 취소했거나 저장하지 못했으면 false */
async function save(id: string, asNew = false): Promise<boolean> {
  tabs.activate(id);
  const { title, html, editor } = tabs.getActive();
  if (editor.isUploading()) {
    await ask('이미지를 넣는 중입니다. 잠시 뒤에 다시 저장해 주세요.');
    return false;
  }
  let file = asNew ? undefined : files.get(id);
  if (!file) {
    const path = await pickSave(title, 'html');
    if (!path) return false;
    const other = tabs.getTabs().find((tab) => tab.id !== id && samePath(files.get(tab.id)?.path ?? '', path));
    if (other) {
      await ask(`'${fileName(path)}'은 다른 탭에 열려 있습니다. 다른 이름을 쓰거나 그 탭을 먼저 닫아 주세요.`);
      return false;
    }
    file = { path, stamp: null };
  }
  const { path } = file;
  const name = baseName(path);
  const data = new TextEncoder().encode(toFile(name, html));
  let stamp: string | null;
  try {
    stamp = await write(path, data, file.stamp);
  } catch (error) {
    if (error === 'not-allowed') return save(id, true); // 오래되어 잊은 파일이므로 다시 고르게 한다
    if (error !== 'changed') throw error;
    const answer = await ask(`'${fileName(path)}'을 연 뒤에 다른 프로그램이 고쳤습니다. 덮어쓰면 그 내용이 사라집니다.`, ['다른 이름으로 저장', '덮어쓰기', '취소']);
    if (answer === 0) return save(id, true);
    if (answer === 2) return false;
    stamp = await write(path, data, null);
  }
  files.set(id, { path, stamp });
  keepFiles();
  tabs.rename(id, name);
  tabs.markSaved(id, html);
  showTitle();
  await invoke('add_recent', { path });
  return true;
}

function write(path: string, data: Uint8Array, expected: string | null): Promise<string | null> {
  return invoke('write_file', data, { headers: { path: encodeURIComponent(path), ...(expected && { expected }) } });
}

async function pickSave(title: string, kind: 'html' | 'docx' | 'pdf'): Promise<string | null> {
  try {
    return await invoke<string | null>('pick_save', { name: safeName(title), kind });
  } catch (error) {
    if (error !== 'exists') throw error;
    await ask('같은 이름의 파일이 이미 있습니다. 다른 이름을 써 주세요.');
    return null;
  }
}

async function openFile(path: string): Promise<void> {
  const opened = tabs.getTabs().find(({ id }) => samePath(files.get(id)?.path ?? '', path));
  if (opened) return void tabs.activate(opened.id);
  let data: ArrayBuffer;
  let stamp: string | null;
  try {
    stamp = await invoke<string | null>('file_stamp', { path }); // 읽는 사이에 바뀌면 저장할 때 알 수 있게 먼저 확인한다
    data = await invoke<ArrayBuffer>('read_file', { path });
  } catch (error) {
    if (error !== 'not-found') throw error;
    await invoke('remove_recent', { path });
    await ask(`파일을 찾을 수 없습니다. 옮기거나 지웠을 수 있습니다.\n${path}`);
    return;
  }
  const kind = path.split('.').pop()!.toLowerCase();
  const notes: string[] = [];
  let html: string;
  let isOurs = false;
  if (kind === 'docx' || kind === 'md' || kind === 'markdown') {
    const file = new File([data], fileName(path));
    const result = await (kind === 'docx' ? importDocx(file) : importMarkdown(file));
    html = result.html;
    const lost = Object.entries(result.lost).filter(([, count]) => count).map(([name, count]) => `${LOST[name as keyof typeof LOST]} ${count}개`);
    if (lost.length) notes.push(`옮기지 못한 항목이 있습니다: ${lost.join(', ')}`);
  } else {
    ({ html, isOurs } = fromFile(data));
    if (!isOurs) notes.push('다른 프로그램이 만든 HTML이라 모양이 다르거나 빠진 내용이 있을 수 있습니다. 저장할 때는 원본을 두고 새 파일로 저장합니다.');
  }
  const before = tabs.getActive();
  const tab = tabs.open({ title: baseName(path), html });
  if (!tab) return void (await ask('탭을 더 열 수 없습니다. 쓰지 않는 탭을 닫아 주세요.'));
  // 우리 파일만 그 자리에 저장한다. 나머지는 원본을 지키도록 처음 저장할 때 이름을 묻는다.
  if (isOurs) {
    files.set(tab.id, { path, stamp });
    keepFiles();
  }
  if (!before.html && !before.isDirty && !files.has(before.id)) tabs.close(before.id); // 켤 때 나온 빈 글
  await invoke('add_recent', { path });
  if (notes.length) await ask(notes.join('\n'));
}

async function exportWord(): Promise<void> {
  const { title, editor } = tabs.getActive();
  const path = await pickSave(title, 'docx');
  if (!path) return;
  const blob = await exportDocx(editor.getHTML({ changes: 'accept', comments: 'remove' }));
  await write(path, new Uint8Array(await blob.arrayBuffer()), null);
}

/** 인쇄 창과 달리 묻지 않고 A4 PDF를 만든다. */
async function exportPdf(): Promise<void> {
  showTitle(); // 탭의 이름을 바꿨을 수 있다
  const { title, editor } = tabs.getActive();
  const path = await pickSave(title, 'pdf');
  if (!path) return;
  document.body.classList.add('busy');
  try {
    await invoke('save_pdf', new TextEncoder().encode(editor.getPrintHTML()), { headers: { path: encodeURIComponent(path) } });
  } finally {
    document.body.classList.remove('busy');
  }
}

/** 메뉴에서는 브라우저가 파일 창을 막으므로 앱의 창으로 고른다. */
async function insertImages(): Promise<void> {
  const { editor } = tabs.getActive();
  editor.setView('edit');
  const paths = await invoke<string[]>('pick_open', { kind: 'image' });
  const types: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg' };
  const images = await Promise.all(
    paths.map(async (path) => {
      const extension = path.split('.').pop()!.toLowerCase();
      return new File([await invoke<ArrayBuffer>('read_file', { path })], fileName(path), { type: types[extension] ?? `image/${extension}` });
    }),
  );
  if (images.length) await editor.core.insertImages(images);
  editor.focus();
}

function moveTab(step: number): void {
  const all = tabs.getTabs();
  const at = all.findIndex(({ id }) => id === tabs.getActive().id);
  tabs.activate(all[(at + step + all.length) % all.length].id);
}

const ZOOM = 'neo-editor-desktop:zoom';
let zoom = Number(localStorage.getItem(ZOOM)) || 1;
function setZoom(next: number): Promise<void> {
  zoom = Math.min(3, Math.max(0.5, Math.round(next * 10) / 10));
  localStorage.setItem(ZOOM, String(zoom));
  return invoke('set_zoom', { factor: zoom });
}

async function confirmClose({ id, title }: EditorTab): Promise<boolean> {
  tabs.activate(id);
  const answer = await ask(`'${title}'의 바뀐 내용을 저장할까요?`, ['저장', '저장 안 함', '취소']);
  return answer === 0 ? save(id) : answer === 1;
}

/** 저장하지 않은 글을 하나씩 묻는다. 취소하면 false */
async function confirmAll(): Promise<boolean> {
  for (const { id } of tabs.getTabs()) {
    const tab = tabs.getTabs().find((item) => item.id === id)!;
    if (tab.isDirty && !(await confirmClose(tab))) return false;
  }
  return true;
}

/** 켤 때는 새 버전이 있을 때만 알리고, 메뉴에서 고르면 결과를 늘 알린다. */
async function checkUpdate(isQuiet: boolean): Promise<void> {
  let version: string | null;
  try {
    version = await invoke<string | null>('check_update');
  } catch (error) {
    console.warn(error);
    if (!isQuiet) await ask('업데이트를 확인하지 못했습니다. 인터넷 연결을 확인하고 잠시 뒤에 다시 해 주세요.');
    return;
  }
  if (!version) return void (!isQuiet && (await ask('지금 쓰는 버전이 가장 새 버전입니다.')));
  if (isQuiet) whenFree(`update:${version}`);
  else await update(version);
}

async function update(version: string): Promise<void> {
  const answer = await ask(`새 버전 ${version}이 나왔습니다. 지금 설치할까요?\n설치하는 동안 Neo Editor가 꺼졌다가 다시 켜집니다. 열어 둔 탭은 그대로 돌아옵니다.`, ['설치', '나중에'], { focus: 1 });
  if (answer !== 0 || !(await confirmAll())) return;
  const close = showBusy('새 버전을 받아 설치하는 중입니다. 잠시 기다려 주세요.');
  try {
    await new Promise((done) => setTimeout(done, 1500)); // 탭을 브라우저 저장소에 남기는 1초를 기다린다
    await invoke('install_update');
  } finally {
    close();
  }
}

async function showLicenses(): Promise<void> {
  const response = await fetch('/licenses.txt');
  const detail = Object.assign(document.createElement('pre'), { tabIndex: 0, textContent: await response.text() });
  await ask('Neo Editor와, 여기에 든 오픈소스의 라이선스입니다.', ['닫기'], { detail });
}

async function showAbout(): Promise<void> {
  await ask(`Neo Editor ${await getVersion()}\nCopyright (c) 2026 Neo Editor contributors\n\nMIT 라이선스로 누구나 제한 없이 쓸 수 있습니다. 보증은 없습니다.\nhttps://github.com/SimonKOC/neo-editor`);
}

async function exit(): Promise<void> {
  if (!(await confirmAll())) return;
  // 다음에는 빈 글로 시작한다. 여기까지 오지 못하고 꺼졌을 때만 탭이 돌아온다.
  for (const { id } of tabs.getTabs()) tabs.close(id);
  tabs.destroy();
  // 브라우저 저장소에 다 남길 때까지 기다린다.
  for (let i = 0; i < 30 && localStorage.getItem(`neo-editor-tabs:${KEY}`); i++) await new Promise((done) => setTimeout(done, 50));
  await invoke('close_window');
}

const commands: Record<string, () => unknown> = {
  new: async () => tabs.open() ?? ask('탭을 더 열 수 없습니다. 쓰지 않는 탭을 닫아 주세요.'),
  open: async () => {
    for (const path of await invoke<string[]>('pick_open', { kind: 'document' })) await openFile(path);
  },
  save: () => save(tabs.getActive().id),
  'save-as': () => save(tabs.getActive().id, true),
  'export-docx': exportWord,
  'close-tab': async () => {
    const tab = tabs.getActive();
    if (!tab.isDirty || (await confirmClose(tab))) tabs.close(tab.id);
  },
  'export-pdf': exportPdf,
  print: () => {
    showTitle();
    return tabs.getActive().editor.print();
  },
  waiting: async () => {
    for (const path of await invoke<string[]>('take_waiting')) await openFile(path);
  },
  image: insertImages,
  'view-edit': () => tabs.getActive().editor.setView('edit'),
  'view-source': () => tabs.getActive().editor.setView('source'),
  'view-preview': () => tabs.getActive().editor.setView('preview'),
  toolbar: () => {
    const { editor } = tabs.getActive();
    editor.setToolbarCollapsed(!editor.isToolbarCollapsed());
  },
  'zoom-in': () => setZoom(zoom + 0.1),
  'zoom-out': () => setZoom(zoom - 0.1),
  'zoom-reset': () => setZoom(1),
  'next-tab': () => moveTab(1),
  'previous-tab': () => moveTab(-1),
  update: () => checkUpdate(false),
  licenses: showLicenses,
  about: showAbout,
  exit,
};
let isBusy = false;
const isBlocked = () => isBusy || !!document.querySelector('dialog[open]');

/** 창이 떠 있는 동안 다시 누른 것은 무시한다. */
async function run(name: string): Promise<void> {
  if (isBlocked()) return;
  isBusy = true;
  try {
    if (name.startsWith('recent:')) await openFile(name.slice(7));
    else if (name.startsWith('update:')) await update(name.slice(7));
    else if (name.startsWith('tool:')) tabs.getActive().editor.useTool(name.slice(5) as ToolbarItem);
    else await commands[name]?.();
  } catch (error) {
    await report(error);
  } finally {
    isBusy = false;
  }
}

/** 묻는 창이 떠 있으면 닫힌 뒤에 한다. 탐색기에서 연 파일처럼 잊으면 안 되는 일에 쓴다. */
function whenFree(name: string): void {
  if (isBlocked()) setTimeout(() => whenFree(name), 300);
  else void run(name);
}

async function report(error: unknown): Promise<false> {
  console.error(error);
  await ask(`하지 못했습니다.\n${error instanceof Error ? error.message : error}`);
  return false;
}

const SHORTCUTS: Record<string, string> = {
  'Ctrl+KeyN': 'new', 'Ctrl+KeyO': 'open', 'Ctrl+KeyS': 'save', 'Ctrl+KeyW': 'close-tab', 'Ctrl+KeyP': 'print', F12: 'save-as',
  'Ctrl+Tab': 'next-tab', 'Ctrl+Shift+Tab': 'previous-tab',
  'Ctrl+Equal': 'zoom-in', 'Ctrl+Shift+Equal': 'zoom-in', 'Ctrl+NumpadAdd': 'zoom-in', 'Ctrl+Minus': 'zoom-out', 'Ctrl+NumpadSubtract': 'zoom-out', 'Ctrl+Digit0': 'zoom-reset', 'Ctrl+Numpad0': 'zoom-reset',
};
/** 본문에서만 쓰는 단축키. 주소를 적는 칸 등에서는 동작하지 않는다. */
const TEXT_SHORTCUTS: Record<string, string> = {
  'Ctrl+KeyK': 'tool:link', 'Ctrl+KeyL': 'tool:alignLeft', 'Ctrl+KeyE': 'tool:alignCenter', 'Ctrl+KeyR': 'tool:alignRight', 'Ctrl+KeyJ': 'tool:alignJustify',
};
function onKeyDown(event: KeyboardEvent): void {
  if (event.altKey || event.metaKey) return;
  const key = `${event.ctrlKey ? 'Ctrl+' : ''}${event.shiftKey ? 'Shift+' : ''}${event.code}`;
  const isText = (event.target as Element).closest?.('.ProseMirror');
  const name = SHORTCUTS[key] ?? (isText ? TEXT_SHORTCUTS[key] : undefined);
  if (!name) return;
  event.preventDefault();
  event.stopPropagation();
  if (!event.repeat || name.startsWith('zoom')) void run(name);
}
window.addEventListener('keydown', onKeyDown, true);
// 미리보기는 따로 된 문서라 거기서 누른 키는 여기까지 오지 않는다.
document.addEventListener(
  'load',
  ({ target }) => {
    if (target instanceof HTMLIFrameElement && target.matches('.oe-preview')) target.contentWindow?.addEventListener('keydown', onKeyDown, true);
  },
  true,
);
tabs.on('activate', showTitle);
tabs.on('close', ({ id }) => {
  files.delete(id);
  keepFiles();
});
const open = new Set(tabs.getTabs().map(({ id }) => id));
for (const id of files.keys()) if (!open.has(id)) files.delete(id);
keepFiles();
showTitle();
if (zoom !== 1) void setZoom(zoom);
await listen<string>('menu', ({ payload }) => (payload === 'waiting' ? whenFree(payload) : void run(payload)));
await invoke('ask_before_close');
tabs.getActive().editor.focus();
whenFree('waiting');
void checkUpdate(true);
