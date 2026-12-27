import { Extension } from '@tiptap/core';
import type { Mark, Node } from '@tiptap/pm/model';
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

interface Slot {
  id: object;
  pos: number;
}
type Action = { add: Slot[] } | { remove: object; following?: { ids: object[]; pos: number } };

export const uploadKey = new PluginKey<Slot[]>('officeUploads');

/** 업로드가 끝날 때까지 넣을 자리를 기억한다. 그동안 문서가 바뀌면 자리도 함께 옮겨진다. */
export const Uploads = Extension.create({
  name: 'officeUploads',
  addProseMirrorPlugins() {
    return [
      new Plugin<Slot[]>({
        key: uploadKey,
        state: {
          init: () => [],
          apply(tr, slots) {
            const action = tr.getMeta(uploadKey) as Action | undefined;
            let next = slots;
            if (tr.docChanged && slots.length) {
              const remote = tr.getMeta('y-sync$')?.isChangeOrigin ? mapByDiff(tr.before, tr.doc) : null;
              if (remote) return slots.map(({ id, pos }) => ({ id, pos: remote(pos) }));
              next = slots.flatMap(({ id, pos }) => {
                const mapped = tr.mapping.mapResult(pos, 1);
                // 사용자가 그 자리를 지우면 취소한다. 앞선 이미지가 빈 문단을 대체한 경우는 유지한다.
                return mapped.deletedAcross && !action ? [] : [{ id, pos: mapped.pos }];
              });
            }
            if (!action) return next;
            if ('add' in action) return [...next, ...action.add];
            const { remove, following } = action;
            return next
              .filter(({ id }) => id !== remove)
              .map((slot) => (following?.ids.includes(slot.id) ? { id: slot.id, pos: following.pos } : slot));
          },
        },
        props: {
          decorations(state) {
            const slots = uploadKey.getState(state)!;
            if (!slots.length) return null;
            return DecorationSet.create(
              state.doc,
              slots.map(({ pos }) => Decoration.widget(pos, spinner, { side: 1 })),
            );
          },
        },
      }),
    ];
  },
});

/** 공동 편집은 상대의 수정을 문서 전체 교체로 적용하므로, 실제로 달라진 범위를 찾아 위치를 옮긴다. */
function mapByDiff(before: Node, after: Node): (pos: number) => number {
  const start = before.content.findDiffStart(after.content);
  if (start === null) return (pos) => pos;
  const end = before.content.findDiffEnd(after.content)!;
  const overlap = Math.max(0, start - Math.min(end.a, end.b));
  const [a, b] = [end.a + overlap, end.b + overlap];
  return (pos) => (pos <= start ? pos : pos >= a ? pos + b - a : start);
}

/**
 * 글자 위치 at에 블록을 넣고, 넣은 블록의 끝 위치를 돌려준다. 다음 블록은 그 자리에 이어 넣으면 된다.
 * change를 주면 변경 기록으로 남긴다. 라이브러리에 맡기면 넣은 뒤의 위치를 알 수 없어 여러 장의 순서가 뒤바뀐다.
 */
export function insertBlock(tr: Transaction, at: number, node: Node, change?: { insertion: Mark; deletion: Mark } | null): number {
  const added = change ? [change.insertion] : [];
  const $at = tr.doc.resolve(at);
  let start = at;
  if ($at.parent.isTextblock) {
    const container = $at.node(-1);
    const index = $at.index(-1);
    // 목록 항목처럼 첫 자리에 문단이 꼭 필요한 곳에서는 문단 뒤에 넣는다.
    const canLead = container.canReplaceWith(index, index, node.type);
    if (!$at.parent.content.size && container.canReplaceWith(index, index + 1, node.type)) {
      // 이번에 추가한 문단이 아니면 지웠다고 표시만 한다.
      if (change && !$at.parent.marks.some((mark) => mark.type === change.insertion.type)) {
        start = $at.after();
        tr.addNodeMark($at.before(), change.deletion);
      } else {
        start = $at.before();
        tr.delete(start, $at.after());
      }
    } else if ($at.parentOffset === $at.parent.content.size || ($at.parentOffset === 0 && !canLead)) {
      start = $at.after();
    } else if ($at.parentOffset === 0) {
      start = $at.before();
    } else {
      tr.split(at);
      start = at + 1;
      if (change && $at.parent.type.allowsMarkType(change.insertion.type)) {
        // 양쪽 끝의 폭 없는 글자는 취소할 때 다시 합칠 문단이라는 표시다.
        const edge = tr.doc.type.schema.text('\u200b', added);
        tr.insert(at + 2, edge).insert(at, edge);
        start += edge.nodeSize;
      }
    }
  }
  tr.replaceWith(start, start, change ? node.mark(added) : node);
  const end = start + node.nodeSize;
  // 이미지가 마지막이면 이어서 글을 쓸 문단이 필요하다.
  if (!tr.doc.resolve(end).nodeAfter) tr.insert(end, tr.doc.type.schema.nodes.paragraph.create(null, null, added));
  return end;
}

export function selectAfter(tr: Transaction, pos: number): void {
  tr.setSelection(TextSelection.near(tr.doc.resolve(pos), 1)).scrollIntoView();
}

function spinner(): HTMLElement {
  const el = document.createElement('span');
  el.className = 'oe-uploading';
  return el;
}

export function uploadPosition(state: EditorState, id: object): number | null {
  return uploadKey.getState(state)?.find((slot) => slot.id === id)?.pos ?? null;
}

export function hasUploads(state: EditorState): boolean {
  return !!uploadKey.getState(state)?.length;
}
