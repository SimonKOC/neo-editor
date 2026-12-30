import { Extension } from '@tiptap/core';
import { Plugin, PluginKey, type Transaction } from '@tiptap/pm/state';
import { updateTotalsIn } from './table-total';

interface Range {
  from: number;
  to: number;
}
interface Pending {
  /** 이 에디터에서 바꾼 자리 */
  ranges: Range[];
  /** 함께 편집하는 사람이 바꿨다. 바뀐 자리를 알 수 없어 문서 전체를 본다. */
  remote: boolean;
  /** 지금 계산하지 않고 미뤄 둔 상태 */
  waiting: boolean;
}

const key = new PluginKey<Pending>('autoTotal');

/** 바뀐 자리. 표시나 속성만 바꾸는 단계는 위치를 바꾸지 않으므로 단계에 적힌 위치를 쓴다. */
function changedRanges(tr: Transaction): Range[] {
  return tr.steps.flatMap((step, i) => {
    const found: Range[] = [];
    step.getMap().forEach((_from, _to, from, to) => void found.push({ from, to }));
    if (!found.length) {
      const { from, to, pos } = step as { from?: number; to?: number; pos?: number };
      const start = from ?? pos;
      if (start !== undefined) found.push({ from: start, to: to ?? start + 1 });
    }
    const rest = tr.mapping.slice(i + 1);
    return found.map((range) => ({ from: rest.map(range.from, -1), to: rest.map(range.to) }));
  });
}

/** 숫자나 줄이 바뀐 표의 합계와 평균을 다시 계산한다. 같은 편집으로 함께 실행 취소된다. */
export const AutoTotal = Extension.create({
  name: 'autoTotal',
  addProseMirrorPlugins() {
    const { editor } = this;
    return [
      new Plugin<Pending>({
        key,
        state: {
          init: () => ({ ranges: [], remote: false, waiting: false }),
          apply(tr, old) {
            // 다른 확장이 같은 편집에 이어서 문서를 고치기도 하므로, 그때는 앞에서 바뀐 자리도 남긴다.
            const keep = old.waiting || !!tr.getMeta('appendedTransaction');
            if (!tr.docChanged && !keep) return old.ranges.length || old.remote ? { ranges: [], remote: false, waiting: false } : old;
            const isRemote = !!tr.getMeta('y-sync$')?.isChangeOrigin;
            const kept = keep ? old.ranges.map(({ from, to }) => ({ from: tr.mapping.map(from, -1), to: tr.mapping.map(to) })) : [];
            return {
              ranges: isRemote ? kept : [...kept, ...changedRanges(tr)],
              remote: isRemote || (keep && old.remote),
              // 한글을 조합하는 중에 셀을 바꾸면 조합이 끊긴다.
              waiting: isRemote || editor.view.composing || (old.waiting && !tr.docChanged && !tr.getMeta(key)),
            };
          },
        },
        appendTransaction(_transactions, _old, state) {
          const { ranges, remote, waiting } = key.getState(state)!;
          if (waiting || (!remote && !ranges.length)) return null;
          const { tr } = state;
          const isEdited = (from: number, to: number) => ranges.some((range) => range.from >= from && range.to <= to);
          updateTotalsIn(tr, remote ? [{ from: 0, to: state.doc.content.size }] : ranges, isEdited);
          return tr.docChanged ? tr : null;
        },
        view(view) {
          let timer: ReturnType<typeof setTimeout> | undefined;
          const flush = () => {
            timer = undefined;
            if (view.isDestroyed || !key.getState(view.state)?.waiting || !view.editable) return;
            if (view.composing) return wait(50);
            view.dispatch(view.state.tr.setMeta(key, true));
          };
          const wait = (ms: number) => void (timer ??= setTimeout(flush, ms));
          return {
            update() {
              const { waiting, remote } = key.getState(view.state) ?? {};
              // 여럿이 같은 합계를 동시에 고쳐 적지 않도록, 저마다 다른 시간을 기다려 먼저 고친 한 사람의 것을 쓴다.
              if (waiting) wait(remote ? 300 + Math.random() * 1200 : 50);
            },
            destroy: () => clearTimeout(timer),
          };
        },
      }),
    ];
  },
});
