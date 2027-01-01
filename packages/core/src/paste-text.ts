import type { Editor } from '@tiptap/core';
import { closeHistory } from '@tiptap/pm/history';
import { Slice, type Node } from '@tiptap/pm/model';
import { Selection, type EditorState, type Transaction } from '@tiptap/pm/state';

/** 다음 편집이 앞의 편집과 따로 실행 취소되게 한다. 공동 편집에서는 Yjs가 실행 취소를 맡는다. */
function splitUndo(editor: Editor) {
  editor.view.dispatch(closeHistory(editor.state.tr));
  for (const plugin of editor.state.plugins) (plugin.getState(editor.state) as { undoManager?: { stopCapturing?: () => void } } | undefined)?.undoManager?.stopCapturing?.();
}

/** 표나 그림으로 끝났으면 커서를 그 뒤에 둔다. 그림이 선택된 채로 두면 이어서 쓸 때 그림이 지워진다. */
function leaveBlock({ view }: Editor, end: number, last: Node) {
  if (['paragraph', 'heading', 'bulletList', 'orderedList', 'blockquote'].includes(last.type.name)) return;
  const $end = view.state.doc.resolve(end);
  let after = end;
  for (let depth = $end.depth; depth > 0; depth--) if ($end.node(depth).type === last.type) after = $end.after(depth);
  const selection = Selection.findFrom(view.state.doc.resolve(after), 1, true);
  if (selection) view.dispatch(view.state.tr.setSelection(selection).scrollIntoView());
}

/**
 * 글자를 그대로 넣은 다음 바꾼 내용으로 대신한다. 실행 취소하면 먼저 글자로 돌아간다.
 * 바꾸는 동안 넣은 글자를 고쳤거나 바꾸지 못하면 글자 그대로 둔다. 바꿨으면 true
 */
export async function pasteConverted(editor: Editor, plain: Slice, convert: Promise<Node | null>): Promise<boolean> {
  const { view } = editor;
  splitUndo(editor);
  let from = view.state.selection.from;
  let to = view.state.selection.to;
  // 넣는 동안과 그 뒤의 편집을 따라간다. 넣을 때는 넣은 글자를 감싸고, 그 뒤에는 옆에 쓴 글을 빼야 한다.
  let inserted = false;
  const follow = ({ transaction }: { transaction: Transaction }) => {
    from = transaction.mapping.map(from, inserted ? 1 : -1);
    to = transaction.mapping.map(to, inserted ? -1 : 1);
  };
  const read = (state: EditorState) => state.doc.slice(from, Math.max(from, to));
  editor.on('transaction', follow);
  try {
    // 붙여넣기로 알리지 않는다. 엔진이 **글자**만 따로 바꿔 원래 글자가 사라진다.
    view.dispatch(view.state.tr.replaceSelection(plain).scrollIntoView());
    inserted = true;
    const before = read(view.state);
    const doc = await convert.catch(() => null);
    if (!doc || editor.isDestroyed || !editor.isEditable || from >= to || !read(view.state).eq(before)) return false;
    splitUndo(editor);
    const { state } = view;
    const atEnd = state.selection.empty && state.selection.from === to;
    const end = to;
    const tr = state.tr.replaceRange(from, end, Slice.maxOpen(doc.content, false));
    // 기다리는 동안 다른 곳으로 옮긴 커서는 그대로 둔다.
    if (atEnd) tr.setSelection(Selection.near(tr.doc.resolve(tr.mapping.map(end)), -1)).scrollIntoView();
    view.dispatch(tr);
    if (atEnd) leaveBlock(editor, tr.mapping.map(end), doc.lastChild!);
    splitUndo(editor);
    return true;
  } finally {
    editor.off('transaction', follow);
  }
}
