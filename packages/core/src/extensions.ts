import { Extension, getStyleProperty, type Extensions } from '@tiptap/core';
import { Image } from '@tiptap/extension-image';
import { OfficeParagraph } from './paragraph';
import { OfficeTable } from './table-align';
import { TableOfContents } from './toc';
import { Variables } from './variables';
import { Subscript } from '@tiptap/extension-subscript';
import { Superscript } from '@tiptap/extension-superscript';
import { TextAlign } from '@tiptap/extension-text-align';
import { TextStyleKit } from '@tiptap/extension-text-style';
import { Placeholder } from '@tiptap/extensions';
import { StarterKit } from '@tiptap/starter-kit';
import { Attachment } from './attachment';
import { AutoTotal } from './auto-total';
import { Cell, CellCommands, HeaderCell } from './cells';
import { Caption } from './caption';
import { Comment } from './comments';
import { EnterOverBlocks, OfficeFormatting } from './formatting';
import { FootnoteNode } from './footnote';
import { Row } from './row-height';
import { Search } from './search';
import { safeCss } from './safe-css';
import { allowBlockChanges, trackExtensions } from './track';
import { Uploads } from './uploads';
import { Video } from './video';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    blockLineHeight: {
      setBlockLineHeight: (value: string | null) => ReturnType;
    };
    letterSpacing: {
      setLetterSpacing: (value: string | null) => ReturnType;
    };
  }
}

/** 캡션의 스타일에는 이미지를 따라간 정렬이 적혀 있다. 이것을 사용자가 문단을 정렬한 것으로 읽지 않는다. */
const BlockAlign = TextAlign.extend({
  addGlobalAttributes() {
    return (this.parent?.() ?? []).map((group) => {
      const { textAlign } = group.attributes;
      const parseHTML = (el: HTMLElement) => (el.dataset.caption && el.dataset.caption === el.style.textAlign ? null : textAlign!.parseHTML!(el));
      return { ...group, attributes: { ...group.attributes, textAlign: { ...textAlign, parseHTML } } };
    });
  },
});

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
            parseHTML: (el) => /^[\d.]+(px|pt|em|%)?$/.exec(getStyleProperty(el, 'line-height') ?? '')?.[0] ?? null,
            renderHTML: (attrs) => (safeCss(attrs.lineHeight) ? { style: `line-height: ${attrs.lineHeight}` } : {}),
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

const LetterSpacing = Extension.create({
  name: 'letterSpacing',
  addGlobalAttributes() {
    return [
      {
        types: ['textStyle'],
        attributes: {
          letterSpacing: {
            default: null,
            parseHTML: (el) => /^-?[\d.]+(px|pt|em)$/.exec(getStyleProperty(el, 'letter-spacing') ?? '')?.[0] ?? null,
            renderHTML: (attrs) => (safeCss(attrs.letterSpacing) ? { style: `letter-spacing: ${attrs.letterSpacing}` } : {}),
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setLetterSpacing:
        (value) =>
        ({ chain }) =>
          chain().setMark('textStyle', { letterSpacing: value }).removeEmptyTextStyle().run(),
    };
  },
});

/** 100%나 auto는 놓인 자리에 따라 달라지므로 크기를 정하지 않은 것으로 본다. */
const toPixels = (value: string | null) => {
  const [, size, unit] = /^\s*(\d*\.?\d+)(px|pt)?\s*$/i.exec(value ?? '') ?? [];
  return Math.round(Number(size ?? 0) * (unit?.toLowerCase() === 'pt' ? 4 / 3 : 1)) || null;
};

const dimension = (name: 'width' | 'height') => ({
  default: null,
  parseHTML: (el: HTMLElement) => toPixels(el.getAttribute(name)) ?? toPixels(el.style[name]),
  renderHTML: (attrs: Record<string, unknown>) =>
    attrs[name] ? { [name]: Math.round(Number(attrs[name])) } : {},
});

const ALIGN_STYLE: Record<string, string> = {
  center: 'display: block; margin-left: auto; margin-right: auto',
  right: 'display: block; margin-left: auto; margin-right: 0',
  // 이미지 옆으로 글이 흐른다.
  'wrap-left': 'float: left; margin: 4px 16px 8px 0',
  'wrap-right': 'float: right; margin: 4px 0 8px 16px',
};
const readAlign = (el: HTMLElement) => {
  const value = el.getAttribute('data-align');
  if (value) return Object.hasOwn(ALIGN_STYLE, value) ? value : null;
  // 다른 곳에서 만든 글
  const side = el.style.float || el.getAttribute('align')?.toLowerCase();
  return side === 'left' || side === 'right' ? `wrap-${side}` : null;
};

const OfficeImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: dimension('width'),
      height: dimension('height'),
      align: {
        default: null,
        parseHTML: readAlign,
        renderHTML: (attrs) =>
          typeof attrs.align === 'string' && Object.hasOwn(ALIGN_STYLE, attrs.align) ? { 'data-align': attrs.align, style: ALIGN_STYLE[attrs.align] } : {},
      },
    };
  },
  // 엔진은 이미 그린 이미지의 크기가 문서에서 바뀌어도(실행 취소 등) 화면에 반영하지 않는다.
  addNodeView() {
    const create = this.parent?.();
    if (!create) return null;
    return (props) => {
      const view = create(props);
      const update = view.update?.bind(view);
      view.update = (node, ...rest) => {
        if (!update?.(node, ...rest)) return false;
        const { style } = (view.dom as HTMLElement).querySelector('img')!;
        for (const name of ['width', 'height'] as const) style[name] = node.attrs[name] ? `${node.attrs[name]}px` : '';
        return true;
      };
      return view;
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

export interface ExtensionOptions {
  placeholder?: string;
  captionPlaceholder?: string;
  /** 제목이 없을 때 목차에 보여줄 안내 문구 */
  tocPlaceholder?: string;
  variables?: string[];
  author?: string;
  /** 공동 편집 확장. 있으면 실행 취소도 이 확장이 맡는다. */
  collaboration?: Extensions;
}

export function createExtensions({ placeholder = '', captionPlaceholder = '', tocPlaceholder = '', variables = [], author = '', collaboration }: ExtensionOptions = {}): Extensions {
  const extensions: Extensions = [
    StarterKit.configure({
      ...(collaboration ? { undoRedo: false } : {}),
      heading: { levels: [1, 2, 3, 4] },
      link: { openOnClick: false, autolink: true },
      // 표나 이미지처럼 뒤에 커서를 둘 수 없는 블록 뒤에만 빈 문단을 둔다.
      trailingNode: { notAfter: ['paragraph', 'heading', 'bulletList', 'orderedList'] },
    }),
    Superscript,
    Subscript,
    TextStyleKit.configure({ lineHeight: false }),
    Caption, // 캡션을 직접 정렬한 값이 이기도록 TextAlign보다 앞에 둔다
    BlockAlign.configure({ types: ['paragraph', 'heading'] }),
    BlockLineHeight,
    LetterSpacing,
    OfficeFormatting,
    OfficeParagraph,
    TableOfContents.configure({ empty: tocPlaceholder }),
    AutoTotal,
    FootnoteNode,
    Variables.configure({ names: variables }),
    EnterOverBlocks,
    Placeholder.configure({ placeholder: ({ node }) => (node.attrs.caption ? captionPlaceholder : placeholder) }),
    OfficeTable.configure({ resizable: true, cellMinWidth: 32, HTMLAttributes: { style: 'border-collapse: collapse' } }),
    Row,
    Cell,
    HeaderCell,
    CellCommands,
    OfficeImage,
    Attachment,
    Video,
    Uploads,
    Search,
    Comment,
    ...trackExtensions(author),
    ...(collaboration ?? []),
  ];
  // 링크 바로 뒤에 이어 쓴 조사까지 링크가 되지 않게 한다.
  return allowBlockChanges(extensions, { link: { inclusive: false } });
}
