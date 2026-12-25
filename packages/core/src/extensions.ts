import { Extension, getStyleProperty, type Extensions } from '@tiptap/core';
import { Image } from '@tiptap/extension-image';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { TextAlign } from '@tiptap/extension-text-align';
import { TextStyleKit } from '@tiptap/extension-text-style';
import { Placeholder } from '@tiptap/extensions';
import { StarterKit } from '@tiptap/starter-kit';
import { OfficeFormatting } from './formatting';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    blockLineHeight: {
      setBlockLineHeight: (value: string | null) => ReturnType;
    };
  }
}

/** 줄간격은 글자가 아니라 문단에 적용한다. */
const BlockLineHeight = Extension.create({
  name: 'blockLineHeight',
  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading'],
        attributes: {
          lineHeight: {
            default: null,
            parseHTML: (el) => getStyleProperty(el, 'line-height') || null,
            renderHTML: (attrs) => (attrs.lineHeight ? { style: `line-height: ${attrs.lineHeight}` } : {}),
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setBlockLineHeight:
        (value) =>
        ({ commands }) =>
          ['paragraph', 'heading']
            .map((type) => commands.updateAttributes(type, { lineHeight: value }))
            .some(Boolean),
    };
  },
});

const backgroundColor = {
  default: null,
  parseHTML: (el: HTMLElement) => getStyleProperty(el, 'background-color') || el.getAttribute('bgcolor'),
  renderHTML: (attrs: Record<string, unknown>) =>
    attrs.backgroundColor ? { style: `background-color: ${attrs.backgroundColor}` } : {},
};

// 저장된 HTML만으로도 표가 보이도록 테두리를 인라인으로 넣는다.
const CELL_STYLE = 'border: 1px solid #bfbfbf; padding: 6px 8px; vertical-align: top';

const Cell = TableCell.extend({
  addAttributes() {
    return { ...this.parent?.(), backgroundColor };
  },
}).configure({ HTMLAttributes: { style: CELL_STYLE } });

const Header = TableHeader.extend({
  addAttributes() {
    return { ...this.parent?.(), backgroundColor };
  },
}).configure({ HTMLAttributes: { style: `${CELL_STYLE}; text-align: left` } });

const dimension = (name: 'width' | 'height') => ({
  default: null,
  parseHTML: (el: HTMLElement) => Math.round(parseFloat(el.getAttribute(name) || el.style[name])) || null,
  renderHTML: (attrs: Record<string, unknown>) =>
    attrs[name] ? { [name]: Math.round(Number(attrs[name])) } : {},
});

const ALIGN_STYLE: Record<string, string> = {
  center: 'display: block; margin-left: auto; margin-right: auto',
  right: 'display: block; margin-left: auto; margin-right: 0',
};

const OfficeImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: dimension('width'),
      height: dimension('height'),
      align: {
        default: null,
        parseHTML: (el) => {
          const value = el.getAttribute('data-align');
          return value && value in ALIGN_STYLE ? value : null;
        },
        renderHTML: (attrs) =>
          attrs.align ? { 'data-align': attrs.align, style: ALIGN_STYLE[attrs.align] } : {},
      },
    };
  },
}).configure({
  allowBase64: true,
  resize: {
    enabled: true,
    directions: ['top-left', 'top-right', 'bottom-left', 'bottom-right'],
    minWidth: 24,
    minHeight: 24,
    alwaysPreserveAspectRatio: true,
  },
});

export function createExtensions(placeholder = ''): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4] },
      link: { openOnClick: false, autolink: true },
      // 표나 이미지처럼 뒤에 커서를 둘 수 없는 블록 뒤에만 빈 문단을 둔다.
      trailingNode: { notAfter: ['paragraph', 'heading', 'bulletList', 'orderedList'] },
    }),
    TextStyleKit.configure({ lineHeight: false }),
    TextAlign.configure({ types: ['paragraph', 'heading'] }),
    BlockLineHeight,
    OfficeFormatting,
    Placeholder.configure({ placeholder }),
    Table.configure({ resizable: true, cellMinWidth: 32, HTMLAttributes: { style: 'border-collapse: collapse' } }),
    TableRow,
    Cell,
    Header,
    OfficeImage,
  ];
}
