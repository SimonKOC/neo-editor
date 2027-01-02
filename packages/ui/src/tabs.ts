import { access } from './drafts';
import { format, MESSAGES, type Language, type Messages } from './i18n';
import { drawIcon, ICONS } from './icons';
import type { NeoEditor, NeoEditorOptions } from './index';

/** 탭마다 만드는 에디터의 옵션. 본문과 임시 저장은 탭이 맡는다. */
export type TabEditorOptions = Omit<NeoEditorOptions, 'content' | 'autosave' | 'collaboration' | 'language' | 'documentTabs'>;

export interface TabDocument {
  /** 서버의 글 번호처럼 글을 구분하는 값. 생략하면 새로 만든다. */
  id?: string;
  title?: string;
  html?: string;
}
export interface EditorTab {
  id: string;
  title: string;
  html: string;
  /** 저장하지 않은 내용이 있다. */
  isDirty: boolean;
}
export interface EditorTabsOptions {
  /** 모든 탭에 줄 에디터 옵션. 탭마다 다르게 하려면 함수를 준다. */
  editor?: TabEditorOptions | ((tab: { id: string; title: string }) => TabEditorOptions);
  /** 처음에 열 글. key로 돌아온 탭이 있으면 쓰지 않는다. */
  documents?: readonly TabDocument[];
  /** 열어 둔 탭과 쓰던 글을 이 브라우저에 남겨 새로고침해도 돌아오게 한다. 사용자마다 달라야 한다. */
  key?: string;
  /** 열 수 있는 탭의 수. 기본 20 */
  max?: number;
  /** 저장하지 않은 탭을 사용자가 닫을 때 기본 안내 대신 부른다. true면 닫는다. close()는 부르지 않는다. */
  confirmClose?: (tab: EditorTab) => boolean | Promise<boolean>;
  language?: Language;
}
/** NeoEditor.create()의 documentTabs 옵션. 처음 글은 닫을 수 없는 첫 탭이 된다. */
export interface DocumentTabsOptions extends Omit<EditorTabsOptions, 'documents' | 'language'> {
  /** 처음 글의 탭 이름 */
  title?: string;
}
/** open은 툴바의 탭 추가 버튼이 부른다. 더 열 수 없으면 false */
type MakeEditor = (element: HTMLElement, options: NeoEditorOptions, open: () => boolean) => NeoEditor;

/** change는 글, 이름, 순서가 바뀌었을 때 발생한다. */
export type TabsEvent = 'add' | 'activate' | 'change' | 'close';

interface Tab {
  id: string;
  title: string;
  /** 마지막으로 읽은 글 */
  html: string;
  /** 마지막으로 저장한 글. 새로고침 전에 고친 글이면 알 수 없어 null */
  saved: string | null;
  isDirty: boolean;
  /** 처음부터 있던 에디터. 닫거나 옮길 수 없고, 글을 남기는 일은 사이트가 맡는다. */
  isPinned: boolean;
  editor: NeoEditor | null;
  mount: HTMLElement;
  element: HTMLElement;
  label: HTMLElement;
}
interface StoredList {
  expires: number;
  active: string;
  items: { id: string; title: string; isDirty: boolean }[];
}
interface StoredText {
  expires: number;
  html: string;
}

const MAX_AGE = 30 * 86_400_000;
const MAX_TITLE = 60;
const URGENT = 'neo-editor-tabs:';
/** 끌어서 바꾼 크기는 모든 탭이 함께 쓴다. */
const SIZES = ['--oe-width', '--oe-left', '--oe-body-height', '--oe-whole-height'];
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** 여러 글을 탭으로 열어 둔다. 탭마다 에디터가 따로 있어 실행 취소와 커서도 따로 남는다. */
export class EditorTabs {
  private readonly t: Messages;
  private readonly container = document.createElement('div');
  /** 보고 있는 에디터 안에 넣어 디자인과 전체 화면을 따르게 한다. */
  private readonly bar = document.createElement('div');
  private readonly list = document.createElement('div');
  private readonly state = document.createElement('span');
  private readonly addButton = document.createElement('button');
  private readonly handlers = new Map<TabsEvent, Set<(tab: EditorTab) => void>>();
  private tabs: Tab[] = [];
  private active: Tab | null = null;
  private closeAsk = () => {};
  /** confirmClose의 답을 기다리는 중 */
  private isConfirming = false;
  /** 아직 이 브라우저에 남기지 않은 글 */
  private readonly pending = new Set<string>();
  private readonly removed = new Set<string>();
  /** 기록하는 중인 글. 끝나기 전에 페이지가 닫히면 사라질 수 있다. */
  private readonly writing = new Set<readonly string[]>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private queue: Promise<unknown> = Promise.resolve();
  private canStore = false;
  private releaseLock = () => {};
  private destroyed = false;

  /** NeoEditor.createTabs()로 만든다. */
  static async create(target: string | HTMLElement, options: EditorTabsOptions, make: MakeEditor): Promise<EditorTabs> {
    const element = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
    if (!element || element instanceof HTMLTextAreaElement) throw new Error(`NeoEditor: element not found: ${target}`);
    const tabs = new EditorTabs(options, make);
    element.append(tabs.container);
    await tabs.load();
    return tabs;
  }

  /** 이미 있는 에디터에 탭을 붙인다. 다른 글을 열기 전에는 탭 줄이 보이지 않는다. */
  static attach(editor: NeoEditor, options: DocumentTabsOptions & { language?: Language }, make: MakeEditor): EditorTabs {
    const tabs = new EditorTabs(options, make);
    const root = rootOf(editor);
    root.after(tabs.container);
    const tab = tabs.insert({ id: 'main', title: options.title ?? tabs.t.docMain, html: editor.getHTML() }, false, editor);
    tabs.active = tab;
    tabs.watch(tab);
    tabs.draw(tab);
    root.prepend(tabs.bar);
    void tabs.load();
    return tabs;
  }

  private constructor(private readonly options: EditorTabsOptions, private readonly make: MakeEditor) {
    this.t = MESSAGES[options.language ?? 'ko'] ?? MESSAGES.ko;
    this.container.className = 'oe-doc-container';
    this.bar.className = 'oe-docs oe-bar';
    this.list.className = 'oe-doc-list';
    this.list.setAttribute('role', 'tablist');
    this.list.setAttribute('aria-label', this.t.docs);
    this.list.onkeydown = this.onKeyDown;
    this.state.className = 'oe-doc-state';
    this.state.setAttribute('role', 'status');
    Object.assign(this.addButton, { type: 'button', className: 'oe-btn oe-doc-add', title: this.t.docAdd });
    this.addButton.setAttribute('aria-label', this.t.docAdd);
    this.addButton.append(drawIcon(ICONS.add));
    this.addButton.onclick = () => this.open();
    this.bar.append(this.list, this.addButton, this.state);
    document.addEventListener('visibilitychange', this.onHide);
    window.addEventListener('pagehide', this.onHide);
  }

  /** 열린 탭을 순서대로 돌려준다. */
  getTabs(): EditorTab[] {
    return this.tabs.map((tab) => this.describe(tab));
  }

  /** 지금 보고 있는 탭과 그 에디터 */
  getActive(): EditorTab & { editor: NeoEditor } {
    return { ...this.describe(this.active!), editor: this.active!.editor! };
  }

  /** 글을 새 탭으로 연다. 같은 id의 탭이 있으면 쓰던 글을 두고 그 탭으로 간다. 더 열 수 없으면 null */
  open(document: TabDocument = {}): EditorTab | null {
    const opened = this.tabs.find(({ id }) => id === document.id);
    if (!opened && this.tabs.length >= this.max()) return null;
    const tab = opened ?? this.insert(document);
    this.show(tab);
    if (!opened) this.emit('add', tab);
    this.schedule();
    return this.describe(tab);
  }

  /** 그 탭을 보여준다. */
  activate(id: string): boolean {
    const tab = this.find(id);
    if (tab) this.show(tab);
    return !!tab;
  }

  rename(id: string, title: string): void {
    const tab = this.find(id);
    const next = title.trim().slice(0, MAX_TITLE);
    if (!tab || !next || next === tab.title) return;
    tab.title = next;
    this.draw(tab);
    this.schedule();
    this.emit('change', tab);
  }

  /** 서버에 저장한 뒤 부른다. 저장한 HTML을 주면, 저장하는 동안 더 쓴 내용은 저장하지 않은 것으로 남는다. */
  markSaved(id = this.active!.id, savedHTML?: string): void {
    const tab = this.find(id);
    if (!tab) return;
    this.read(tab);
    tab.saved = savedHTML ?? tab.html;
    this.setDirty(tab, tab.html !== tab.saved);
    this.schedule();
  }

  hasUnsaved(): boolean {
    this.tabs.forEach((tab) => this.read(tab));
    return this.tabs.some((tab) => tab.isDirty);
  }

  /** @internal 처음 에디터에 setHTML()로 글을 불러왔다. 저장한 글로 본다. */
  markLoaded(): void {
    const tab = this.tabs.find(({ isPinned }) => isPinned);
    if (!tab) return;
    tab.html = tab.saved = tab.editor!.getHTML();
    this.setDirty(tab, false);
  }

  /** 묻지 않고 닫는다. 마지막 탭을 닫으면 빈 탭이 새로 열린다. documentTabs의 처음 글은 닫을 수 없다. */
  close(id: string): void {
    const tab = this.find(id);
    if (!tab || tab.isPinned) return;
    this.closeAsk();
    const closed = this.describe(tab);
    const at = this.tabs.indexOf(tab);
    this.tabs.splice(at, 1);
    if (!this.tabs.length) this.insert({});
    // 에디터를 없애기 전에 탭 줄을 다른 에디터로 옮긴다.
    if (this.active === tab) this.show(this.tabs[Math.min(at, this.tabs.length - 1)]);
    tab.element.remove();
    tab.editor?.destroy();
    tab.mount.remove();
    this.pending.delete(id);
    this.removed.add(id);
    this.addButton.disabled = false;
    this.showBar();
    this.schedule();
    this.handlers.get('close')?.forEach((handler) => handler(closed));
  }

  /** 반환된 함수를 부르면 해제된다. */
  on(event: TabsEvent, handler: (tab: EditorTab) => void): () => void {
    const all = this.handlers.get(event) ?? new Set();
    this.handlers.set(event, all.add(handler));
    return () => void all.delete(handler);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.closeAsk();
    this.onHide(true);
    this.destroyed = true;
    clearTimeout(this.timer);
    document.removeEventListener('visibilitychange', this.onHide);
    window.removeEventListener('pagehide', this.onHide);
    void this.queue.finally(() => this.releaseLock());
    this.bar.remove();
    for (const { isPinned, editor, mount } of this.tabs) {
      if (isPinned) mount.hidden = false;
      else editor?.destroy();
    }
    this.container.remove();
  }

  private max(): number {
    return Math.max(1, this.options.max ?? 20);
  }

  private find(id: string): Tab | undefined {
    return this.tabs.find((tab) => tab.id === id);
  }

  private describe(tab: Tab): EditorTab {
    this.read(tab);
    return { id: tab.id, title: tab.title, html: tab.html, isDirty: tab.isDirty };
  }

  private emit(event: TabsEvent, tab: Tab): void {
    if (this.handlers.get(event)?.size) this.handlers.get(event)!.forEach((handler) => handler(this.describe(tab)));
  }

  /** 에디터의 지금 글을 읽는다. 바뀌었으면 남길 목록에 넣는다. */
  private read(tab: Tab): void {
    if (!tab.editor) return;
    const html = tab.editor.getHTML();
    if (html !== tab.html) {
      tab.html = html;
      if (!tab.isPinned) this.pending.add(tab.id);
    }
    this.setDirty(tab, html !== tab.saved);
  }

  private setDirty(tab: Tab, isDirty: boolean): void {
    if (tab.isDirty === isDirty) return;
    tab.isDirty = isDirty;
    this.draw(tab);
  }

  /** 처음 글만 있으면 탭 줄을 숨긴다. */
  private showBar(): void {
    this.bar.hidden = this.tabs.length === 1 && this.tabs[0].isPinned;
  }

  private newTitle(): string {
    for (let n = 1; ; n++) {
      const title = n === 1 ? this.t.docNew : `${this.t.docNew} ${n}`;
      if (!this.tabs.some((tab) => tab.title === title)) return title;
    }
  }

  private insert({ id = newId(), title, html = '' }: TabDocument, isDirty = false, pinned: NeoEditor | null = null): Tab {
    const element = document.createElement('div');
    const label = document.createElement('span');
    const dot = document.createElement('span');
    const close = document.createElement('span');
    const tab: Tab = { id, title: title?.trim().slice(0, MAX_TITLE) || this.newTitle(), html, saved: isDirty ? null : html, isDirty, isPinned: !!pinned, editor: pinned, mount: pinned ? rootOf(pinned) : document.createElement('div'), element, label };
    element.className = 'oe-doc';
    element.setAttribute('role', 'tab');
    label.className = 'oe-doc-title';
    dot.className = 'oe-doc-dot';
    // 탭 안에는 버튼을 둘 수 없다. 키보드에서는 Delete로 닫는다.
    close.className = 'oe-doc-close';
    close.title = this.t.docClose;
    close.setAttribute('aria-hidden', 'true');
    close.append(drawIcon(ICONS.close));
    element.append(label, dot);
    if (pinned) element.classList.add('oe-doc-pinned');
    else element.append(close);
    element.onclick = (event) => {
      if (close.contains(event.target as Node)) this.askClose(tab);
      else if (!element.querySelector('input') && tab !== this.active) this.show(tab);
    };
    element.onauxclick = (event) => {
      if (event.button === 1) this.askClose(tab);
    };
    element.onmousedown = (event) => {
      if (event.button === 1) event.preventDefault(); // 가운데 버튼으로 스크롤되지 않게 한다
    };
    element.ondblclick = (event) => {
      if (!close.contains(event.target as Node)) this.edit(tab);
    };
    element.onpointerdown = (event) => this.drag(event, tab);
    if (!pinned) {
      tab.mount.hidden = true;
      this.container.append(tab.mount);
      this.pending.add(id);
    }
    this.list.append(element);
    this.tabs.push(tab);
    this.removed.delete(id);
    this.showBar();
    this.addButton.disabled = this.tabs.length >= this.max();
    this.draw(tab);
    return tab;
  }

  private draw(tab: Tab): void {
    if (!tab.element.querySelector('input')) tab.label.textContent = tab.title;
    tab.element.title = tab.title;
    tab.element.setAttribute('aria-label', tab.isDirty ? format(this.t.docUnsaved, tab.title) : tab.title);
    tab.element.setAttribute('aria-selected', String(tab === this.active));
    tab.element.tabIndex = tab === this.active ? 0 : -1;
    tab.element.classList.toggle('oe-doc-dirty', tab.isDirty);
  }

  /** 탭을 처음 볼 때 에디터를 만든다. */
  private show(tab: Tab, focus = true): void {
    const before = this.active;
    if (before !== tab) {
      this.closeAsk();
      if (before) this.read(before);
      const isFullscreen = !!before?.editor?.isFullscreen();
      before?.editor?.setFullscreen(false);
      this.active = tab;
      tab.mount.hidden = false;
      if (!tab.editor) this.build(tab);
      const root = rootOf(tab.editor!);
      if (before?.editor) {
        const from = rootOf(before.editor);
        for (const name of SIZES) root.style.setProperty(name, from.style.getPropertyValue(name));
        root.classList.toggle('oe-fixed', from.classList.contains('oe-fixed'));
        tab.editor!.setToolbarCollapsed(before.editor.isToolbarCollapsed());
      }
      root.prepend(this.bar);
      tab.editor!.setFullscreen(isFullscreen);
      if (before) {
        before.mount.hidden = true;
        this.draw(before);
      }
      this.draw(tab);
      tab.element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      this.schedule();
      this.emit('activate', tab);
    }
    if (focus) tab.editor!.focus();
  }

  private build(tab: Tab): void {
    const { editor = {}, language } = this.options;
    const options: NeoEditorOptions = { ...(typeof editor === 'function' ? editor({ id: tab.id, title: tab.title }) : editor), language, content: tab.html };
    delete options.autosave; // 탭이 모두 같은 이름으로 남겨 서로 덮어쓰게 된다
    delete options.collaboration;
    delete options.documentTabs;
    tab.editor = this.make(tab.mount, options, () => !!this.open());
    // 에디터가 정리한 글을 기준으로 삼아야 고치지 않은 글을 고친 것으로 보지 않는다.
    tab.html = tab.editor.getHTML();
    if (!tab.isDirty) tab.saved = tab.html;
    this.watch(tab);
  }

  private watch(tab: Tab): void {
    tab.editor!.on('change', () => {
      this.setDirty(tab, true); // 되돌려서 저장한 글과 같아졌는지는 잠시 뒤에 확인한다
      if (!tab.isPinned) this.pending.add(tab.id);
      // 탭을 쓰지 않는 동안에는 긴 글을 거듭 읽지 않는다.
      if (!this.bar.hidden) this.schedule();
      this.emit('change', tab);
    });
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    const tab = this.tabs.find(({ element }) => element === event.target);
    if (!tab) return;
    const at = this.tabs.indexOf(tab);
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step && event.altKey && event.shiftKey) this.move(tab, at + step);
    else if (event.ctrlKey || event.altKey || event.metaKey) return;
    else if (step || event.key === 'Home' || event.key === 'End') {
      const next = step ? at + step + this.tabs.length : event.key === 'Home' ? 0 : this.tabs.length - 1;
      this.show(this.tabs[next % this.tabs.length], false);
    } else if (event.key === 'F2') {
      event.preventDefault();
      return this.edit(tab);
    } else if (event.key === 'Delete') {
      event.preventDefault();
      return this.askClose(tab);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      return this.show(tab);
    } else return;
    event.preventDefault();
    this.active!.element.focus();
  };

  private move(tab: Tab, to: number): void {
    const from = this.tabs.indexOf(tab);
    if (to < 0 || to >= this.tabs.length || to === from || tab.isPinned || this.tabs[to].isPinned) return;
    this.tabs.splice(from, 1);
    this.tabs.splice(to, 0, tab);
    const next = this.tabs[to + 1];
    if (next) next.element.before(tab.element);
    else this.list.append(tab.element);
    this.schedule();
    this.emit('change', tab);
  }

  /** 마우스로 끌어 순서를 바꾼다. 손가락으로 끌면 탭 줄이 옆으로 밀린다. */
  private drag(event: PointerEvent, tab: Tab): void {
    if (event.button !== 0 || event.pointerType === 'touch' || tab.isPinned || tab.element.querySelector('input')) return;
    const start = event.clientX;
    let isDragging = false;
    const onMove = ({ clientX: x }: PointerEvent) => {
      if (!isDragging && Math.abs(x - start) < 6) return;
      isDragging = true;
      tab.element.classList.add('oe-doc-dragging');
      const { width } = tab.element.getBoundingClientRect();
      const at = this.tabs.indexOf(tab);
      const [before, after] = [this.tabs[at - 1], this.tabs[at + 1]].map((other) => other?.element.getBoundingClientRect());
      // 너비가 다른 탭과 자리를 바꾼 뒤에 곧바로 되돌아오지 않게 한다.
      if (before && x < Math.min(before.left + before.width / 2, before.left + width)) this.move(tab, at - 1);
      else if (after && x > Math.max(after.left + after.width / 2, after.right - width)) this.move(tab, at + 1);
    };
    const onEnd = () => {
      tab.element.classList.remove('oe-doc-dragging');
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onEnd);
      document.removeEventListener('pointercancel', onEnd);
    };
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onEnd);
    document.addEventListener('pointercancel', onEnd);
  }

  private edit(tab: Tab): void {
    if (tab.element.querySelector('input')) return;
    const input = document.createElement('input');
    Object.assign(input, { type: 'text', value: tab.title, maxLength: MAX_TITLE });
    input.setAttribute('aria-label', this.t.docName);
    input.style.width = `${Math.max(90, tab.label.offsetWidth + 16)}px`;
    let isDone = false;
    const finish = (apply: boolean, focus: boolean) => {
      if (isDone) return;
      isDone = true;
      const { value } = input;
      input.remove();
      this.draw(tab);
      if (apply) this.rename(tab.id, value);
      if (focus) tab.element.focus();
    };
    input.onkeydown = (event) => {
      event.stopPropagation();
      if (event.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return;
      event.preventDefault(); // 편집기를 감싼 폼이 전송되지 않게 한다
      finish(event.key === 'Enter', true);
    };
    input.onblur = () => finish(true, false);
    tab.label.replaceChildren(input);
    input.focus();
    input.select();
  }

  /** 저장하지 않은 글이면 한 번 묻고 닫는다. */
  private askClose(tab: Tab): void {
    if (tab.isPinned) return;
    this.closeAsk();
    this.read(tab);
    if (!tab.isDirty || !tab.html) {
      const hadFocus = this.bar.contains(document.activeElement);
      this.close(tab.id);
      if (hadFocus) this.focusActive();
      return;
    }
    if (this.options.confirmClose) return void this.confirmClose(tab);
    const ask = document.createElement('div');
    ask.className = 'oe-panel oe-doc-ask';
    ask.setAttribute('role', 'alertdialog');
    const text = document.createElement('p');
    text.textContent = format(this.t.docCloseAsk, tab.title);
    ask.setAttribute('aria-label', text.textContent);
    const button = (label: string, className: string, run: () => void) => {
      const el = Object.assign(document.createElement('button'), { type: 'button', className: `oe-btn ${className}`, textContent: label });
      el.onclick = run;
      return el;
    };
    const cancel = () => {
      this.closeAsk();
      tab.element.focus();
    };
    const no = button(this.t.cancel, '', cancel);
    const yes = button(this.t.docCloseYes, 'oe-danger', () => {
      this.close(tab.id);
      this.focusActive();
    });
    const actions = document.createElement('div');
    actions.append(yes, no);
    ask.append(text, actions);
    ask.onkeydown = (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      cancel();
    };
    const onDown = (event: Event) => {
      if (!ask.contains(event.target as Node)) this.closeAsk();
    };
    document.addEventListener('pointerdown', onDown, true);
    this.closeAsk = () => {
      this.closeAsk = () => {};
      document.removeEventListener('pointerdown', onDown, true);
      ask.remove();
    };
    this.bar.append(ask);
    const [outer, box] = [this.bar.getBoundingClientRect(), tab.element.getBoundingClientRect()];
    ask.style.left = `${Math.max(6, Math.min(box.left - outer.left, outer.width - ask.offsetWidth - 6))}px`;
    no.focus();
  }

  private async confirmClose(tab: Tab): Promise<void> {
    if (this.isConfirming) return;
    this.isConfirming = true;
    try {
      const isAgreed = await this.options.confirmClose!(this.describe(tab));
      if (!isAgreed || this.destroyed || this.find(tab.id) !== tab) return;
      this.close(tab.id);
      this.focusActive();
    } finally {
      this.isConfirming = false;
    }
  }

  private focusActive(): void {
    if (this.bar.hidden) this.active!.editor!.focus();
    else this.active!.element.focus();
  }

  /** 여러 번 바뀌어도 잠시 뒤에 한 번만 남긴다. */
  private schedule(): void {
    if (this.destroyed) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.store(), 1000);
  }

  private snapshot(): StoredList {
    if (this.active && !this.bar.hidden) this.read(this.active);
    for (const id of this.pending) this.read(this.find(id)!);
    return { expires: Date.now() + MAX_AGE, active: this.active!.id, items: this.tabs.filter((tab) => !tab.isPinned).map(({ id, title, isDirty }) => ({ id, title, isDirty })) };
  }

  private store(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    const list = this.snapshot();
    if (!this.canStore) return this.pending.clear();
    const { expires } = list;
    const texts = [...this.pending].map((id): [string, StoredText] => [id, { expires, html: this.find(id)!.html }]);
    const removed = [...this.removed];
    const batch = [...this.pending];
    this.writing.add(batch);
    this.pending.clear();
    this.removed.clear();
    const key = this.options.key!;
    this.queue = this.queue.then(async () => {
      try {
        await access('readwrite', (store) => {
          for (const id of removed) store.delete(['tabs', key, id]);
          for (const [id, text] of texts) store.put(text, ['tabs', key, id]);
          return store.put(list, ['tabs', key]);
        });
        this.writing.delete(batch);
        if (!this.timer && !this.writing.size) removeUrgent(key);
        if (!this.destroyed) this.state.textContent = '';
      } catch {
        // 다음에 바뀔 때 다시 남긴다.
        this.writing.delete(batch);
        texts.forEach(([id]) => this.find(id) && this.pending.add(id));
        removed.forEach((id) => this.find(id) || this.removed.add(id));
        if (!this.destroyed) this.state.textContent = this.t.docsFailed;
      }
    });
  }

  private readonly onHide = (force: unknown): void => {
    const isHidden = force === true || (force as Event).type === 'pagehide' || document.visibilityState === 'hidden';
    if (!isHidden || !this.active || this.destroyed) return;
    const list = this.snapshot();
    if (!this.canStore || (!this.pending.size && !this.timer && !this.writing.size)) return;
    // 페이지가 바로 닫히면 IndexedDB에 다 쓰지 못하므로, 곧바로 기록되는 곳에도 남긴다.
    try {
      const ids = new Set([...this.pending, ...[...this.writing].flat()].filter((id) => this.find(id)));
      const texts = Object.fromEntries([...ids].map((id) => [id, this.find(id)!.html]));
      localStorage.setItem(URGENT + this.options.key, JSON.stringify({ list, texts }));
    } catch {
      // 큰 글은 들어가지 않는다. IndexedDB에 쓰는 것이 끝나기를 기대한다.
    }
    this.store();
  };

  private async load(): Promise<void> {
    const { key, documents = [] } = this.options;
    let list: StoredList | undefined;
    const texts = new Map<string, string>();
    if (key) {
      try {
        const isMine = await this.lock(key);
        const urgent = readUrgent(key);
        list = urgent?.list ?? (await access<StoredList | undefined>('readonly', (store) => store.get(['tabs', key])));
        if (list && list.expires < Date.now()) list = undefined;
        for (const { id } of list?.items ?? []) {
          const html = urgent?.texts[id] ?? (await access<StoredText | undefined>('readonly', (store) => store.get(['tabs', key, id])))?.html;
          if (html !== undefined) texts.set(id, html);
        }
        this.canStore = isMine;
        if (!isMine) this.state.textContent = this.t.docsElsewhere;
      } catch {
        this.state.textContent = this.t.docsFailed;
      }
    }
    if (this.destroyed) return this.releaseLock();
    for (const { id, title, isDirty } of list?.items ?? []) {
      if (texts.has(id) && !this.find(id)) this.insert({ id, title, html: texts.get(id) }, isDirty);
    }
    if (!this.tabs.length) documents.slice(0, this.max()).forEach((item) => this.find(item.id ?? '') || this.insert(item));
    if (!this.tabs.length) this.insert({});
    const hadFocus = !!this.active && rootOf(this.active.editor!).contains(document.activeElement);
    // 돌아오는 사이에 쓰기 시작했으면 다른 탭으로 옮기지 않는다.
    if (!hadFocus) this.show(this.find(list?.active ?? '') ?? this.active ?? this.tabs[0], false);
    if (!this.bar.hidden) this.schedule();
  }

  /** 두 창이 같은 탭을 서로 덮어쓰지 않도록 먼저 연 창만 남긴다. */
  private lock(key: string): Promise<boolean> {
    return new Promise((resolve) => {
      if (!navigator.locks) return resolve(true);
      const waiting = new AbortController();
      // 새로고침하면 앞 페이지가 놓을 때까지 잠시 걸린다.
      const timer = setTimeout(() => waiting.abort(), 800);
      navigator.locks
        .request(URGENT + key, { signal: waiting.signal }, () => {
          clearTimeout(timer);
          resolve(true);
          return new Promise<void>((release) => (this.releaseLock = release));
        })
        .catch(() => resolve(false));
    });
  }
}

const rootOf = (editor: NeoEditor) => editor.core.engine.view.dom.closest<HTMLElement>('.oe-root')!;

function readUrgent(key: string): { list: StoredList; texts: Record<string, string> } | null {
  try {
    return JSON.parse(localStorage.getItem(URGENT + key) ?? 'null');
  } catch {
    return null; // 저장소를 막아 둔 브라우저이거나 읽을 수 없는 값
  }
}

function removeUrgent(key: string): void {
  try {
    localStorage.removeItem(URGENT + key);
  } catch {
    // 저장소를 막아 둔 브라우저
  }
}
