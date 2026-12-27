import { Extension } from '@tiptap/core';
import type { Node } from '@tiptap/pm/model';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import { imageRowAt } from './image-row';

type Align = 'left' | 'center' | 'right';
/** 이미지를 한쪽에 두고 그 옆으로 글이 흐르게 한다. */
type Wrap = 'wrap-left' | 'wrap-right';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    officeCaption: {
      /** 선택한 이미지나 동영상 아래에 캡션을 넣는다. 이미 있으면 그 캡션으로 커서를 옮긴다. */
      insertCaption: () => ReturnType;
      /** 선택한 이미지나 동영상을 정렬하고 캡션도 맞춘다. 캡션이 있거나 나란히 놓은 이미지 옆으로는 글을 흘릴 수 없다. */
      setImageAlign: (align: Align | Wrap) => ReturnType;
    };
  }
}

const ALIGNS = ['left', 'center', 'right'];
const isWrapped = (align: unknown) => String(align).startsWith('wrap-');
/** 정렬하고 캡션을 붙일 수 있는 블록 */
const isMedia = (node: Node) => node.type.name === 'image' || node.type.name === 'video';
const isCaption = (node: Node | null) => node?.type.name === 'paragraph' && !!node.attrs.caption;

/** 캡션은 이미지 바로 아래의 문단이다. 그래서 메일, Word, 변경 추적에서 따로 처리하지 않아도 된다. */
export const Caption = Extension.create({
  name: 'officeCaption',
  addGlobalAttributes() {
    return [
      {
        types: ['paragraph'],
        attributes: {
          caption: {
            default: null,
            keepOnSplit: false,
            parseHTML: (el) => {
              const value = el.getAttribute('data-caption');
              return value === null ? null : ALIGNS.includes(value) ? value : 'center';
            },
            renderHTML: ({ caption }) =>
              ALIGNS.includes(caption) ? { 'data-caption': caption, style: `font-size: 13px; color: #5f6670; text-align: ${caption}` } : {},
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      insertCaption:
        () =>
        ({ state, tr, dispatch }) => {
          const { selection } = state;
          if (!(selection instanceof NodeSelection) || !isMedia(selection.node)) return false;
          if (isWrapped(selection.node.attrs.align)) return false; // 캡션까지 이미지 옆으로 흐르게 된다
          const at = selection.to;
          if (!isCaption(state.doc.nodeAt(at))) {
            const $at = state.doc.resolve(at);
            const { paragraph } = state.schema.nodes;
            if (!$at.parent.canReplaceWith($at.index(), $at.index(), paragraph)) return false;
            if (dispatch) tr.insert(at, paragraph.create({ caption: selection.node.attrs.align ?? 'left' }));
          }
          if (dispatch) tr.setSelection(TextSelection.create(tr.doc, at + 1 + (tr.doc.nodeAt(at)?.content.size ?? 0))).scrollIntoView();
          return true;
        },
      setImageAlign:
        (align) =>
        ({ state, tr, dispatch }) => {
          const { selection } = state;
          if (!(selection instanceof NodeSelection) || !isMedia(selection.node)) return false;
          const next = state.doc.nodeAt(selection.to);
          if (isWrapped(align) && (selection.node.type.name !== 'image' || isCaption(next) || imageRowAt(state.doc, selection.from))) return false;
          if (!dispatch) return true;
          tr.setNodeAttribute(selection.from, 'align', align === 'left' ? null : align);
          if (isCaption(next)) tr.setNodeMarkup(selection.to, null, { ...next!.attrs, caption: align, textAlign: null });
          tr.setSelection(NodeSelection.create(tr.doc, selection.from));
          return true;
        },
    };
  },
});
