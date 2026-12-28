import { Extension } from '@tiptap/core';
import type { Node } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

const key = new PluginKey<DecorationSet>('officeVariables');

/** 보낼 때 받는 사람의 정보로 바뀔 {이름} 같은 자리를 눈에 띄게 한다. 문서는 보통 글자 그대로다. */
export const Variables = Extension.create<{ names: string[] }>({
  name: 'officeVariables',
  addOptions: () => ({ names: [] }),
  addProseMirrorPlugins() {
    const tokens = this.options.names.map((name) => `{${name}}`);
    if (!tokens.length) return [];
    const find = (doc: Node) => {
      const marks: Decoration[] = [];
      doc.descendants((node, pos) => {
        if (!node.isTextblock) return true;
        // 글자 하나만 굵게 해도 글이 나뉘므로 문단 단위로 찾는다. 글자가 아닌 것도 한 자리를 차지한다.
        const text = node.textBetween(0, node.content.size, undefined, '\ufffc');
        for (const token of tokens) {
          for (let at = text.indexOf(token); at >= 0; at = text.indexOf(token, at + token.length)) {
            marks.push(Decoration.inline(pos + 1 + at, pos + 1 + at + token.length, { class: 'oe-variable' }));
          }
        }
        return false;
      });
      return DecorationSet.create(doc, marks);
    };
    return [
      new Plugin({
        key,
        state: { init: (_, { doc }) => find(doc), apply: (tr, old) => (tr.docChanged ? find(tr.doc) : old) },
        props: { decorations: (state) => key.getState(state) },
      }),
    ];
  },
});
