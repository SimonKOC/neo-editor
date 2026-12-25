import { Extension } from '@tiptap/core';
import type { Node } from '@tiptap/pm/model';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';

type Align = 'left' | 'center' | 'right';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    officeCaption: {
      /** 선택한 이미지 아래에 캡션을 넣는다. 이미 있으면 그 캡션으로 커서를 옮긴다. */
      insertCaption: () => ReturnType;
      /** 선택한 이미지를 정렬하고 캡션도 맞춘다. */
      setImageAlign: (align: Align) => ReturnType;
    };
  }
}

const ALIGNS = ['left', 'center', 'right'];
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
          if (!(selection instanceof NodeSelection) || selection.node.type.name !== 'image') return false;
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
          if (!(selection instanceof NodeSelection) || selection.node.type.name !== 'image') return false;
          if (!dispatch) return true;
          tr.setNodeAttribute(selection.from, 'align', align === 'left' ? null : align);
          const next = state.doc.nodeAt(selection.to);
          if (isCaption(next)) tr.setNodeMarkup(selection.to, null, { ...next!.attrs, caption: align, textAlign: null });
          tr.setSelection(NodeSelection.create(tr.doc, selection.from));
          return true;
        },
    };
  },
});
