import type { Extensions } from '@tiptap/core';
import { Collaboration } from '@tiptap/extension-collaboration';
import { CollaborationCaret } from '@tiptap/extension-collaboration-caret';
import type { Awareness } from 'y-protocols/awareness';
import type { Doc } from 'yjs';

export interface CollaborationOptions {
  document: Doc;
  /** 다른 사람의 커서를 보여주려면 provider.awareness를 넣는다. */
  awareness?: Awareness;
  user?: { name: string; color?: string };
}

const COLORS = ['#c0392b', '#1f6fb2', '#1e7f4f', '#8e44ad', '#b9590b', '#00707a', '#a8326e', '#4a5a9a'];

/**
 * const doc = new Y.Doc();
 * const provider = new WebsocketProvider('wss://example.com/collab', '문서-1', doc);
 * OfficeEditor.create('#editor', {
 *   collaboration: createCollaboration({ document: doc, awareness: provider.awareness, user: { name: '홍길동' } }),
 * });
 */
export function createCollaboration({ document, awareness, user }: CollaborationOptions): { extensions: Extensions } {
  const extensions: Extensions = [Collaboration.configure({ document })];
  if (awareness) {
    const name = user?.name ?? '';
    const color = user?.color ?? COLORS[[...name].reduce((sum, ch) => sum + ch.codePointAt(0)!, 0) % COLORS.length];
    extensions.push(CollaborationCaret.configure({ provider: { awareness }, user: { name, color } }));
  }
  return { extensions };
}
