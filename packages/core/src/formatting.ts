import { Extension } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    officeFormatting: {
      /** 목록에서는 단계를, 문단에서는 들여쓰기를 바꾼다. */
      indent: () => ReturnType;
      outdent: () => ReturnType;
      /** 링크는 남기고 글자 서식만 지운다. */
      clearFormatting: () => ReturnType;
    };
  }
}

/** 제목부터 목록이나 인용까지 걸쳐 선택하고 Enter를 누르면 엔진이 오류를 낸다. 먼저 지우고, 남은 자리에서 줄을 나눈다. */
export const EnterOverBlocks = Extension.create({
  name: 'enterOverBlocks',
  priority: 1000,
  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const { selection } = editor.state;
        if (!(selection instanceof TextSelection) || selection.$from.sameParent(selection.$to)) return false;
        return editor
          .chain()
          .deleteSelection()
          .command(({ commands }) => commands.first([() => commands.splitListItem('listItem'), () => commands.splitBlock()]))
          .run();
      },
    };
  },
});

const STEP = 32;
const MAX_LEVEL = 10;
const BLOCKS = ['paragraph', 'heading'];
const FORMAT_MARKS = ['bold', 'italic', 'underline', 'strike', 'superscript', 'subscript', 'code', 'textStyle'];

export const OfficeFormatting = Extension.create({
  name: 'officeFormatting',

  addGlobalAttributes() {
    return [
      {
        types: BLOCKS,
        attributes: {
          indent: {
            default: 0,
            parseHTML: (el) => {
              const px = /^[\d.]+px$/.test(el.style.marginLeft) ? parseFloat(el.style.marginLeft) : 0;
              return Math.min(MAX_LEVEL, Math.round(px / STEP));
            },
            renderHTML: (attrs) => (Number(attrs.indent) > 0 ? { style: `margin-left: ${Math.min(MAX_LEVEL, Number(attrs.indent)) * STEP}px` } : {}),
          },
        },
      },
    ];
  },

  addCommands() {
    const shift =
      (delta: 1 | -1) =>
      () =>
      ({ state, tr, dispatch, commands }: any) => {
        const { $from } = state.selection;
        for (let depth = $from.depth; depth > 0; depth--) {
          const name = $from.node(depth).type.name;
          if (name === 'listItem') return delta > 0 ? commands.sinkListItem(name) : commands.liftListItem(name);
          if (name === 'tableCell' || name === 'tableHeader') break; // 목록 안의 표는 셀 안 문단을 바꾼다
        }
        let changed = false;
        for (const range of state.selection.ranges) {
          state.doc.nodesBetween(range.$from.pos, range.$to.pos, (node: any, pos: number) => {
            if (!BLOCKS.includes(node.type.name)) return;
            const indent = Math.max(0, Math.min(MAX_LEVEL, node.attrs.indent + delta));
            if (indent === node.attrs.indent) return;
            changed = true;
            if (dispatch) tr.setNodeAttribute(pos, 'indent', indent);
          });
        }
        return changed;
      };
    return {
      indent: shift(1),
      outdent: shift(-1),
      clearFormatting:
        () =>
        ({ chain }) =>
          FORMAT_MARKS.reduce((c, mark) => c.unsetMark(mark), chain()).run(),
    };
  },

  addKeyboardShortcuts() {
    // Mac의 브라우저에서는 뒤로/앞으로 가기라서, 바꿀 것이 없어도 키를 넘기지 않는다.
    return {
      'Mod-]': () => (this.editor.commands.indent(), true),
      'Mod-[': () => (this.editor.commands.outdent(), true),
    };
  },
});
