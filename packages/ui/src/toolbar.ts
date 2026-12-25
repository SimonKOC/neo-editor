import type { BorderLine, BorderMode, EditorCore } from '@my-editor/core';
import { format, type Messages } from './i18n';

interface Actions {
  toggleSource: () => void;
  openFind: () => void;
  showError: (error: unknown) => void;
  print: () => void;
  toggleFullscreen: () => void;
  isFullscreen: () => boolean;
  custom: Record<string, { label: string; title?: string; run: () => void }>;
}

const FONTS: [string, string][] = [
  ['맑은 고딕', "'Malgun Gothic', sans-serif"],
  ['굴림', 'Gulim, sans-serif'],
  ['돋움', 'Dotum, sans-serif'],
  ['바탕', 'Batang, serif'],
  ['궁서', 'Gungsuh, serif'],
  ['Arial', 'Arial, sans-serif'],
  ['Times New Roman', "'Times New Roman', serif"],
];
const SIZES = ['10px', '12px', '13px', '14px', '15px', '16px', '18px', '20px', '24px', '28px', '36px', '48px'];
const LINE_HEIGHTS = ['1', '1.2', '1.5', '1.6', '1.8', '2', '2.5'];

const ITEMS = [
  'undo', 'redo', 'block', 'font', 'size', 'bold', 'italic', 'underline', 'strike', 'superscript', 'subscript', 'color', 'background', 'clear',
  'alignLeft', 'alignCenter', 'alignRight', 'alignJustify', 'lineHeight', 'letterSpacing', 'bulletList', 'orderedList', 'outdent', 'indent',
  'quote', 'hr', 'link', 'image', 'table', 'symbol', 'find', 'track', 'print', 'fullscreen', 'source',
] as const;
type ItemName = (typeof ITEMS)[number];
export type ToolbarItem = ItemName | '|' | `custom:${string}`;

export const DEFAULT_TOOLBAR: ToolbarItem[] = [
  'undo', 'redo', '|', 'block', 'font', 'size', '|',
  'bold', 'italic', 'underline', 'strike', 'superscript', 'subscript', 'color', 'background', 'clear', '|',
  'alignLeft', 'alignCenter', 'alignRight', 'alignJustify', 'lineHeight', 'letterSpacing', '|',
  'bulletList', 'orderedList', 'outdent', 'indent', '|', 'quote', 'hr', '|', 'link', 'image', 'table', 'symbol', '|', 'find', 'track', 'print', 'fullscreen', 'source',
];

const SYMBOLS = [
  ['symbolGeneral', '※☆★○●◎◇◆□■△▲▽▼♡♥♠♣♪♬☎☏✓✔✕✗§¶†‡·…‥「」『』【】《》〈〉“”‘’©®™'],
  ['symbolMath', '±×÷=≠≤≥≒≡∞∴∵√∑∏∫∂∈∩∪⊂⊃∠⊥%‰℃℉Å°′″㎜㎝㎞㎟㎠㎡㎢㏄㎖ℓ㎎㎏㎐㎑㎒㎓₩€£¥¢αβγδθλμπσφω'],
  ['symbolNumber', '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑴⑵⑶⑷⑸⑹⑺⑻⑼⑽ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅰⅱⅲⅳⅴ㉠㉡㉢㉣㉤㉮㉯㉰㉱㉲½⅓¼¾¹²³₁₂₃'],
  ['symbolEmoji', '😀😄😂🙂😉😍🤔😢😮😎👍👎👏🙏💪👌🎉🎂🎁🌸🔥⭐💡📌📎📅📞📧📷🏠🚗⏰✅❌❗❓💯❤'],
  ['symbolArrow', '→←↑↓↔↕↗↙↖↘⇒⇐⇔▶◀▷◁☞☜─│┌┐└┘├┤┬┴┼━┃'],
] as const;

export function createToolbar(core: EditorCore, items: ToolbarItem[], t: Messages, actions: Actions) {
  const unknown = items.filter(
    (item) => item !== '|' && !ITEMS.includes(item as ItemName) && !(item.startsWith('custom:') && actions.custom[item.slice(7)]),
  );
  if (unknown.length) throw new Error(`OfficeEditor: unknown toolbar item: ${unknown.join(', ')}`);
  const engine = core.engine;
  const element = document.createElement('div');
  element.className = 'oe-toolbar';
  element.setAttribute('role', 'toolbar');
  element.setAttribute('aria-label', t.toolbar);
  const updaters: (() => void)[] = [];
  const cleanups: (() => void)[] = [];

  const main = row();
  const tableRow = row();
  tableRow.classList.add('oe-table-tools');
  element.append(main);
  if (items.includes('table')) element.append(tableRow);

  function row() {
    const el = document.createElement('div');
    el.className = 'oe-row';
    return el;
  }

  function group(parent: HTMLElement, ...items: HTMLElement[]) {
    const el = document.createElement('div');
    el.className = 'oe-group';
    el.append(...items);
    parent.append(el);
  }

  function button(label: string, title: string, run: () => void, state: { active?: () => boolean; enabled?: () => boolean } = {}) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'oe-btn';
    if (title.includes(label)) el.textContent = label;
    else el.dataset.icon = label; // 기호는 글자가 아니라 그림으로 다뤄, 버튼 이름은 title만 되게 한다
    el.title = title;
    el.setAttribute('aria-label', title);
    el.onmousedown = (event) => event.preventDefault(); // 본문 선택 유지
    el.onclick = run;
    updaters.push(() => {
      if (state.active) el.setAttribute('aria-pressed', String(state.active()));
      if (state.enabled) el.disabled = !state.enabled();
    });
    return el;
  }

  function select(title: string, options: [string, string][], apply: (value: string) => void, current: () => string) {
    const el = document.createElement('select');
    el.className = 'oe-select';
    el.title = title;
    el.setAttribute('aria-label', title);
    for (const [label, value] of options) el.add(new Option(label, value));
    el.onchange = () => apply(el.value);
    updaters.push(() => {
      const value = current();
      el.value = value;
      if (el.selectedIndex < 0) el.value = '';
    });
    return el;
  }

  function color(label: string, title: string, initial: string, apply: (value: string) => void) {
    const el = document.createElement('label');
    el.className = 'oe-btn oe-color';
    el.title = title;
    const input = document.createElement('input');
    input.type = 'color';
    input.value = initial;
    input.setAttribute('aria-label', title);
    el.style.setProperty('--oe-color', initial);
    input.onchange = () => {
      el.style.setProperty('--oe-color', input.value);
      apply(input.value);
    };
    el.append(label, input);
    return el;
  }

  const chain = () => engine.chain().focus();
  const align = (value: 'left' | 'center' | 'right' | 'justify') => () => {
    if (engine.isActive('image')) chain().updateAttributes('image', { align: value === 'center' || value === 'right' ? value : null }).run();
    else chain().setTextAlign(value).run();
  };
  const isAligned = (value: string) => () =>
    engine.isActive('image') ? engine.getAttributes('image').align === value : engine.isActive({ textAlign: value });

  const styled = (el: HTMLElement, css: Partial<CSSStyleDeclaration>) => {
    Object.assign(el.style, css);
    return el;
  };
  const mark = (name: string) => ({ active: () => engine.isActive(name) });

  const builders: Record<ItemName, () => HTMLElement> = {
    undo: () => button('↶', t.undo, () => chain().undo().run(), { enabled: () => engine.can().undo() }),
    redo: () => button('↷', t.redo, () => chain().redo().run(), { enabled: () => engine.can().redo() }),
    block: () =>
      select(
        t.block,
        [[t.paragraph, '0'], ...[1, 2, 3, 4].map((n): [string, string] => [format(t.heading, n), String(n)])],
        (v) => (v === '0' ? chain().setParagraph().run() : chain().setHeading({ level: Number(v) as 1 | 2 | 3 | 4 }).run()),
        () => String(engine.getAttributes('heading').level ?? 0),
      ),
    font: () =>
      select(
        t.font,
        [[t.defaultFont, ''], ...FONTS],
        (v) => (v ? chain().setFontFamily(v).run() : chain().unsetFontFamily().run()),
        () => fontValue(engine.getAttributes('textStyle').fontFamily),
      ),
    size: () =>
      select(
        t.size,
        [[t.defaultSize, ''], ...SIZES.map((s): [string, string] => [s.replace('px', ''), s])],
        (v) => (v ? chain().setFontSize(v).run() : chain().unsetFontSize().run()),
        () => engine.getAttributes('textStyle').fontSize ?? '',
      ),
    bold: () => styled(button(t.letter, t.bold, () => chain().toggleBold().run(), mark('bold')), { fontWeight: '700' }),
    italic: () => styled(button(t.letter, t.italic, () => chain().toggleItalic().run(), mark('italic')), { fontStyle: 'italic' }),
    underline: () =>
      styled(button(t.letter, t.underline, () => chain().toggleUnderline().run(), mark('underline')), { textDecoration: 'underline' }),
    strike: () =>
      styled(button(t.letter, t.strike, () => chain().toggleStrike().run(), mark('strike')), { textDecoration: 'line-through' }),
    superscript: () => button('x²', t.superscript, () => chain().unsetSubscript().toggleSuperscript().run(), mark('superscript')),
    subscript: () => button('x₂', t.subscript, () => chain().unsetSuperscript().toggleSubscript().run(), mark('subscript')),
    color: () => color(t.color, t.color, '#c00000', (v) => chain().setColor(v).run()),
    background: () => color(t.backgroundLabel, t.background, '#fff2a8', (v) => chain().setBackgroundColor(v).run()),
    clear: () => button(t.clear, t.clear, () => chain().clearFormatting().run()),
    alignLeft: () => button(t.left, t.alignLeft, align('left')),
    alignCenter: () => button(t.center, t.alignCenter, align('center'), { active: isAligned('center') }),
    alignRight: () => button(t.right, t.alignRight, align('right'), { active: isAligned('right') }),
    alignJustify: () => button(t.justify, t.alignJustify, align('justify'), { active: isAligned('justify') }),
    lineHeight: () =>
      select(
        t.lineHeight,
        [[t.lineHeight, ''], ...LINE_HEIGHTS.map((v): [string, string] => [v, v])],
        (v) => chain().setBlockLineHeight(v || null).run(),
        () => engine.getAttributes('heading').lineHeight ?? engine.getAttributes('paragraph').lineHeight ?? '',
      ),
    letterSpacing: () =>
      select(
        t.letterSpacing,
        [[t.letterSpacing, ''], ...['-1px', '-0.5px', '0.5px', '1px', '2px', '3px'].map((v): [string, string] => [v.replace(/^(?=\d)/, '+'), v])],
        (v) => chain().setLetterSpacing(v || null).run(),
        () => engine.getAttributes('textStyle').letterSpacing ?? '',
      ),
    bulletList: () => button(t.bulletLabel, t.bulletList, () => chain().toggleBulletList().run(), mark('bulletList')),
    orderedList: () => button(t.orderedLabel, t.orderedList, () => chain().toggleOrderedList().run(), mark('orderedList')),
    outdent: () => button(t.outdentLabel, t.outdent, () => chain().outdent().run(), { enabled: () => engine.can().outdent() }),
    indent: () => button(t.indentLabel, t.indent, () => chain().indent().run(), { enabled: () => engine.can().indent() }),
    quote: () => button(t.quote, t.quote, () => chain().toggleBlockquote().run(), mark('blockquote')),
    hr: () => button(t.hr, t.hr, () => chain().setHorizontalRule().run()),
    link: () => button(t.link, t.link, editLink, mark('link')),
    image: imageButton,
    table: tablePicker,
    symbol: symbolPicker,
    find: () => button(t.findLabel, t.find, actions.openFind),
    track: trackPicker,
    print: () => button(t.printLabel, t.print, actions.print),
    fullscreen: () => button(t.fullscreenLabel, t.fullscreen, actions.toggleFullscreen, { active: actions.isFullscreen }),
    source: () => button('HTML', t.source, actions.toggleSource),
  };

  let sourceButton: HTMLElement | undefined;
  let current: HTMLElement[] = [];
  for (const item of [...items, '|' as const]) {
    if (item !== '|') {
      const tool = item.startsWith('custom:') ? actions.custom[item.slice(7)] : null;
      const el = tool ? button(tool.label, tool.title ?? tool.label, tool.run) : builders[item as ItemName]();
      if (item === 'source') sourceButton = el;
      current.push(el);
    } else if (current.length) {
      group(main, ...current);
      current = [];
    }
  }

  group(
    tableRow,
    button(t.rowBefore, t.rowBefore, () => chain().addRowBefore().run()),
    button(t.rowAfter, t.rowAfter, () => chain().addRowAfter().run()),
    button(t.rowDelete, t.rowDelete, () => chain().deleteRow().run()),
  );
  group(
    tableRow,
    button(t.colBefore, t.colBefore, () => chain().addColumnBefore().run()),
    button(t.colAfter, t.colAfter, () => chain().addColumnAfter().run()),
    button(t.colDelete, t.colDelete, () => chain().deleteColumn().run()),
  );
  group(
    tableRow,
    button(t.merge, t.merge, () => chain().mergeCells().run(), { enabled: () => engine.can().mergeCells() }),
    button(t.split, t.split, () => chain().splitCell().run(), { enabled: () => engine.can().splitCell() }),
    button(t.headerRow, t.headerRow, () => chain().toggleHeaderRow().run()),
    color(t.cellColor, t.cellColor, '#dbe9f9', (v) => chain().setCellAttribute('backgroundColor', v).run()),
    borderPicker(),
    select(
      t.valign,
      [[t.valignTop, 'top'], [t.valignMiddle, 'middle'], [t.valignBottom, 'bottom']],
      (v) => chain().setCellAttribute('verticalAlign', v).run(),
      () => engine.getAttributes('tableHeader').verticalAlign ?? engine.getAttributes('tableCell').verticalAlign ?? 'top',
    ),
  );
  group(tableRow, button(t.tableDelete, t.tableDelete, () => chain().deleteTable().run()));

  function editLink() {
    const url = window.prompt(t.linkPrompt, engine.getAttributes('link').href ?? 'https://');
    if (url === null) return;
    if (!url || url === 'https://') chain().extendMarkRange('link').unsetLink().run();
    else if (engine.state.selection.empty && !engine.isActive('link')) {
      chain().insertContent({ type: 'text', text: url, marks: [{ type: 'link', attrs: { href: url } }] }).run();
    } else chain().extendMarkRange('link').setLink({ href: url }).run();
  }

  function imageButton() {
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = 'image/png,image/jpeg,image/gif,image/webp,image/bmp';
    file.multiple = true;
    file.hidden = true;
    file.onchange = () => {
      void core.insertImages([...(file.files ?? [])]).catch(actions.showError);
      file.value = '';
    };
    const wrap = document.createElement('div');
    wrap.append(button(t.imageLabel, t.image, () => file.click()), file);
    return wrap;
  }

  function popup(label: string, title: string, build: (panel: HTMLElement, close: () => void) => void) {
    const wrap = document.createElement('div');
    wrap.className = 'oe-picker';
    const panel = document.createElement('div');
    panel.className = 'oe-panel';
    panel.hidden = true;
    const toggle = button(label, title, () => {
      panel.hidden = !panel.hidden;
      toggle.setAttribute('aria-expanded', String(!panel.hidden));
      if (panel.hidden) return;
      panel.dispatchEvent(new Event('oe-open'));
      // 편집기 오른쪽 밖으로 나가지 않게 민다.
      panel.style.left = '0px';
      const over = panel.getBoundingClientRect().right - element.getBoundingClientRect().right + 6;
      if (over > 0) panel.style.left = `${-over}px`;
    });
    const close = () => {
      panel.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
    };
    toggle.setAttribute('aria-expanded', 'false');
    build(panel, close);
    const onMouseDown = (event: MouseEvent) => {
      if (!wrap.contains(event.target as Node)) close();
    };
    wrap.onkeydown = (event) => {
      if (event.key !== 'Escape' || panel.hidden) return;
      close();
      toggle.focus();
    };
    // 본문에 입력하거나 단축키를 쓰면 닫는다.
    const onKeyDown = (event: KeyboardEvent) => {
      if (!panel.hidden && !wrap.contains(event.target as Node)) close();
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    cleanups.push(() => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    });
    wrap.append(toggle, panel);
    return wrap;
  }

  function gridButton(label: string, title: string, run: () => void) {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = label;
    el.setAttribute('aria-label', title);
    el.onmousedown = (event) => event.preventDefault();
    el.onclick = run;
    return el;
  }

  function tablePicker() {
    return popup(t.tableLabel, t.table, (panel, close) => {
      const label = document.createElement('div');
      label.textContent = t.tablePick;
      const grid = document.createElement('div');
      grid.className = 'oe-grid';
      const highlight = (r: number, c: number) => {
        label.textContent = format(t.tableSize, r, c);
        [...grid.children].forEach((cell, i) => cell.classList.toggle('oe-on', Math.floor(i / 8) < r && i % 8 < c));
      };
      for (let r = 1; r <= 8; r++) {
        for (let c = 1; c <= 8; c++) {
          const cell = gridButton('', format(t.tableInsert, r, c), () => {
            close();
            core.insertTable(r, c);
          });
          cell.onmouseenter = cell.onfocus = () => highlight(r, c);
          grid.append(cell);
        }
      }
      panel.append(grid, label);
    });
  }

  function symbolPicker() {
    return popup(t.symbol, t.symbol, (panel) => {
      panel.classList.add('oe-symbols');
      for (const [name, chars] of SYMBOLS) {
        const title = document.createElement('div');
        title.textContent = t[name];
        const grid = document.createElement('div');
        grid.className = 'oe-symbol-grid';
        grid.append(...[...chars].map((ch) => gridButton(ch, ch, () => chain().insertContent({ type: 'text', text: ch }).run())));
        panel.append(title, grid);
      }
    });
  }

  function trackPicker() {
    const wrap = popup(t.track, t.trackTitle, (panel) => {
      panel.classList.add('oe-changes');
      const toggle = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.onchange = () => core.setTracking(box.checked);
      toggle.append(box, t.trackOn);
      const acceptAll = button(t.acceptAll, t.acceptAll, () => core.acceptChange());
      const rejectAll = button(t.rejectAll, t.rejectAll, () => core.rejectChange());
      const bar = document.createElement('div');
      bar.className = 'oe-group';
      bar.append(acceptAll, rejectAll);
      const list = document.createElement('ul');
      const names = { insert: t.changeInsert, delete: t.changeDelete, format: t.changeFormat };
      let shown: unknown = null;
      const render = () => {
        box.checked = core.isTracking();
        if (panel.hidden || shown === engine.state.doc) return;
        shown = engine.state.doc;
        const changes = core.getChanges();
        acceptAll.disabled = rejectAll.disabled = !changes.length;
        list.replaceChildren(
          ...changes.slice(0, 200).map((change) => {
            const li = document.createElement('li');
            const text = document.createElement('div');
            text.textContent = `${names[change.type]}: ${change.text.slice(0, 60) || '¶'}`;
            const who = document.createElement('small');
            who.textContent = [change.author, change.at?.toLocaleString()].filter(Boolean).join(' · ');
            const label = (action: string) => `${action}: ${text.textContent}`;
            const actionsRow = document.createElement('div');
            const accept = button(t.accept, label(t.accept), () => core.acceptChange(change.id));
            const reject = button(t.reject, label(t.reject), () => core.rejectChange(change.id));
            actionsRow.append(accept, reject);
            li.append(text, who, actionsRow);
            return li;
          }),
        );
        if (!changes.length) list.append(Object.assign(document.createElement('li'), { textContent: t.noChanges }));
      };
      updaters.push(render);
      panel.addEventListener('oe-open', () => {
        shown = null;
        render();
      });
      panel.append(toggle, bar, list);
    });
    const opener = wrap.querySelector('button')!;
    updaters.push(() => opener.classList.toggle('oe-tracking', core.isTracking()));
    return wrap;
  }

  function borderPicker() {
    return popup(t.border, t.border, (panel, close) => {
      const line: BorderLine = { width: 1, style: 'solid', color: '#1f2328' };
      const options = document.createElement('div');
      options.className = 'oe-group';
      options.append(
        color(t.borderColor, t.borderColor, line.color, (v) => (line.color = v)),
        select(t.borderWidth, [['1px', '1'], ['2px', '2'], ['3px', '3']], (v) => (line.width = Number(v) as 1 | 2 | 3), () => String(line.width)),
        select(
          t.borderStyle,
          [[t.solid, 'solid'], [t.dashed, 'dashed'], [t.dotted, 'dotted']],
          (v) => (line.style = v as BorderLine['style']),
          () => line.style,
        ),
      );
      const modes = document.createElement('div');
      modes.className = 'oe-group';
      const labels: [BorderMode, string][] = [['all', t.borderAll], ['outer', t.borderOuter], ['inner', t.borderInner], ['none', t.borderNone]];
      modes.append(
        ...labels.map(([mode, label]) =>
          button(label, label, () => {
            chain().setCellBorders(mode, line).run();
            close();
          }),
        ),
      );
      panel.append(options, modes);
    });
  }

  // 행을 숨기면 본문이 움직여 표 드래그를 방해하므로, 자리는 유지하고 비활성으로만 바꾼다.
  const refresh = () => {
    updaters.forEach((update) => update());
    tableRow.classList.toggle('oe-inactive', !engine.isActive('table'));
    tableRow.inert = !engine.isActive('table');
  };
  // 툴바 전체는 Tab 한 번으로 지나가고, 안에서는 화살표로 옮긴다 (WAI-ARIA toolbar 방식).
  let tabStop: HTMLElement | null = null;
  const stops = () =>
    [...element.querySelectorAll<HTMLElement>('button, select, input:not([hidden])')].filter(
      (el) => !el.closest('.oe-panel, [inert]') && !(el as HTMLButtonElement).disabled,
    );
  const setStop = (el: HTMLElement | undefined) => {
    tabStop = el ?? null;
    for (const item of element.querySelectorAll<HTMLElement>('button, select, input')) {
      if (!item.closest('.oe-panel')) item.tabIndex = item === el ? 0 : -1;
    }
  };
  element.addEventListener('focusin', (event) => {
    const el = event.target as HTMLElement;
    if (!el.closest('.oe-panel')) setStop(el);
  });
  element.addEventListener('keydown', (event) => {
    const el = event.target as HTMLElement;
    if (el.closest('.oe-panel') || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === 'Escape' && !element.querySelector('.oe-panel:not([hidden])')) return core.focus();
    const list = stops();
    const at = list.indexOf(el);
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: list.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    list[(next + list.length) % list.length]?.focus();
  });
  const keepStop = () => {
    if (!tabStop || (tabStop as HTMLButtonElement).disabled || tabStop.closest('[inert]')) setStop(stops()[0]);
  };
  const off = core.on('selection', () => {
    refresh();
    keepStop();
  });
  refresh();
  setStop(stops()[0]);

  return {
    element,
    hasItems: items.length > 0,
    refresh,
    focus: () => (tabStop ?? stops()[0])?.focus(),
    setSourceMode(open: boolean) {
      element.classList.toggle('oe-source-mode', open);
      sourceButton?.setAttribute('aria-pressed', String(open));
      for (const el of element.querySelectorAll<HTMLElement>('.oe-group')) {
        if (!sourceButton || !el.contains(sourceButton)) el.inert = open;
      }
      keepStop();
    },
    destroy() {
      off();
      cleanups.forEach((run) => run());
    },
  };
}

/** 저장된 글꼴은 따옴표가 다를 수 있으므로 첫 번째 이름으로 목록의 항목을 찾는다. */
function fontValue(family: string | undefined): string {
  const first = (value: string) => value.split(',')[0].replace(/["']/g, '').trim();
  return FONTS.find(([, value]) => first(value) === first(family ?? ''))?.[1] ?? '';
}
