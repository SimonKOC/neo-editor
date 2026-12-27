import { Extension } from '@tiptap/core';
import type { Node } from '@tiptap/pm/model';
import { Plugin, PluginKey, TextSelection, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export interface SearchStatus {
  count: number;
  /** 현재 항목의 순서. 1부터 시작하고, 없으면 0 */
  current: number;
}
interface Match {
  from: number;
  to: number;
}
interface SearchState {
  query: string;
  matchCase: boolean;
  matches: Match[];
  index: number;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    officeSearch: {
      /** 빈 문자열이면 찾기를 끝낸다. */
      search: (query: string, options?: { matchCase?: boolean }) => ReturnType;
      searchMove: (delta: 1 | -1) => ReturnType;
      searchReplace: (text: string) => ReturnType;
      searchReplaceAll: (text: string) => ReturnType;
    };
  }
}

const key = new PluginKey<SearchState>('officeSearch');
const EMPTY: SearchState = { query: '', matchCase: false, matches: [], index: -1 };

function findMatches(doc: Node, query: string, matchCase: boolean): Match[] {
  if (!query) return [];
  const plain = (text: string) => text.replace(/\u00a0/g, ' ');
  const pattern = new RegExp(plain(query).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), matchCase ? 'g' : 'gi');
  const matches: Match[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    // 글자가 아닌 인라인 노드와 변경 추적에서 지운 글자는 같은 길이의 기호로 바꿔 문자열 위치와 문서 위치를 일치시킨다.
    let text = '';
    node.forEach((child) => {
      const visible = child.isText && !child.marks.some((mark) => mark.type.name === 'deletion');
      text += visible ? plain(child.text!) : '\ufffc'.repeat(child.nodeSize);
    });
    for (const match of text.matchAll(pattern)) {
      matches.push({ from: pos + 1 + match.index, to: pos + 1 + match.index + match[0].length });
    }
    return false;
  });
  return matches;
}

/** pos 이후의 첫 항목. 없으면 처음으로 돌아간다. */
function indexFrom(matches: Match[], pos: number): number {
  if (!matches.length) return -1;
  return Math.max(0, matches.findIndex((m) => m.from >= pos));
}

export const Search = Extension.create({
  name: 'officeSearch',

  addProseMirrorPlugins() {
    return [
      new Plugin<SearchState>({
        key,
        state: {
          init: () => EMPTY,
          apply(tr, prev) {
            const meta = tr.getMeta(key) as (Partial<SearchState> & { after?: number }) | undefined;
            if (!meta && !(tr.docChanged && prev.query)) return prev;
            const { after, ...changes } = meta ?? {};
            const next = { ...prev, ...changes };
            if (tr.docChanged && !meta?.matches) {
              next.matches = findMatches(tr.doc, next.query, next.matchCase);
              const old = prev.matches[prev.index];
              next.index = meta?.index ?? indexFrom(next.matches, after !== undefined ? tr.mapping.map(after) : old ? tr.mapping.map(old.from) : 0);
            }
            return next;
          },
        },
        props: {
          decorations(state) {
            const { matches, index } = key.getState(state)!;
            if (!matches.length) return null;
            return DecorationSet.create(
              state.doc,
              matches.map((m, i) => Decoration.inline(m.from, m.to, { class: i === index ? 'oe-match oe-current' : 'oe-match' })),
            );
          },
        },
      }),
    ];
  },

  addCommands() {
    return {
      search:
        (query, { matchCase = false } = {}) =>
        ({ state, tr, dispatch }) => {
          const matches = findMatches(state.doc, query, matchCase);
          const index = indexFrom(matches, state.selection.from);
          if (dispatch) {
            tr.setMeta(key, { query, matchCase, matches, index });
            if (index >= 0) select(tr, matches[index]);
          }
          return matches.length > 0;
        },
      searchMove:
        (delta) =>
        ({ state, tr, dispatch }) => {
          const { matches, index } = key.getState(state)!;
          if (!matches.length) return false;
          const next = (index + delta + matches.length) % matches.length;
          if (dispatch) select(tr.setMeta(key, { index: next }), matches[next]);
          return true;
        },
      searchReplace:
        (text) =>
        ({ state, tr, dispatch }) => {
          const { matches, index, query, matchCase } = key.getState(state)!;
          const match = matches[index];
          if (!match) return false;
          if (dispatch) {
            replace(tr, match, text);
            // 바꾼 글자 안에 찾는 말이 또 있어도 되풀이하지 않도록 그다음부터 찾는다.
            const next = findMatches(tr.doc, query, matchCase);
            const nextIndex = indexFrom(next, match.from + text.length);
            // 변경 추적 중에는 지운 글자가 남아 위치가 달라지므로, 항목은 실제로 바뀐 문서에서 다시 찾는다.
            tr.setMeta(key, { after: match.to });
            if (nextIndex >= 0) select(tr, next[nextIndex]);
          }
          return true;
        },
      searchReplaceAll:
        (text) =>
        ({ state, tr, dispatch }) => {
          const { matches } = key.getState(state)!;
          if (!matches.length) return false;
          if (dispatch) for (const match of [...matches].reverse()) replace(tr, match, text);
          return true;
        },
    };
  },
});

function replace(tr: EditorState['tr'], { from, to }: Match, text: string) {
  if (text) tr.insertText(text, from, to);
  else tr.delete(from, to);
}

function select(tr: EditorState['tr'], { from, to }: Match) {
  tr.setSelection(TextSelection.create(tr.doc, from, to)).scrollIntoView();
}

export function searchStatus(state: EditorState): SearchStatus {
  const { matches, index } = key.getState(state) ?? EMPTY;
  return { count: matches.length, current: index + 1 };
}
