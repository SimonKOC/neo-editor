import { Extension } from '@tiptap/core';
import type { Node, ResolvedPos } from '@tiptap/pm/model';
import type { EditorState } from '@tiptap/pm/state';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    officeParagraph: {
      /** 선택한 문단의 위아래 간격(pt). null이면 기본 간격이고, 주지 않은 쪽은 그대로 둔다. */
      setParagraphSpacing: (spacing: Partial<ParagraphSpacing>) => ReturnType;
      /** 번호를 1. 1.1. 1.1.1.처럼 매기는 목록으로 바꾸거나 되돌린다. */
      toggleMultilevelList: () => ReturnType;
    };
  }
}

/** 문단 위아래 간격(pt). 기본 간격이면 null */
export interface ParagraphSpacing {
  before: number | null;
  after: number | null;
}

export const MAX_SPACING = 200;
const BLOCKS = ['paragraph', 'heading'];

/** 공동 편집이나 저장된 글에서 온 값일 수 있으므로 읽을 때마다 확인한다. */
function toSpace(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const points = Math.round(Number(value) * 10) / 10;
  return points >= 0 ? Math.min(MAX_SPACING, points) : null;
}

function readSpace(el: HTMLElement, value: string): number | null {
  const [, size, unit] = /^(\d*\.?\d+)(px|pt)?$/.exec(value) ?? [];
  if (!size) return null;
  const points = toSpace(Number(size) * (unit === 'pt' ? 1 : 0.75));
  // 본문은 처음부터 간격이 없으므로, 웹에서 붙여넣은 글의 margin: 0은 적어 두지 않는다.
  return points || !/^P$/.test(el.tagName) ? points : null;
}

const space = (side: 'top' | 'bottom') => ({
  default: null,
  parseHTML: (el: HTMLElement) => readSpace(el, side === 'top' ? el.style.marginTop : el.style.marginBottom),
  renderHTML: (attrs: Record<string, unknown>) => {
    const points = toSpace(side === 'top' ? attrs.spaceBefore : attrs.spaceAfter);
    return points === null ? {} : { style: `margin-${side}: ${points}pt` };
  },
});

/** 선택한 문단들의 간격. 문단마다 다르면 undefined */
export function paragraphSpacing({ doc, selection }: EditorState): { before?: number | null; after?: number | null } {
  const before = new Set<number | null>();
  const after = new Set<number | null>();
  for (const { $from, $to } of selection.ranges) {
    doc.nodesBetween($from.pos, $to.pos, (node) => {
      if (!BLOCKS.includes(node.type.name)) return;
      before.add(toSpace(node.attrs.spaceBefore));
      after.add(toSpace(node.attrs.spaceAfter));
    });
  }
  const only = (values: Set<number | null>) => (values.size === 1 ? [...values][0] : undefined);
  return { before: only(before), after: only(after) };
}

/** 커서가 있는 번호 목록 중 가장 바깥 것. 표 밖으로는 나가지 않는다. */
function outerList($pos: ResolvedPos): { node: Node; pos: number } | null {
  let found: { node: Node; pos: number } | null = null;
  for (let depth = $pos.depth; depth > 0; depth--) {
    const node = $pos.node(depth);
    if (node.type.name === 'tableCell' || node.type.name === 'tableHeader') break;
    if (node.type.name === 'orderedList') found = { node, pos: $pos.before(depth) };
  }
  return found;
}

export const isMultilevelList = (state: EditorState) => !!outerList(state.selection.$from)?.node.attrs.multilevel;

export const OfficeParagraph = Extension.create({
  name: 'officeParagraph',
  addGlobalAttributes() {
    return [
      { types: BLOCKS, attributes: { spaceBefore: space('top'), spaceAfter: space('bottom') } },
      {
        types: ['orderedList'],
        attributes: {
          multilevel: {
            default: false,
            parseHTML: (el) => el.getAttribute('data-numbering') === 'multi',
            // 번호는 content.css가 이 카운터로 그린다.
            renderHTML: ({ multilevel, start }) =>
              multilevel === true ? { 'data-numbering': 'multi', style: `counter-reset: oe-n ${(Number.isInteger(start) ? start : 1) - 1}` } : {},
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setParagraphSpacing:
        ({ before, after }) =>
        ({ state, tr, dispatch }) => {
          let found = false;
          for (const { $from, $to } of state.selection.ranges) {
            state.doc.nodesBetween($from.pos, $to.pos, (node, pos) => {
              if (!BLOCKS.includes(node.type.name)) return;
              found = true;
              if (!dispatch) return;
              if (before !== undefined) tr.setNodeAttribute(pos, 'spaceBefore', toSpace(before));
              if (after !== undefined) tr.setNodeAttribute(pos, 'spaceAfter', toSpace(after));
            });
          }
          return found;
        },
      toggleMultilevelList:
        () =>
        ({ state, chain }) => {
          const on = !isMultilevelList(state);
          const start = outerList(state.selection.$from) ? chain() : chain().toggleOrderedList();
          return start
            .command(({ tr, dispatch }) => {
              const list = outerList(tr.selection.$from);
              if (!list) return !dispatch;
              if (!dispatch) return true;
              tr.setNodeAttribute(list.pos, 'multilevel', on);
              list.node.descendants((node, pos) => {
                if (node.type.name === 'orderedList') tr.setNodeAttribute(list.pos + 1 + pos, 'multilevel', on);
                return node.type.name !== 'table';
              });
              return true;
            })
            .run();
        },
    };
  },
});
